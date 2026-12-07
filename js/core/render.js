/*
 * 渲染：环境光照（同源 .env）、天空穹顶、柔和的室内外灯光、后期（FXAA / 轻微泛光 / ACES 色调映射 / 暗角）、画质档位。
 * 美术方向：精致玩具感的写实——光照以“烘焙”为主（顶点 AO、贴地暗影、灯带光晕），实时阴影只给玩家和列车，且只在最高档。
 *   档位 0：1.5x 渲染、实时阴影、后期泛光+MSAA、法线贴图、地面反射探针
 *   档位 1：1.25x、无实时阴影（圆形软阴影）、后期泛光(弱)+FXAA、法线贴图、反射探针
 *   档位 2：1.0x、无后期（色调映射在材质里做）、无法线贴图、反射探针
 *   档位 3：0.8x、同上但不用反射探针（只用环境贴图）
 */
import { mats, setNormalMaps, tex } from './mats.js';
import { CONFIG } from './config.js';
const B = window.BABYLON;
const lerp = (a, b, t) => a + (b - a) * t;

export class Render {
  constructor(engine, scene, cam) {
    this.engine = engine; this.scene = scene; this.cam = cam; this.tier = -1; this.indoor = 0; this.indoorTarget = 0; this.probes = [];
    Render.active = this; this.night = null;   // 3C：街区（福州内河）通过 Render.active.setNight 切夜景；null = 白天（原代码路径）
    scene.clearColor = new B.Color4(0.62, 0.78, 0.92, 1);
    // 原版环境贴图：升级画质（默认）用 env_day 代替，只有 ?mode=orig / ?no-env 才下载
    this._env = null; this.envPending = !CONFIG.gfxOrig; if (CONFIG.gfxOrig) scene.environmentTexture = this.env; scene.environmentIntensity = 1.0;
    // 室内影棚环境延迟到第一次进站再加载，缩短首屏
    this.envIn = null; this._envInUrl = 'vendor/env/studio.env';
    const ip = scene.imageProcessingConfiguration;
    // 色调映射：Khronos PBR Neutral（比 ACES 更保色，线路色不发灰）+ 轻微提饱和度
    ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL ?? B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.0; ip.contrast = 1.12;
    ip.colorCurvesEnabled = true; const cc = new B.ColorCurves(); cc.globalSaturation = 22; cc.highlightsSaturation = 10; cc.shadowsHue = 220; cc.shadowsDensity = 6; cc.shadowsSaturation = 20; ip.colorCurves = cc;
    ip.vignetteEnabled = true; ip.vignetteWeight = 1.6; ip.vignetteStretch = 0.25; ip.vignetteColor = new B.Color4(0.05, 0.06, 0.1, 0); ip.vignetteCameraFov = 0.9;
    // 灯光：天光 + 主光（户外 = 太阳斜射；室内 = 头顶灯带的柔和顶光）
    const hemi = this.hemi = new B.HemisphericLight('hemi', new B.Vector3(0.15, 1, 0.1), scene);
    const sun = this.sun = new B.DirectionalLight('sun', new B.Vector3(-0.4, -1, 0.5), scene);
    sun.shadowMinZ = 1; sun.shadowMaxZ = 60; sun.autoUpdateExtends = false; sun.shadowFrustumSize = 22;
    const sg = this.sg = new B.ShadowGenerator(1024, sun);
    sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_LOW; sg.bias = 0.002; sg.normalBias = 0.02; sg.darkness = 0.45;
    sg.getShadowMap().refreshRate = 1;
    // 天空穹顶
    const sky = this.sky = B.MeshBuilder.CreateSphere('sky', { diameter: 800, segments: 16, sideOrientation: B.Mesh.BACKSIDE }, scene);
    const sm = new B.StandardMaterial('skyMat', scene); sm.disableLighting = true; sm.backFaceCulling = false; sm.fogEnabled = false;
    // 天空贴图上边 = 天顶、中线 = 地平线；FIXED_EQUIRECTANGULAR 下要 invertY=false 才是正的（否则云跑到地平线以下、看到的只有下半张的浅色）
    sm.diffuseColor = new B.Color3(0, 0, 0); sm.specularColor = new B.Color3(0, 0, 0);
    sm.emissiveColor = new B.Color3(0, 0, 0); // emissiveColor 与贴图相加，必须为黑
    sky.material = sm; sky.infiniteDistance = true; sky.isPickable = false; sky.applyFog = false;
    sky.renderingGroupId = 0;
    this.pipeline = null;
    this.skyTex = {}; this.skyMat = sm; if (CONFIG.gfxOrig) this.setSky('assets/tex/sky.jpg');   // 升级画质由 gfx.js 设 sky_day
    // 画质升级 Demo（js/core/gfx.js）可以覆盖的部分：灯光预设 look、户外 / 站内环境贴图、户外薄雾、关后期
    this.look = null; this.envOutO = null; this.envInO = null; this.envInGet = null; this.haze = null; this.tunnel = false; this.noPost = false;
    this.applyZone(0, true);
  }
  /** indoor: 0 = 户外，1 = 地下站内 */
  applyZone(f, snap) {
    const s = this.scene, h = this.hemi, sun = this.sun, L = this.look;
    if (!L) {
      h.intensity = lerp(0.65, 0.95, f);
      h.diffuse = B.Color3.Lerp(new B.Color3(0.95, 0.97, 1.0), new B.Color3(1.0, 0.98, 0.94), f);
      h.groundColor = B.Color3.Lerp(new B.Color3(0.55, 0.55, 0.5), new B.Color3(0.62, 0.62, 0.64), f);
      sun.intensity = lerp(2.4, 0.9, f);
      sun.diffuse = B.Color3.Lerp(new B.Color3(1.0, 0.95, 0.86), new B.Color3(1.0, 0.99, 0.96), f);
      const d = B.Vector3.Lerp(new B.Vector3(-0.42, -1, 0.55), new B.Vector3(-0.08, -1, 0.06), f).normalize(); sun.direction.copyFrom(d);
      s.environmentIntensity = lerp(1.0, 0.9, f);
    } else {
      h.intensity = lerp(L.hemiI[0], L.hemiI[1], f);
      h.diffuse = B.Color3.Lerp(L.hemiD[0], L.hemiD[1], f); h.groundColor = B.Color3.Lerp(L.hemiG[0], L.hemiG[1], f);
      sun.intensity = lerp(L.sunI[0], L.sunI[1], f); sun.diffuse = B.Color3.Lerp(L.sunD[0], L.sunD[1], f);
      const d = B.Vector3.Lerp(L.sunDir, new B.Vector3(-0.08, -1, 0.06).normalize(), f).normalize(); sun.direction.copyFrom(d);
      s.environmentIntensity = lerp(L.envI[0], L.envI[1], f);
    }
    if (f > 0.5) this.preloadIndoor();
    // 启动时（gfx.js 还没接管）升级画质不先下载原版环境贴图
    const eOut = this.envOutO || (this.envPending ? null : this.env), eIn = this.envInO || this.envIn;
    const want = f > 0.5 && eIn ? eIn : eOut; if (want && s.environmentTexture !== want) s.environmentTexture = want;
    this.sky.setEnabled(f < 0.98 || !!this.forceSky);   // forceSky：无缝出口楼梯井能看到天（主线 #57）
    this.updateFog();
    if (this.night) this.applyNight(1 - f);
  }
  get env() { if (!this._env) { this._env = B.CubeTexture.CreateFromPrefilteredData('vendor/env/environmentSpecular.env', this.scene); this._env.name = 'env'; } return this._env; }
  /** 天空贴图切换（原版 sky.jpg / 升级画质的白天·夕阳天空；缓存，切换瞬时） */
  setSky(url) {
    let t = this.skyTex[url];
    if (!t) { t = this.skyTex[url] = new B.Texture(url, this.scene, false, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.coordinatesMode = B.Texture.FIXED_EQUIRECTANGULAR_MODE; t.level = 1.0; }
    if (this.night && this._day) { this._day.skyTex = t; return; }   // 夜景中：白天天空换了只记下，回白天时再用
    if (this.skyMat.emissiveTexture !== t) this.skyMat.emissiveTexture = t;
  }
  /** 隧道雾（原版）/ 户外薄雾（升级 Demo）/ 无雾 */
  setTunnel(v) { this.tunnel = !!v; this.updateFog(); }
  updateFog() {
    const s = this.scene;
    if (this.tunnel) { s.fogMode = B.Scene.FOGMODE_LINEAR; s.fogColor.set(0.08, 0.09, 0.11); s.fogStart = 25; s.fogEnd = 85; return; }
    // 夜里（福州内河街区）：户外雾色跟夜空地平线，用原版夜雾 #4A5068 深蓝灰、60→220 m；升级画质的白天浅蓝薄雾会把远处楼洗成白带
    if (this.night && this.indoor < 0.5) { const c = this.night.clear; s.fogMode = B.Scene.FOGMODE_LINEAR; s.fogColor.set(c[0], c[1], c[2]); s.fogStart = 60; s.fogEnd = 220; return; }
    if (this.haze && this.indoor < 0.5) { const H = this.haze; s.fogMode = B.Scene.FOGMODE_LINEAR; s.fogColor.copyFrom(H.color); s.fogStart = H.start; s.fogEnd = H.end; return; }
    s.fogMode = B.Scene.FOGMODE_NONE;
  }
  /** 关掉后期管线（画布原生 MSAA 抗锯齿；色调映射 / 暗角由材质完成）；关时按当前档位恢复 */
  setNoPost(v) { v = !!v; if (v === this.noPost) return; this.noPost = v; if (this._q) this.applyPost(this._q); }
  applyPost(q) {
    const s = this.scene, post = q.post && !this.noPost;
    if (post && !this.pipeline) {
      const p = this.pipeline = new B.DefaultRenderingPipeline('pp', true, s, [this.cam]);
      p.imageProcessingEnabled = true;
      p.bloomEnabled = true; p.bloomThreshold = 0.82; p.bloomWeight = 0.28; p.bloomKernel = 48; p.bloomScale = 0.5;
      p.fxaaEnabled = true;
    }
    if (this.pipeline) {
      if (!post) { this.pipeline.dispose(); this.pipeline = null; }
      else { this.pipeline.samples = q.msaa || 1; this.pipeline.fxaaEnabled = !(q.msaa > 1); this.pipeline.bloomEnabled = !!q.bloom; this.pipeline.bloomWeight = q.bloom || 0; this.pipeline.bloomKernel = q.bloomKernel || 32; }
    }
  }
  /** 3C 夜景：在白天的户外 / 室内插值之上，按户外权重 w 再插到夜里的灯光（没有点光源 / 聚光灯） */
  applyNight(w) {
    const N = this.night, h = this.hemi, sun = this.sun, C = (a) => new B.Color3(a[0], a[1], a[2]);
    h.intensity = lerp(h.intensity, N.hemi, w); h.diffuse = B.Color3.Lerp(h.diffuse, C(N.hemiColor), w); h.groundColor = B.Color3.Lerp(h.groundColor, C(N.hemiGround), w);
    sun.intensity = lerp(sun.intensity, N.moon, w); sun.diffuse = B.Color3.Lerp(sun.diffuse, C(N.moonColor), w);
    const d = B.Vector3.Lerp(sun.direction.clone(), new B.Vector3(N.moonDir[0], N.moonDir[1], N.moonDir[2]).normalize(), w).normalize(); sun.direction.copyFrom(d);
    this.scene.environmentIntensity = lerp(this.scene.environmentIntensity, N.env, w);
  }
  /** 3C：cfg = js/game/night.js NIGHT.render 切夜景；null = 回白天（天空贴图、clearColor、阴影、灯光全部原样还原） */
  setNight(cfg) {
    const s = this.scene, sm = this.sky.material;
    if (cfg && !this.night) {
      this._day = { clear: s.clearColor.clone(), skyTex: sm.emissiveTexture };
      if (!this._nightSky || this._nightSkyUrl !== cfg.sky) {
        const t = this._nightSky = new B.Texture(cfg.sky, s, false, false, B.Texture.TRILINEAR_SAMPLINGMODE); t.coordinatesMode = B.Texture.FIXED_EQUIRECTANGULAR_MODE; t.level = 1.0; this._nightSkyUrl = cfg.sky;
      }
      sm.emissiveTexture = this._nightSky; s.clearColor = new B.Color4(cfg.clear[0], cfg.clear[1], cfg.clear[2], 1);
    } else if (!cfg && this.night) {
      const D = this._day; sm.emissiveTexture = D.skyTex; s.clearColor = D.clear; this._day = null;
    }
    this.night = cfg || null;
    this.applyZone(this.indoor);
    const v = !!this.wantShadows && !this.noSunShadow && !this.night; if (this.sun.shadowEnabled !== v) this.sun.shadowEnabled = v;
    if (this.onNight) this.onNight(!!this.night);   // 升级画质（gfx.js）：夜里关日照投影 / 着色器增强（它们按白天的太阳方向算）
  }
  /** 室内影棚环境贴图：首屏之后空闲时再加载（不占加载时间） */
  preloadIndoor() {
    if (this.envInGet) { if (!this.envInO) this.envInGet(); return; }   // 升级画质：站内用 env_indoor（第一次进站内才下载）
    if (this.envIn) return;
    this.envIn = B.CubeTexture.CreateFromPrefilteredData(this._envInUrl, this.scene); this.envIn.name = 'envIn';
  }
  update(dt, indoor, focus) {
    this.indoorTarget = indoor;
    const k = Math.min(1, dt * 2.5); const before = this.indoor;
    this.indoor += (this.indoorTarget - this.indoor) * k; if (Math.abs(this.indoor - this.indoorTarget) < 0.002) this.indoor = this.indoorTarget;
    if (before !== this.indoor) this.applyZone(this.indoor);
    // 无缝出口：地下顺楼梯井往上能看到天时（XmMetro 每帧给 forceSky），天空穹顶照开（1 次绘制）
    { const want = this.indoor < 0.98 || !!this.forceSky; if (this.sky.isEnabled(false) !== want) this.sky.setEnabled(want); }
    // 阴影跟随玩家
    if (focus) { const d = this.sun.direction; this.sun.position.set(focus.x - d.x * 30, focus.y - d.y * 30, focus.z - d.z * 30); }
  }
  addShadowCaster(m) { this.sg.addShadowCaster(m, false); }
  /** 地下车站里关掉太阳阴影（地下没有太阳；人物脚下有圆形影子），省掉阴影贴图那一遍的绘制 */
  setSunShadow(on) { this.noSunShadow = !on; const v = !!this.wantShadows && on && !this.night; if (this.sun.shadowEnabled !== v) this.sun.shadowEnabled = v; }
  setTier(t, quality) {
    if (t === this.tier) return; this.tier = t;
    const q = quality[t], dpr = window.devicePixelRatio || 1, s = this.scene;
    this.engine.setHardwareScalingLevel(1 / Math.min(dpr, q.scale));
    this.wantShadows = !!q.shadows; this.sun.shadowEnabled = this.wantShadows && !this.noSunShadow && !this.night;
    setNormalMaps(!!q.normals);
    // 后期（画质 Demo 的「锐利原生抗锯齿」会整个关掉，见 setNoPost）
    this._q = q; this.applyPost(q); void s;
    // 后期关闭时，色调映射 / 暗角由材质直接完成（Babylon 自动切换）
    this.useProbes = !!q.probes;
    this.refreshProbes();
  }
  /** 反射探针：每个车站静态渲染一次（站厅 / 站台各一个），带盒投影，给抛光地面做“镜面反射” */
  makeProbe(name, center, size, renderList, mat, onDone) {
    const p = new B.ReflectionProbe(name, 256, this.scene, true, false);
    p.position.copyFrom(center); p.refreshRate = B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    renderList.forEach(m => p.renderList.push(m));
    p.cubeTexture.boundingBoxSize = size; p.cubeTexture.boundingBoxPosition = center.clone();
    const e = { p, mat, onDone }; this.probes.push(e);
    if (this.useProbes) { mat.reflectionTexture = p.cubeTexture; this.bakeProbe(e); }
    return p;
  }
  /** 立刻拍：挂进 scene.customRenderTargets，六个面拍完就摘掉。以前只有抛光地面进视锥时才拍（材质 RTT），
   *  隧道里建好的下一站要等进站第一帧才拍，那一帧 245 次绘制；现在在隧道里（黑的）就拍完 */
  bakeProbe(e) {
    const t = e.p.cubeTexture, crt = this.scene.customRenderTargets;
    if (e.obs) t.onAfterRenderObservable.remove(e.obs);
    if (!crt.includes(t)) crt.push(t);
    e.obs = t.onAfterRenderObservable.add(face => {
      if (face !== 5) return;
      const i = crt.indexOf(t); if (i >= 0) crt.splice(i, 1);
      t.onAfterRenderObservable.remove(e.obs); e.obs = null;
      if (e.onDone) { const f = e.onDone; e.onDone = null; f(); }
    });
  }
  refreshProbes() {
    for (const e of this.probes) { const { p, mat } = e; mat.reflectionTexture = this.useProbes ? p.cubeTexture : null; if (this.useProbes) { p.cubeTexture.resetRefreshCounter(); this.bakeProbe(e); } }
  }
  disposeProbes() {
    const crt = this.scene.customRenderTargets;
    for (const { p, mat } of this.probes) { const i = crt.indexOf(p.cubeTexture); if (i >= 0) crt.splice(i, 1); mat.reflectionTexture = null; p.dispose(); }
    this.probes = [];
  }
}
