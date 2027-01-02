// src/engine/core/FieldlightRenderer.ts
import * as THREE2 from "three";

// src/engine/core/quality.ts
var QUALITY_PROFILES = Object.freeze({
  low: Object.freeze({ tier: "low", maxPixelRatio: 1, shadowMapSize: 512, post: false, postSamples: 0 }),
  medium: Object.freeze({ tier: "medium", maxPixelRatio: 1.75, shadowMapSize: 1024, post: false, postSamples: 0 }),
  high: Object.freeze({ tier: "high", maxPixelRatio: 1.75, shadowMapSize: 1024, post: true, postSamples: 4 })
});
var DEFAULT_QUALITY = "high";
function resolveQuality(value) {
  return value === "low" || value === "medium" || value === "high" ? value : DEFAULT_QUALITY;
}
function effectivePixelRatio(devicePixelRatio, profile) {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(1, Math.min(dpr, profile.maxPixelRatio));
}

// src/engine/core/visual.ts
var FIELDLIGHT_STYLE = Object.freeze({
  exposureScale: 1,
  bloomStrength: 0.32,
  bloomRadius: 0.55,
  bloomThreshold: 0.85,
  vignetteIntensity: 0,
  grainIntensity: 0,
  saturation: 1,
  contrast: 1,
  shadowTint: Object.freeze([0, 0, 0]),
  highlightTint: Object.freeze([0, 0, 0])
});
var UE4_STYLE = Object.freeze({
  exposureScale: 1.06,
  bloomStrength: 0.45,
  bloomRadius: 0.6,
  bloomThreshold: 0.8,
  vignetteIntensity: 0.4,
  grainIntensity: 0.035,
  saturation: 1.05,
  contrast: 1.04,
  shadowTint: Object.freeze([-6e-3, 2e-3, 0.012]),
  highlightTint: Object.freeze([0.012, 5e-3, -6e-3])
});
var VISUAL_STYLES = Object.freeze({
  fieldlight: FIELDLIGHT_STYLE,
  ue4: UE4_STYLE
});
var DEFAULT_VISUAL = "fieldlight";
function resolveVisual(value) {
  return value === "ue4" || value === "fieldlight" ? value : DEFAULT_VISUAL;
}
function gradeNeeded(style) {
  return style.vignetteIntensity > 0 || style.grainIntensity > 0 || style.saturation !== 1 || style.contrast !== 1 || style.shadowTint.some((v) => v !== 0) || style.highlightTint.some((v) => v !== 0);
}
function vignetteUsesShader(postActive, style) {
  return postActive && gradeNeeded(style) && style.vignetteIntensity > 0;
}
function scaledExposure(base, scale) {
  const safeBase = Number.isFinite(base) && base > 0 ? base : 1;
  const safeScale = Number.isFinite(scale) ? Math.min(2, Math.max(0.5, scale)) : 1;
  return safeBase * safeScale;
}
function exposureScaleFor(postActive, style) {
  return postActive ? style.exposureScale : 1;
}

// src/engine/core/PostPipeline.ts
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
var GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uShadowTint: { value: new THREE.Vector3() },
    uHighlightTint: { value: new THREE.Vector3() }
  },
  vertexShader: (
    /* glsl */
    `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`
  ),
  fragmentShader: (
    /* glsl */
    `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // \u6697\u89D2\uFF1A\u53C2\u7167 UE4 \u9ED8\u8BA4\u5F3A\u5EA6 0.4 \u7684\u5F84\u5411\u538B\u6697
      vec2 d = vUv - 0.5;
      float vig = smoothstep(0.25, 0.75, length(d));
      c *= 1.0 - uVignette * vig;
      // \u51B7\u6696\u5206\u79BB\u8272\u8C03\uFF1A\u9634\u5F71\u504F\u51B7\u3001\u9AD8\u5149\u504F\u6696
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float hw = smoothstep(0.35, 1.2, l);
      c += mix(uShadowTint, uHighlightTint, hw);
      // \u9971\u548C\u4E0E\u5BF9\u6BD4\uFF08\u7EBF\u6027\u57DF\uFF0C\u56F4\u7ED5\u4E2D\u7070\uFF09
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.5) * uContrast + 0.5;
      // \u7EC6\u5FAE\u80F6\u7247\u9897\u7C92
      float g = hash(vUv * vec2(1613.0, 1021.0) + fract(uTime) * 61.7);
      c += (g - 0.5) * uGrain;
      gl_FragColor = vec4(max(c, vec3(0.0)), tex.a);
    }`
  )
};
var PostPipeline = class {
  constructor(renderer, scene, camera, options = {}) {
    this.gradeTime = 0;
    const size = renderer.getSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: options.samples ?? 0
    });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.x), Math.max(1, size.y)),
      options.bloomStrength ?? 0.32,
      options.bloomRadius ?? 0.55,
      options.bloomThreshold ?? 0.85
    );
    this.gradePass = options.style && gradeNeeded(options.style) ? new ShaderPass(GradeShader) : null;
    if (this.gradePass && options.style) this.applyStyle(options.style);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    if (this.gradePass) this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }
  /** 运行时更新风格：Bloom 三参数即时生效；调色通道存在时同步 uniforms。 */
  applyStyle(style) {
    this.bloomPass.strength = style.bloomStrength;
    this.bloomPass.radius = style.bloomRadius;
    this.bloomPass.threshold = style.bloomThreshold;
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    u.uVignette.value = style.vignetteIntensity;
    u.uGrain.value = style.grainIntensity;
    u.uSaturation.value = style.saturation;
    u.uContrast.value = style.contrast;
    u.uShadowTint.value.set(...style.shadowTint);
    u.uHighlightTint.value.set(...style.highlightTint);
  }
  /** 调色通道是否存在（创建时按风格决定；运行时插入需重建管线）。 */
  get hasGrade() {
    return this.gradePass !== null;
  }
  /** 房间切换后把新的 Scene 交给 RenderPass；相机不变。 */
  setScene(scene) {
    this.renderPass.scene = scene;
  }
  setSize(width, height) {
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
  }
  setPixelRatio(pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
  }
  render(dt) {
    this.gradeTime += dt;
    if (this.gradePass) this.gradePass.uniforms.uTime.value = this.gradeTime;
    this.composer.render(dt);
  }
  dispose() {
    this.bloomPass.dispose();
    this.gradePass?.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
};

// src/engine/core/context.ts
var ContextGuard = class {
  constructor(hooks) {
    this.hooks = hooks;
    this.target = null;
    this.handleLost = (event) => {
      event.preventDefault();
      this.hooks.onLost();
    };
    this.handleRestored = () => {
      this.hooks.onRestored();
    };
  }
  /** 挂到新画布；自动解除旧画布监听，避免双份回调。 */
  attach(target) {
    this.detach();
    this.target = target;
    target.addEventListener("webglcontextlost", this.handleLost);
    target.addEventListener("webglcontextrestored", this.handleRestored);
  }
  detach() {
    if (!this.target) return;
    this.target.removeEventListener("webglcontextlost", this.handleLost);
    this.target.removeEventListener("webglcontextrestored", this.handleRestored);
    this.target = null;
  }
  dispose() {
    this.detach();
  }
  get attached() {
    return this.target !== null;
  }
};

// src/engine/core/FieldlightRenderer.ts
var FieldlightRenderer = class {
  constructor(options) {
    this.frameTasks = /* @__PURE__ */ new Set();
    this.renderer = null;
    this.canvas = null;
    this.loseExt = null;
    this.view = null;
    this.post = null;
    this.resizeObserver = null;
    this.lastFrameTime = 0;
    this.elapsed = 0;
    /** 原始帧间隔 EMA（毫秒），不受模拟 dt 钳制影响。 */
    this.frameMsEma = 0;
    this.started = false;
    this.contextLost = false;
    this.disposed = false;
    this.canvasFocusable = false;
    this.canvasLabel = "";
    this.handleResize = () => {
      if (!this.renderer) return;
      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      this.renderer.setSize(width, height, false);
      this.post?.setSize(width, height);
      const camera = this.view?.camera ?? this.defaultCamera;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      this.callbacks.onResize?.({ width, height, aspect: camera.aspect });
    };
    this.frame = (timeMs) => {
      if (this.disposed || !this.started || this.contextLost || !this.renderer || !this.view) return;
      const now = timeMs / 1e3;
      const rawDelta = this.lastFrameTime > 0 ? Math.max(0, now - this.lastFrameTime) : 0;
      if (rawDelta > 0) {
        const sample = rawDelta * 1e3;
        this.frameMsEma = this.frameMsEma > 0 ? this.frameMsEma * 0.9 + sample * 0.1 : sample;
      }
      const dt = this.lastFrameTime > 0 ? Math.min(0.05, rawDelta) : 0.016;
      this.lastFrameTime = now;
      this.advance(dt);
    };
    this.handleContextLost = () => {
      if (this.disposed || this.contextLost) return;
      this.contextLost = true;
      this.renderer?.setAnimationLoop(null);
      this.callbacks.onContextLost?.();
      this.post?.dispose();
      this.post = null;
      if (this.renderer) {
        this.renderer.setAnimationLoop(null);
        this.renderer.dispose();
        this.renderer = null;
      }
      this.canvas?.remove();
      this.canvas = null;
      this.frameMsEma = 0;
      this.lastFrameTime = 0;
    };
    this.handleContextRestored = () => {
      if (this.disposed) return;
      this.contextLost = false;
      this.callbacks.onContextRestored?.();
      if (!this.started || !this.view) return;
      if (!this.renderer) {
        if (!this.ensureRenderer() || !this.renderer) return;
        this.ensurePost();
        this.handleResize();
        this.attachLoop();
      }
    };
    this.container = options.container;
    this.callbacks = options.callbacks ?? {};
    this.fov = options.fov ?? 52;
    this.tier = resolveQuality(options.quality);
    this.profile = QUALITY_PROFILES[this.tier];
    this.preset = resolveVisual(options.visual);
    this.style = VISUAL_STYLES[this.preset];
    this.canvasFocusable = options.canvasFocusable === true;
    this.canvasLabel = options.canvasLabel ?? "";
    this.defaultCamera = new THREE2.PerspectiveCamera(this.fov, 1, 0.05, 90);
    if (options.scene) this.view = { scene: options.scene, camera: options.camera ?? this.defaultCamera };
    this.contextGuard = new ContextGuard({ onLost: this.handleContextLost, onRestored: this.handleContextRestored });
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener("resize", this.handleResize);
  }
  get quality() {
    return this.tier;
  }
  get qualityProfile() {
    return this.profile;
  }
  get visual() {
    return this.preset;
  }
  get visualStyle() {
    return this.style;
  }
  get domElement() {
    return this.canvas;
  }
  get scene() {
    return this.view?.scene ?? null;
  }
  get camera() {
    return this.view?.camera ?? this.defaultCamera;
  }
  get isRunning() {
    return this.started;
  }
  get isContextLost() {
    return this.contextLost;
  }
  get hasRenderer() {
    return this.renderer !== null;
  }
  /** 当前是否由着色器暗角负责压暗（调用方应隐藏自己的 CSS 暗角）。 */
  get usesShaderVignette() {
    return vignetteUsesShader(this.post !== null, this.style);
  }
  /** 加入每帧任务（在场景 ticks 之前/之后由调用方决定顺序）；返回取消函数。 */
  addFrameTask(task) {
    this.frameTasks.add(task);
    return () => this.frameTasks.delete(task);
  }
  /** 预创建/验证 WebGL 渲染器；失败返回 false，不抛异常。 */
  initialize() {
    if (this.disposed) return false;
    return this.ensureRenderer();
  }
  /** 设置当前要渲染的 Scene/Camera；传 null 停止渲染（循环仍可保持运行）。 */
  setView(scene, camera) {
    if (this.disposed) return;
    this.view = scene ? { scene, camera: camera ?? this.defaultCamera } : null;
    this.lastFrameTime = 0;
    this.elapsed = 0;
    if (this.view && this.renderer) this.handleResize();
    if (this.post && scene) this.post.setScene(scene);
    if (this.started && this.renderer && !this.contextLost && scene) this.ensurePost();
  }
  /** 启动渲染循环；WebGL 初始化失败返回 false（调用方可据此回退到 2D/其他视图）。 */
  start() {
    if (this.disposed) return false;
    if (!this.ensureRenderer() || !this.renderer) return false;
    this.started = true;
    if (this.view) {
      this.ensurePost();
      this.handleResize();
    }
    this.renderer.setAnimationLoop(this.frame);
    return true;
  }
  stop() {
    this.started = false;
    this.renderer?.setAnimationLoop(null);
  }
  /** 主动渲染一帧（不启动循环）；用于首帧预渲染/离屏验证。 */
  renderOnce() {
    if (this.disposed || !this.view) return false;
    if (!this.ensureRenderer() || !this.renderer) return false;
    this.ensurePost();
    this.handleResize();
    this.advance(0.016);
    return true;
  }
  /** 运行时切换画质档：像素比/后期即时生效，并通知 onQualityChange。 */
  setQuality(tier) {
    if (this.disposed) return;
    const resolved = resolveQuality(tier);
    if (resolved === this.tier) return;
    const previousTier = this.tier;
    const previousProfile = this.profile;
    this.tier = resolved;
    this.profile = QUALITY_PROFILES[resolved];
    const shadowMapSizeChanged = previousProfile.shadowMapSize !== this.profile.shadowMapSize;
    if (this.renderer) {
      this.renderer.setPixelRatio(effectivePixelRatio(window.devicePixelRatio || 1, this.profile));
      this.post?.setPixelRatio(this.renderer.getPixelRatio());
    }
    if (!this.profile.post && this.post) {
      this.post.dispose();
      this.post = null;
    }
    if (this.renderer && this.view && this.profile.post) this.ensurePost();
    this.callbacks.onQualityChange?.({
      tier: this.tier,
      previous: previousTier,
      profile: this.profile,
      previousProfile,
      shadowMapSizeChanged
    });
    this.handleResize();
  }
  /** 运行时切换视觉预设：按需插入/移除调色通道，并通知 onVisualChange。 */
  setVisual(preset) {
    if (this.disposed) return;
    const resolved = resolveVisual(preset);
    if (resolved === this.preset) return;
    this.preset = resolved;
    this.style = VISUAL_STYLES[resolved];
    if (this.post) {
      const needsGrade = gradeNeeded(this.style);
      const rebuild = needsGrade && !this.post.hasGrade || !needsGrade && this.post.hasGrade;
      if (rebuild && this.renderer && this.view) {
        this.post.dispose();
        this.post = null;
        this.ensurePost();
      } else {
        this.post.applyStyle(this.style);
      }
    }
    this.callbacks.onVisualChange?.(this.preset, this.style);
  }
  /** 当前帧统计；尚未创建渲染器时返回 null。 */
  getStats() {
    if (!this.renderer) return null;
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      fps: this.frameMsEma > 0 ? Math.round(1e4 / this.frameMsEma) / 10 : null,
      frameMs: this.frameMsEma > 0 ? Math.round(this.frameMsEma * 100) / 100 : null,
      pixelRatio: this.renderer.getPixelRatio(),
      exposure: Math.round(this.renderer.toneMappingExposure * 1e4) / 1e4,
      quality: this.tier,
      post: this.post !== null,
      visual: this.preset,
      grade: this.post !== null && gradeNeeded(this.style)
    };
  }
  /** 经 WEBGL_lose_context 扩展模拟上下文丢失；不可用返回 false。 */
  loseContext() {
    if (this.disposed || !this.loseExt) return false;
    this.loseExt.loseContext();
    return true;
  }
  /** 请求恢复上下文；仅在 loseContext 之后有意义。 */
  restoreContext() {
    if (this.disposed || !this.loseExt) return false;
    this.loseExt.restoreContext();
    return true;
  }
  ensureRenderer() {
    if (this.renderer) return true;
    if (this.disposed) return false;
    try {
const renderer = new THREE2.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
// [证词 host patch] 生产环境关闭 shader 日志采集：Three r170 在 WebGL 上下文恢复的个别时序下
// gl.getProgramInfoLog() 会返回 null 并在 WebGLProgram.onFirstUse 读 .trim() 抛异常；着色器本身仍正常链接/渲染。
renderer.debug.checkShaderErrors = false;
renderer.setPixelRatio(effectivePixelRatio(window.devicePixelRatio || 1, this.profile));
      renderer.info.autoReset = false;
      renderer.outputColorSpace = THREE2.SRGBColorSpace;
      renderer.toneMapping = THREE2.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE2.PCFSoftShadowMap;
      const canvas = renderer.domElement;
      canvas.className = "fl-canvas";
      canvas.style.position = "absolute";
      canvas.style.inset = "0";
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      canvas.style.touchAction = "none";
      canvas.style.outline = "none";
      if (this.canvasFocusable) canvas.tabIndex = 0;
      if (this.canvasLabel) canvas.setAttribute("aria-label", this.canvasLabel);
      this.container.insertBefore(canvas, this.container.firstChild);
      this.renderer = renderer;
      this.canvas = canvas;
      this.loseExt = renderer.getContext().getExtension("WEBGL_lose_context");
      this.contextGuard.attach(canvas);
      this.contextLost = false;
      if (this.view) this.handleResize();
      return true;
    } catch {
      this.renderer = null;
      this.canvas = null;
      this.loseExt = null;
      return false;
    }
  }
  ensurePost() {
    if (!this.profile.post || !this.renderer || !this.view) return;
    if (this.post) {
      this.post.setScene(this.view.scene);
      this.post.applyStyle(this.style);
      return;
    }
    try {
      this.post = new PostPipeline(this.renderer, this.view.scene, this.view.camera, {
        samples: this.profile.postSamples,
        style: this.style
      });
      this.post.setPixelRatio(this.renderer.getPixelRatio());
    } catch {
      this.post = null;
    }
  }
  advance(dt) {
    const { renderer, view } = this;
    if (!renderer || !view) return;
    this.elapsed += dt;
    const frame = { elapsed: this.elapsed, delta: dt, renderer, scene: view.scene, camera: view.camera };
    for (const task of Array.from(this.frameTasks)) task(frame);
    const baseExposure = view.scene.userData.exposure ?? 1.12;
    renderer.toneMappingExposure = scaledExposure(baseExposure, exposureScaleFor(this.post !== null, this.style));
    renderer.info.reset();
    if (this.post) this.post.render(dt);
    else renderer.render(view.scene, view.camera);
  }
  attachLoop() {
    this.renderer?.setAnimationLoop(this.frame);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.started = false;
    this.contextGuard.dispose();
    this.loseExt = null;
    this.renderer?.setAnimationLoop(null);
    this.post?.dispose();
    this.post = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.canvas?.remove();
    this.canvas = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener("resize", this.handleResize);
    this.frameTasks.clear();
    this.view = null;
  }
};

// src/engine/core/FieldlightStage.ts
import * as THREE7 from "three";

// src/engine/world/textures.ts
import * as THREE3 from "three";
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function makeCanvas(width, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  return [canvas, ctx];
}
function grain(ctx, size, rand, count, alpha, light = true) {
  for (let i = 0; i < count; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * (0.35 + rand() * 0.65)})`;
    const s = 0.6 + rand() * 1.7;
    ctx.fillRect(rand() * size, rand() * size, s, s);
  }
}
function drawPlaster(ctx, size, rand) {
  ctx.fillStyle = "#c9c2b4";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const r = 18 + rand() * 90;
    const x = rand() * size;
    const y = rand() * size;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() > 0.5;
    g.addColorStop(0, dark ? "rgba(70,62,52,0.10)" : "rgba(255,248,232,0.10)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, rand, 1600, 0.06, false);
  grain(ctx, size, rand, 900, 0.05, true);
}
function drawWood(ctx, size, rand, dark = false) {
  ctx.fillStyle = dark ? "#c9b699" : "#dcc9a8";
  ctx.fillRect(0, 0, size, size);
  const lines = dark ? 160 : 110;
  for (let i = 0; i < lines; i++) {
    const y = rand() * size;
    const amp = 2 + rand() * 9;
    const freq = 8e-3 + rand() * 0.02;
    const alpha = 0.05 + rand() * (dark ? 0.2 : 0.14);
    ctx.strokeStyle = `rgba(50,31,16,${alpha})`;
    ctx.lineWidth = 0.6 + rand() * 1.8;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 10) {
      const yy = y + Math.sin(x * freq + i * 1.7) * amp + Math.sin(x * freq * 3.1 + i) * 1.6;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = rand() * size;
    const y = rand() * size;
    for (let k = 5; k > 0; k--) {
      ctx.strokeStyle = `rgba(42,26,14,${0.08 + 0.025 * k})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + k * 2.4, 1.8 + k * 1.3, 0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  grain(ctx, size, rand, 900, 0.055, false);
}
function drawFloor(ctx, size, rand) {
  ctx.fillStyle = "#cdb48e";
  ctx.fillRect(0, 0, size, size);
  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = 0.86 + rand() * 0.22;
    ctx.fillStyle = `rgba(${Math.round(180 * tone)},${Math.round(150 * tone)},${Math.round(110 * tone)},0.5)`;
    ctx.fillRect(0, y, size, ph);
    ctx.strokeStyle = "rgba(35,24,14,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    const joints = 2 + Math.floor(rand() * 2);
    for (let j = 0; j < joints; j++) {
      const x = rand() * size;
      ctx.strokeStyle = "rgba(35,24,14,0.38)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.lineTo(x, y + ph - 2);
      ctx.stroke();
    }
    for (let g = 0; g < 16; g++) {
      const gy = y + rand() * ph;
      ctx.strokeStyle = `rgba(48,31,16,${0.035 + rand() * 0.08})`;
      ctx.lineWidth = 0.7 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 10, size * 0.66, gy + (rand() - 0.5) * 10, size, gy + (rand() - 0.5) * 4);
      ctx.stroke();
    }
  }
  grain(ctx, size, rand, 1200, 0.04, false);
}
function drawBrick(ctx, size, rand) {
  ctx.fillStyle = "#6b6458";
  ctx.fillRect(0, 0, size, size);
  const rows = 10;
  const bh = size / rows;
  const bw = size / 4;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : -bw / 2;
    for (let c = -1; c < 5; c++) {
      const x = c * bw + offset + 3;
      const y = r * bh + 3;
      const shade = 150 + Math.floor(rand() * 55);
      ctx.fillStyle = `rgb(${shade + 22},${shade - 2},${shade - 24})`;
      ctx.fillRect(x, y, bw - 6, bh - 6);
      ctx.fillStyle = "rgba(255,235,205,0.10)";
      ctx.fillRect(x, y, bw - 6, 2);
      ctx.fillStyle = "rgba(30,22,16,0.20)";
      ctx.fillRect(x, y + bh - 9, bw - 6, 3);
    }
  }
  grain(ctx, size, rand, 1800, 0.06, false);
}
function drawPaper(ctx, size, rand) {
  ctx.fillStyle = "#e7dcc1";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = `rgba(92,72,46,${0.025 + rand() * 0.05})`;
    ctx.lineWidth = 0.6;
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 10);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.2, size * 0.5, size * 0.5, size * 0.75);
  g.addColorStop(0, "rgba(255,250,230,0.12)");
  g.addColorStop(1, "rgba(90,65,35,0.16)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  grain(ctx, size, rand, 700, 0.04, false);
}
function drawFabric(ctx, size, rand) {
  ctx.fillStyle = "#c9c3b6";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = `rgba(40,32,24,${0.03 + rand() * 0.035})`;
    ctx.fillRect(i, 0, 1.4, size);
    ctx.fillStyle = `rgba(255,250,235,${0.03 + rand() * 0.03})`;
    ctx.fillRect(0, i, size, 1.2);
  }
  grain(ctx, size, rand, 1500, 0.05, false);
}
function drawLinoleum(ctx, size, rand) {
  const cells = 4;
  const cell = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const v = (x + y) % 2 === 0 ? 196 : 164;
      ctx.fillStyle = `rgb(${v - 8},${v + 2},${v - 10})`;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  ctx.strokeStyle = "rgba(20,22,18,0.45)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= cells; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }
  for (let i = 0; i < 30; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 7;
    ctx.fillStyle = `rgba(60,62,52,${0.04 + rand() * 0.06})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, rand, 1200, 0.035, false);
}
function drawNight(ctx, size, rand) {
  const sky = ctx.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, "#08111f");
  sky.addColorStop(0.55, "#19324c");
  sky.addColorStop(1, "#345269");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 150; i++) {
    const x2 = rand() * size;
    const y = rand() * size * 0.7;
    const a = 0.25 + rand() * 0.6;
    ctx.fillStyle = `rgba(235,242,255,${a})`;
    const r = rand() > 0.9 ? 1.8 : 0.8 + rand() * 0.6;
    ctx.beginPath();
    ctx.arc(x2, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const mx = size * 0.7;
  const my = size * 0.28;
  const glow = ctx.createRadialGradient(mx, my, 0, mx, my, size * 0.26);
  glow.addColorStop(0, "rgba(200,220,240,0.45)");
  glow.addColorStop(0.25, "rgba(150,180,215,0.16)");
  glow.addColorStop(1, "rgba(80,110,150,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#e3e9ec";
  ctx.beginPath();
  ctx.arc(mx, my, size * 0.058, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(160,178,195,0.32)";
  ctx.beginPath();
  ctx.arc(mx - size * 0.016, my - size * 0.013, size * 0.012, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx + size * 0.02, my + size * 0.02, size * 0.017, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#05090f";
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.lineTo(0, size * 0.8);
  let x = 0;
  while (x < size) {
    const w = size * (0.09 + rand() * 0.1);
    const top = size * (0.7 + rand() * 0.12);
    ctx.lineTo(x, top);
    ctx.lineTo(x + w * 0.5, top - size * 0.07);
    ctx.lineTo(x + w, top);
    x += w;
  }
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(255,196,110,${0.35 + rand() * 0.45})`;
    ctx.fillRect(size * (0.08 + rand() * 0.82), size * (0.82 + rand() * 0.09), size * 0.018, size * 0.026);
  }
}
function drawClock(ctx, size, rand) {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = size * 0.465;
  ctx.fillStyle = "#e9dfc8";
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(c, c, r * 0.2, c, c, r);
  g.addColorStop(0, "rgba(255,250,235,0.5)");
  g.addColorStop(1, "rgba(92,70,42,0.28)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2;
    const major = i % 5 === 0;
    const r0 = r * (major ? 0.82 : 0.88);
    const r1 = r * 0.95;
    ctx.strokeStyle = major ? "rgba(38,29,18,0.9)" : "rgba(38,29,18,0.45)";
    ctx.lineWidth = major ? size * 0.011 : size * 4e-3;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0);
    ctx.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = "#2c2216";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(size * 0.12)}px Georgia, 'Times New Roman', serif`;
  const nums = [["12", 0, -0.64], ["3", 0.64, 0], ["6", 0, 0.64], ["9", -0.64, 0]];
  for (const [label, nx, ny] of nums) ctx.fillText(label, c + nx * r, c + ny * r + size * 6e-3);
  ctx.fillStyle = "rgba(80,58,30,0.55)";
  ctx.font = `500 ${Math.round(size * 0.045)}px Georgia, 'Times New Roman', serif`;
  ctx.fillText("FIELDLIGHT", c, c - r * 0.34);
  ctx.fillText("EST. 1931", c, c + r * 0.36);
  grain(ctx, size, rand, 300, 0.04, false);
}
function drawGlow(ctx, size) {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.55)");
  g.addColorStop(0.62, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}
var TextureLibrary = class {
  constructor() {
    this.textures = /* @__PURE__ */ new Map();
  }
  get(kind, options = {}) {
    const rx = options.rx ?? 1;
    const ry = options.ry ?? 1;
    const seed = options.seed ?? 7;
    const defaultSize = kind === "glow" ? 128 : kind === "clock" ? 512 : kind === "paper" ? 256 : 512;
    const size = options.size ?? defaultSize;
    const key = `tex:${kind}:${rx}:${ry}:${seed}:${size}`;
    const cached = this.textures.get(key);
    if (cached) return cached;
    const [canvas, ctx] = makeCanvas(size, size);
    const rand = mulberry32(seed * 7919 + kind.length * 131 + 17);
    switch (kind) {
      case "plaster":
        drawPlaster(ctx, size, rand);
        break;
      case "wood":
        drawWood(ctx, size, rand, false);
        break;
      case "darkwood":
        drawWood(ctx, size, rand, true);
        break;
      case "floor":
        drawFloor(ctx, size, rand);
        break;
      case "brick":
        drawBrick(ctx, size, rand);
        break;
      case "paper":
        drawPaper(ctx, size, rand);
        break;
      case "fabric":
        drawFabric(ctx, size, rand);
        break;
      case "linoleum":
        drawLinoleum(ctx, size, rand);
        break;
      case "night":
        drawNight(ctx, size, rand);
        break;
      case "clock":
        drawClock(ctx, size, rand);
        break;
      case "glow":
        drawGlow(ctx, size);
        break;
    }
    const texture = new THREE3.CanvasTexture(canvas);
    texture.colorSpace = THREE3.SRGBColorSpace;
    texture.wrapS = THREE3.RepeatWrapping;
    texture.wrapT = THREE3.RepeatWrapping;
    texture.repeat.set(rx, ry);
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    this.textures.set(key, texture);
    return texture;
  }
  /** 临时招牌/标签画布；同样纳入缓存与释放。 */
  canvas(key, width, height, draw) {
    const fullKey = `canvas:${key}`;
    const cached = this.textures.get(fullKey);
    if (cached) return cached;
    const [canvas, ctx] = makeCanvas(width, height);
    draw(ctx, canvas);
    const texture = new THREE3.CanvasTexture(canvas);
    texture.colorSpace = THREE3.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    this.textures.set(fullKey, texture);
    return texture;
  }
  dispose() {
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
};

// src/engine/world/materials.ts
import * as THREE4 from "three";
var MaterialLibrary = class {
  constructor() {
    this.materials = /* @__PURE__ */ new Map();
  }
  standard(key, options = {}) {
    const fullKey = `std:${key}`;
    const cached = this.materials.get(fullKey);
    if (cached) return cached;
    const material = new THREE4.MeshStandardMaterial({
      color: options.color ?? 16777215,
      map: options.map ?? null,
      roughness: options.roughness ?? 0.86,
      metalness: options.metalness ?? 0,
      emissive: options.emissive ?? 0,
      emissiveMap: options.emissiveMap ?? null,
      emissiveIntensity: options.emissiveIntensity ?? 0,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      side: options.side ?? THREE4.FrontSide,
      flatShading: options.flatShading ?? false
    });
    this.materials.set(fullKey, material);
    return material;
  }
  basic(key, options = {}) {
    const fullKey = `basic:${key}`;
    const cached = this.materials.get(fullKey);
    if (cached) return cached;
    const material = new THREE4.MeshBasicMaterial({
      color: options.color ?? 16777215,
      map: options.map ?? null,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
      alphaTest: options.alphaTest ?? 0,
      depthWrite: options.depthWrite ?? true,
      depthTest: options.depthTest ?? true,
      side: options.side ?? THREE4.FrontSide,
      toneMapped: options.toneMapped ?? true,
      blending: options.blending ?? THREE4.NormalBlending,
      visible: options.visible ?? true
    });
    this.materials.set(fullKey, material);
    return material;
  }
  sprite(key, options = {}) {
    const fullKey = `sprite:${key}`;
    const cached = this.materials.get(fullKey);
    if (cached) return cached;
    const material = new THREE4.SpriteMaterial({
      map: options.map ?? null,
      color: options.color ?? 16777215,
      opacity: options.opacity ?? 1,
      transparent: options.transparent ?? true,
      depthWrite: options.depthWrite ?? false,
      blending: options.blending ?? THREE4.NormalBlending,
      toneMapped: options.toneMapped ?? false
    });
    this.materials.set(fullKey, material);
    return material;
  }
  has(key) {
    return this.materials.has(key);
  }
  dispose() {
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
};

// src/engine/lighting/rig.ts
import * as THREE5 from "three";
var LightingRig = class {
  constructor(scene, options = {}) {
    this.flickerLights = [];
    this.scene = scene;
    this.exposure = options.exposure ?? 1.12;
    this.defaultShadowMapSize = options.defaultShadowMapSize ?? 1024;
    scene.userData.exposure = this.exposure;
    const hemi = new THREE5.HemisphereLight(
      options.hemisphereSky ?? 9076848,
      options.hemisphereGround ?? 1446157,
      options.hemisphereIntensity ?? 0.5
    );
    scene.add(hemi);
    const ambient = new THREE5.AmbientLight(
      options.ambientColor ?? 4865584,
      options.ambientIntensity ?? 0.42
    );
    scene.add(ambient);
  }
  /** 主投影聚光；默认 1024 阴影贴图、0.68 半影、距离 14m。 */
  addWarmSpot(options) {
    const spot = new THREE5.SpotLight(
      options.color ?? 16756838,
      options.intensity ?? 34,
      options.distance ?? 14,
      options.angle ?? 0.95,
      options.penumbra ?? 0.68,
      options.decay ?? 2
    );
    spot.position.set(...options.position);
    spot.target.position.set(...options.target);
    if (options.castShadow ?? true) {
      const size = options.shadowMapSize ?? this.defaultShadowMapSize;
      spot.castShadow = true;
      spot.shadow.mapSize.set(size, size);
      spot.shadow.bias = -16e-4;
      spot.shadow.normalBias = 0.018;
      spot.shadow.radius = 3;
      spot.shadow.camera.near = 0.2;
      spot.shadow.camera.far = options.distance ?? 14;
    }
    this.scene.add(spot);
    this.scene.add(spot.target);
    this.track(spot, spot.intensity, options.flicker ?? 0.025);
    return spot;
  }
  /** 月光/窗光。投影默认关闭，需要时显式 castShadow: true。 */
  addCoolDirectional(options) {
    const light = new THREE5.DirectionalLight(options.color ?? 9611714, options.intensity ?? 1.05);
    light.position.set(...options.position);
    light.target.position.set(...options.target);
    if (options.castShadow) {
      const extent = options.shadowExtent ?? 7;
      const size = options.shadowMapSize ?? this.defaultShadowMapSize;
      light.castShadow = true;
      light.shadow.mapSize.set(size, size);
      light.shadow.camera.left = -extent;
      light.shadow.camera.right = extent;
      light.shadow.camera.top = extent;
      light.shadow.camera.bottom = -extent;
      light.shadow.camera.near = 0.5;
      light.shadow.camera.far = 30;
      light.shadow.bias = -18e-4;
      light.shadow.normalBias = 0.02;
    }
    this.scene.add(light);
    this.scene.add(light.target);
    return light;
  }
  /** 无阴影点光补亮近景或给某面墙增加色温对比。 */
  addFillPoint(options) {
    const light = new THREE5.PointLight(
      options.color ?? 16761999,
      options.intensity ?? 5.5,
      options.distance ?? 7,
      options.decay ?? 2
    );
    light.position.set(...options.position);
    this.scene.add(light);
    this.track(light, light.intensity, options.flicker ?? 0);
    return light;
  }
  track(light, intensity, amount) {
    if (amount <= 0) return;
    this.flickerLights.push({ light, base: intensity, amount, phase: this.flickerLights.length * 1.91 + 0.37 });
  }
  /** 每帧调用：±amount 的低频呼吸 + 约 9Hz 的细微灯丝抖动。 */
  update(elapsed) {
    for (const item of this.flickerLights) {
      const wobble = Math.sin(elapsed * 2.17 + item.phase) * item.amount + Math.sin(elapsed * 9.3 + item.phase * 2.3) * item.amount * 0.4;
      item.light.intensity = item.base * (1 + wobble);
    }
  }
};

// src/engine/world/stage.ts
import * as THREE6 from "three";
var StageKit = class {
  constructor(scene, textures, materials, addTick) {
    this.scene = scene;
    this.textures = textures;
    this.materials = materials;
    this.addTick = addTick;
    /** 每增加一个蒸汽发射器就递增，避免多个发射器共用同一个 SpriteMaterial 后互相改写 opacity。 */
    this.steamEmitter = 0;
  }
  add(object, parent = this.scene) {
    parent.add(object);
    return object;
  }
  box(size, material, position, options = {}) {
    const mesh = new THREE6.Mesh(new THREE6.BoxGeometry(size[0], size[1], size[2]), material);
    mesh.position.set(...position);
    mesh.rotation.set(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0);
    mesh.castShadow = options.cast ?? true;
    mesh.receiveShadow = options.receive ?? true;
    if (options.name) mesh.name = options.name;
    (options.parent ?? this.scene).add(mesh);
    return mesh;
  }
  cylinder(radiusTop, radiusBottom, height, material, position, options = {}) {
    const geometry = new THREE6.CylinderGeometry(
      radiusTop,
      radiusBottom,
      height,
      options.segments ?? 18,
      1,
      options.openEnded ?? false
    );
    const mesh = new THREE6.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0);
    mesh.castShadow = options.cast ?? true;
    mesh.receiveShadow = options.receive ?? true;
    if (options.name) mesh.name = options.name;
    (options.parent ?? this.scene).add(mesh);
    return mesh;
  }
  sphere(radius, material, position, options = {}) {
    const mesh = new THREE6.Mesh(
      new THREE6.SphereGeometry(radius, options.widthSegments ?? 20, options.heightSegments ?? 14),
      material
    );
    mesh.position.set(...position);
    mesh.rotation.set(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0);
    mesh.castShadow = options.cast ?? true;
    mesh.receiveShadow = options.receive ?? true;
    (options.parent ?? this.scene).add(mesh);
    return mesh;
  }
  plane(width, height, material, position, options = {}) {
    const mesh = new THREE6.Mesh(new THREE6.PlaneGeometry(width, height), material);
    mesh.position.set(...position);
    mesh.rotation.set(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0);
    mesh.castShadow = options.cast ?? false;
    mesh.receiveShadow = options.receive ?? true;
    if (options.name) mesh.name = options.name;
    (options.parent ?? this.scene).add(mesh);
    return mesh;
  }
  group(position = [0, 0, 0], options = {}) {
    const group = new THREE6.Group();
    group.position.set(...position);
    group.rotation.y = options.ry ?? 0;
    if (options.name) group.name = options.name;
    (options.parent ?? this.scene).add(group);
    return group;
  }
  /** 假光晕：加法混合的径向 Sprite，成本远低于后处理 Bloom。 */
  glow(position, width, height, color = 16756838, opacity = 0.45) {
    const material = this.materials.sprite(`glow:${String(color)}:${opacity}`, {
      map: this.textures.get("glow"),
      color,
      opacity,
      blending: THREE6.AdditiveBlending
    });
    const sprite = new THREE6.Sprite(material);
    sprite.position.set(...position);
    sprite.scale.set(width, height, 1);
    this.scene.add(sprite);
    return sprite;
  }
  /** 六面房间外壳 + 踢脚线。前墙也建，确保第一人称 360° 转身不露黑洞。 */
  shell(options) {
    const { width: w, depth: d, height: h } = options;
    const floor = new THREE6.Mesh(new THREE6.PlaneGeometry(w, d), options.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = "shell:floor";
    this.scene.add(floor);
    const ceiling = new THREE6.Mesh(new THREE6.PlaneGeometry(w, d), options.ceiling);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = h;
    ceiling.receiveShadow = true;
    ceiling.name = "shell:ceiling";
    this.scene.add(ceiling);
    const walls = [
      { w, pos: [0, h / 2, -d / 2], ry: 0, name: "back" },
      { w, pos: [0, h / 2, d / 2], ry: Math.PI, name: "front" },
      { w: d, pos: [-w / 2, h / 2, 0], ry: Math.PI / 2, name: "left" },
      { w: d, pos: [w / 2, h / 2, 0], ry: -Math.PI / 2, name: "right" }
    ];
    for (const wall of walls) {
      const mesh = new THREE6.Mesh(new THREE6.PlaneGeometry(wall.w, h), options.wall);
      mesh.position.set(...wall.pos);
      mesh.rotation.y = wall.ry;
      mesh.receiveShadow = true;
      mesh.name = `shell:${wall.name}`;
      this.scene.add(mesh);
    }
    const skirt = 0.16;
    this.box([w, skirt, 0.06], options.skirting, [0, skirt / 2, -d / 2 + 0.04], { cast: false, name: "skirting:back" });
    this.box([w, skirt, 0.06], options.skirting, [0, skirt / 2, d / 2 - 0.04], { cast: false, name: "skirting:front" });
    for (const sx of [-1, 1]) {
      this.box([0.06, skirt, d], options.skirting, [sx * (w / 2 - 0.04), skirt / 2, 0], { cast: false, name: "skirting:side" });
    }
  }
  /** 夜景窗：夜空贴图（MeshBasic）+ 窗框 + 窗台 + 窗帘 + 冷色假光晕。 */
  windowAt(options) {
    const { width: w, height: h } = options;
    const group = new THREE6.Group();
    group.position.set(...options.position);
    group.rotation.y = options.rotationY ?? 0;
    group.name = "window";
    this.scene.add(group);
    const paneMaterial = this.materials.basic("window-night", {
      map: this.textures.get("night", { seed: 13 }),
      color: 13228518,
      toneMapped: false
    });
    const pane = new THREE6.Mesh(new THREE6.PlaneGeometry(w, h), paneMaterial);
    pane.position.z = 0.012;
    group.add(pane);
    const frame = options.frame;
    const sill = options.sill ?? frame;
    const addFrame = (sx, sy, sz, px, py, pz) => {
      const mesh = new THREE6.Mesh(new THREE6.BoxGeometry(sx, sy, sz), frame);
      mesh.position.set(px, py, pz);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    addFrame(w + 0.18, 0.085, 0.09, 0, h / 2 + 0.02, 0.04);
    addFrame(w + 0.18, 0.085, 0.09, 0, -h / 2 - 0.02, 0.04);
    addFrame(0.085, h + 0.1, 0.09, -w / 2 - 0.01, 0, 0.04);
    addFrame(0.085, h + 0.1, 0.09, w / 2 + 0.01, 0, 0.04);
    addFrame(0.045, h, 0.06, 0, 0, 0.05);
    addFrame(w, 0.045, 0.06, 0, 0.08, 0.05);
    const sillMesh = new THREE6.Mesh(new THREE6.BoxGeometry(w + 0.36, 0.065, 0.24), sill);
    sillMesh.position.set(0, -h / 2 - 0.095, 0.1);
    sillMesh.receiveShadow = true;
    sillMesh.castShadow = false;
    group.add(sillMesh);
    if (options.curtain) {
      const cw = w * 0.21;
      for (const sx of [-1, 1]) {
        const curtain = new THREE6.Mesh(new THREE6.PlaneGeometry(cw, h * 1.09, 1, 1), options.curtain);
        curtain.position.set(sx * (w / 2 - cw * 0.34), 0.01, 0.085);
        curtain.receiveShadow = true;
        group.add(curtain);
      }
      const rod = new THREE6.Mesh(new THREE6.CylinderGeometry(0.022, 0.022, w + 0.5, 10), frame);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, h / 2 + 0.16, 0.11);
      rod.castShadow = false;
      group.add(rod);
    }
    const halo = new THREE6.Sprite(this.materials.sprite("window-halo", {
      map: this.textures.get("glow"),
      color: 7312324,
      opacity: 0.2,
      blending: THREE6.AdditiveBlending
    }));
    halo.scale.set(w * 2.5, h * 2.7, 1);
    halo.position.set(0, 0, 0.13);
    group.add(halo);
    return group;
  }
  /** 挂钟：Canvas 钟面 + 金属圈 + 三根真实走字的指针（从 startSeconds 起随场景时间推进）。 */
  clock(options) {
    const radius = options.radius ?? 0.23;
    const group = new THREE6.Group();
    group.position.set(...options.position);
    group.rotation.y = options.rotationY ?? 0;
    group.name = "clock";
    this.scene.add(group);
    const face = new THREE6.Mesh(
      new THREE6.CircleGeometry(radius, 48),
      this.materials.basic("clock-face", {
        map: this.textures.get("clock", { seed: 11 }),
        transparent: true,
        alphaTest: 0.04,
        toneMapped: false
      })
    );
    face.position.z = 0.016;
    group.add(face);
    const brass = this.materials.standard("clock-brass", { color: 9334588, roughness: 0.42, metalness: 0.65 });
    const rim = new THREE6.Mesh(new THREE6.TorusGeometry(radius * 1.02, radius * 0.075, 10, 40), brass);
    rim.position.z = 0.02;
    rim.castShadow = false;
    group.add(rim);
    const handMaterial = this.materials.standard("clock-hand", { color: 1709586, roughness: 0.55, metalness: 0.35 });
    const secondMaterial = this.materials.standard("clock-second", { color: 9383716, roughness: 0.5, metalness: 0.2 });
    const makeHand = (length, width, depth, material, z) => {
      const pivot = new THREE6.Group();
      pivot.position.z = z;
      const mesh = new THREE6.Mesh(new THREE6.BoxGeometry(width, length, depth), material);
      mesh.position.y = length * 0.42;
      mesh.castShadow = false;
      pivot.add(mesh);
      group.add(pivot);
      return pivot;
    };
    const hour = makeHand(radius * 0.52, radius * 0.07, 8e-3, handMaterial, 0.034);
    const minute = makeHand(radius * 0.78, radius * 0.045, 8e-3, handMaterial, 0.042);
    const second = makeHand(radius * 0.86, radius * 0.018, 6e-3, secondMaterial, 0.05);
    const hub = new THREE6.Mesh(new THREE6.CylinderGeometry(radius * 0.075, radius * 0.075, 0.02, 16), brass);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.052;
    group.add(hub);
    const start = options.startSeconds ?? 23 * 3600 + 42 * 60 + 10;
    const update = (elapsed) => {
      const total = start + elapsed;
      const seconds = total % 60;
      const minutes = total / 60 % 60;
      const hours = total / 3600 % 12;
      hour.rotation.z = -(hours / 12) * Math.PI * 2;
      minute.rotation.z = -(minutes / 60) * Math.PI * 2;
      second.rotation.z = -(seconds / 60) * Math.PI * 2;
    };
    update(0);
    this.addTick((elapsed) => update(elapsed));
    return group;
  }
  /** 浮尘：Points + 柔光贴图，整团绕中心极慢旋转并上下浮动。 */
  dust(options) {
    const count = options.count ?? 180;
    const rand = mulberry32((options.seed ?? 5) * 104729 + 31);
    const center = [
      (options.min[0] + options.max[0]) / 2,
      (options.min[1] + options.max[1]) / 2,
      (options.min[2] + options.max[2]) / 2
    ];
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * (options.max[0] - options.min[0]);
      positions[i * 3 + 1] = (rand() - 0.5) * (options.max[1] - options.min[1]);
      positions[i * 3 + 2] = (rand() - 0.5) * (options.max[2] - options.min[2]);
    }
    const geometry = new THREE6.BufferGeometry();
    geometry.setAttribute("position", new THREE6.BufferAttribute(positions, 3));
    const material = new THREE6.PointsMaterial({
      color: options.color ?? 16766618,
      size: options.size ?? 0.022,
      map: this.textures.get("glow"),
      transparent: true,
      opacity: options.opacity ?? 0.26,
      alphaTest: 0.01,
      depthWrite: false,
      blending: THREE6.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false
    });
    const points = new THREE6.Points(geometry, material);
    points.frustumCulled = false;
    points.position.set(0, 0, 0);
    const cloud = new THREE6.Group();
    cloud.position.set(...center);
    cloud.add(points);
    this.scene.add(cloud);
    const spin = options.spin ?? 0.014;
    const phase = (options.seed ?? 5) * 0.37;
    this.addTick((elapsed) => {
      cloud.rotation.y = elapsed * spin;
      cloud.position.y = center[1] + Math.sin(elapsed * 0.22 + phase) * 0.03;
    });
    return points;
  }
  /** 蒸汽：少量径向 Sprite 从杯口/蒸汽源上升、扩散、明灭。 */
  steam(options) {
    const count = options.count ?? 6;
    const group = new THREE6.Group();
    group.position.set(...options.position);
    group.name = "steam";
    this.scene.add(group);
    const baseOpacity = options.opacity ?? 0.15;
    const size = options.size ?? 0.32;
    const rise = options.rise ?? 0.95;
    const period = options.period ?? 5.4;
    const emitter = ++this.steamEmitter;
    const puffs = [];
    for (let i = 0; i < count; i++) {
      const phase = i / count;
      const material = this.materials.sprite(`steam:${emitter}:${i}:${String(options.color ?? 16773596)}`, {
        map: this.textures.get("glow"),
        color: options.color ?? 16773596,
        opacity: 0,
        blending: THREE6.AdditiveBlending
      });
      const sprite = new THREE6.Sprite(material);
      sprite.position.set(0, 0, 0);
      group.add(sprite);
      puffs.push({ sprite, phase, drift: (i / count - 0.5) * 0.1, baseX: 0, baseZ: 0 });
    }
    this.addTick((elapsed) => {
      for (let i = 0; i < puffs.length; i++) {
        const puff = puffs[i];
        const t = ((elapsed / period + puff.phase) % 1 + 1) % 1;
        puff.sprite.position.set(
          puff.baseX + Math.sin(elapsed * 0.9 + i * 2.1 + t * 4) * 0.075 * (0.3 + t) + puff.drift,
          rise * t,
          puff.baseZ + Math.cos(elapsed * 0.7 + i * 1.3 + t * 3) * 0.05 * (0.3 + t)
        );
        const s = size * (0.55 + t * 0.85);
        puff.sprite.scale.set(s, s, 1);
        puff.sprite.material.opacity = baseOpacity * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.sin(elapsed + i));
      }
    });
    return group;
  }
};

// src/engine/core/FieldlightStage.ts
var FieldlightStage = class {
  constructor(options = {}) {
    this.scene = new THREE7.Scene();
    this.textures = new TextureLibrary();
    this.materials = new MaterialLibrary();
    this.ticks = [];
    this.disposers = [];
    this.disposed = false;
    this.add = (object) => {
      this.scene.add(object);
      return object;
    };
    this.animate = (fn) => {
      this.ticks.push(fn);
    };
    this.onDispose = (fn) => {
      this.disposers.push(fn);
    };
    this.setExposure = (value) => {
      this.scene.userData.exposure = value;
    };
    this.root = options.root;
    if (options.background !== null) this.scene.background = new THREE7.Color(options.background ?? 460293);
    const fogDensity = options.fogDensity ?? 0.016;
    if (fogDensity > 0) this.scene.fog = new THREE7.FogExp2(options.fogColor ?? 526086, fogDensity);
    this.lighting = new LightingRig(this.scene, {
      ...options.lighting ?? {},
      defaultShadowMapSize: options.shadowMapSize ?? options.lighting?.defaultShadowMapSize,
      exposure: options.exposure ?? options.lighting?.exposure
    });
    this.stage = new StageKit(this.scene, this.textures, this.materials, this.animate);
  }
  /** 每帧更新：先执行场景/动画 ticks，再执行灯光闪烁。 */
  update(elapsed, dt) {
    if (this.disposed) return;
    for (const tick of this.ticks) tick(elapsed, dt);
    this.lighting.update(elapsed);
  }
  /** 释放场景 GPU 资源、外部 disposer、贴图与材质库；幂等。 */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const dispose of this.disposers) {
      try {
        dispose();
      } catch {
      }
    }
    const geometries = /* @__PURE__ */ new Set();
    const matSet = /* @__PURE__ */ new Set();
    this.scene.traverse((object) => {
      const node = object;
      if (node.geometry && (node.isMesh || node.isPoints || node.isLine)) geometries.add(node.geometry);
      if (Array.isArray(node.material)) node.material.forEach((m) => matSet.add(m));
      else if (node.material) matSet.add(node.material);
    });
    geometries.forEach((g) => g.dispose());
    matSet.forEach((m) => m.dispose());
    this.textures.dispose();
    this.materials.dispose();
    this.scene.clear();
    this.ticks = [];
    this.disposers = [];
  }
};

// src/engine/portraits/Portrait.ts
import * as THREE9 from "three";

// src/engine/portraits/placeholder.ts
import * as THREE8 from "three";
var SERIF = '"Noto Serif SC", "Songti SC", "SimSun", Georgia, serif';
var SANS = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
function createPlaceholderTexture(label = "\u7B49\u5F85\u7ACB\u7ED8") {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1152;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");
  const w = canvas.width;
  const h = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#172a26");
  bg.addColorStop(0.55, "#101d1c");
  bg.addColorStop(1, "#090f12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  let seed = 91;
  const rand = () => {
    seed = seed * 1664525 + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(225,200,150,${0.015 + rand() * 0.035})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
  ctx.strokeStyle = "#a98a54";
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, w - 72, h - 72);
  ctx.strokeStyle = "rgba(169,138,84,0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, w - 96, h - 96);
  for (const [cx, cy] of [[48, 48], [w - 48, 48], [48, h - 48], [w - 48, h - 48]]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "#c3a366";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#c3a366";
    ctx.fill();
    ctx.restore();
  }
  const halo = ctx.createRadialGradient(w / 2, 470, 30, w / 2, 470, 320);
  halo.addColorStop(0, "rgba(214,165,95,0.25)");
  halo.addColorStop(0.55, "rgba(160,120,70,0.08)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(80, 140, w - 160, 680);
  ctx.strokeStyle = "rgba(190,157,98,0.36)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, 460, 188, 0, Math.PI * 2);
  ctx.stroke();
  const figure = ctx.createLinearGradient(0, 300, 0, 1010);
  figure.addColorStop(0, "#8f8068");
  figure.addColorStop(0.45, "#5f5b52");
  figure.addColorStop(1, "#273234");
  ctx.fillStyle = figure;
  ctx.beginPath();
  ctx.ellipse(w / 2, 452, 104, 136, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 58, 560);
  ctx.lineTo(w / 2 + 58, 560);
  ctx.lineTo(w / 2 + 72, 688);
  ctx.bezierCurveTo(w / 2 + 205, 712, w / 2 + 296, 790, w / 2 + 322, 1012);
  ctx.lineTo(w / 2 - 322, 1012);
  ctx.bezierCurveTo(w / 2 - 296, 790, w / 2 - 205, 712, w / 2 - 72, 688);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(227,196,134,0.55)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w / 2, 452, 104, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 72, 688);
  ctx.bezierCurveTo(w / 2 - 205, 712, w / 2 - 296, 790, w / 2 - 322, 1012);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(220,192,140,0.82)";
  ctx.font = `500 23px ${SANS}`;
  ctx.fillText("P O R T R A I T   P E N D I N G", w / 2, 152);
  ctx.strokeStyle = "rgba(190,157,98,0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 96, 178);
  ctx.lineTo(w / 2 + 96, 178);
  ctx.stroke();
  ctx.fillStyle = "#ead9b8";
  ctx.font = `600 66px ${SERIF}`;
  ctx.fillText("\u7ACB\u7ED8\u5F85\u8865", w / 2, 1080);
  ctx.fillStyle = "rgba(228,208,172,0.82)";
  const size = label.length > 16 ? 25 : 30;
  ctx.font = `500 ${size}px ${SANS}`;
  ctx.fillText(label, w / 2, 1128);
  ctx.fillStyle = "rgba(190,157,98,0.62)";
  ctx.font = `400 19px ${SANS}`;
  ctx.fillText("2:3 \xB7 \u900F\u660E PNG \xB7 1024 \xD7 1536", w / 2, 1164);
  const texture = new THREE8.CanvasTexture(canvas);
  texture.colorSpace = THREE8.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE8.LinearFilter;
  texture.magFilter = THREE8.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// src/engine/portraits/Portrait.ts
function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
    image.onerror = () => {
      image.onload = null;
      image.onerror = null;
      resolve(null);
    };
    image.src = url;
  });
}
function createPortrait(options, hooks) {
  const height = options.height ?? 1.44;
  const aspect = options.aspect ?? 2 / 3;
  const label = options.label ?? "\u7B49\u5F85\u7ACB\u7ED8";
  const placeholder = createPlaceholderTexture(label);
  let placeholderDisposed = false;
  let loadedTexture = null;
  let disposed = false;
  let source = "loading";
  const material = new THREE9.MeshBasicMaterial({
    map: placeholder,
    transparent: true,
    alphaTest: 0.03,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    color: options.color ?? 16773340,
    side: THREE9.DoubleSide
  });
  const geometry = new THREE9.PlaneGeometry(height * aspect, height);
  const mesh = new THREE9.Mesh(geometry, material);
  mesh.position.set(...options.position);
  mesh.name = "portrait:2d";
  mesh.renderOrder = 1;
  const disposePlaceholder = () => {
    if (placeholderDisposed) return;
    placeholderDisposed = true;
    placeholder.dispose();
  };
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    disposePlaceholder();
    loadedTexture?.dispose();
    loadedTexture = null;
    geometry.dispose();
    material.dispose();
  };
  hooks.onDispose(cleanup);
  const baseY = options.position[1];
  const phase = options.phase ?? 0.45;
  hooks.animate((elapsed) => {
    if (disposed) return;
    mesh.position.y = baseY + Math.sin(elapsed * 1.25 + phase) * 28e-4;
    mesh.rotation.z = Math.sin(elapsed * 0.7 + phase) * 279e-5;
  });
  const setSource = (next) => {
    source = next;
    options.onSourceChange?.(next);
  };
  setSource("loading");
  const whenReady = (async () => {
    const allowNetwork = typeof location === "undefined" ? false : location.protocol !== "file:";
    if (options.forcePlaceholder || !allowNetwork || options.sources.length === 0) {
      if (!disposed) setSource("placeholder");
      return "placeholder";
    }
    let image = null;
    for (const url of options.sources) {
      image = await loadImage(url);
      if (image || disposed) break;
    }
    if (disposed) return "placeholder";
    if (!image) {
      setSource("placeholder");
      return "placeholder";
    }
    const texture = new THREE9.Texture(image);
    texture.colorSpace = THREE9.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.minFilter = THREE9.LinearFilter;
    texture.magFilter = THREE9.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    loadedTexture = texture;
    material.map = texture;
    material.needsUpdate = true;
    disposePlaceholder();
    setSource("image");
    return "image";
  })();
  return { mesh, source: () => source, whenReady, dispose: cleanup };
}

// src/engine/interaction/movement.ts
var WALK_RADIUS = 0.28;
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function collidesWithObstacles(x, z, obstacles, radius = WALK_RADIUS) {
  for (const o of obstacles) {
    if (x > o.minX - radius && x < o.maxX + radius && z > o.minZ - radius && z < o.maxZ + radius) return true;
  }
  return false;
}
function resolveMove(position, dx, dz, bounds, obstacles = [], radius = WALK_RADIUS) {
  let x = position.x;
  let z = position.z;
  let targetX = clamp(x + dx, bounds.minX, bounds.maxX);
  for (const o of obstacles) {
    const inZBand = z > o.minZ - radius && z < o.maxZ + radius;
    if (!inZBand) continue;
    const left = o.minX - radius;
    const right = o.maxX + radius;
    if (dx > 0 && x <= left && targetX > left) targetX = Math.min(targetX, left);
    else if (dx < 0 && x >= right && targetX < right) targetX = Math.max(targetX, right);
  }
  if (!collidesWithObstacles(targetX, z, obstacles, radius)) x = targetX;
  let targetZ = clamp(z + dz, bounds.minZ, bounds.maxZ);
  for (const o of obstacles) {
    const inXBand = x > o.minX - radius && x < o.maxX + radius;
    if (!inXBand) continue;
    const front = o.maxZ + radius;
    const back = o.minZ - radius;
    if (dz > 0 && z <= back && targetZ > back) targetZ = Math.min(targetZ, back);
    else if (dz < 0 && z >= front && targetZ < front) targetZ = Math.max(targetZ, front);
  }
  if (!collidesWithObstacles(x, targetZ, obstacles, radius)) z = targetZ;
  return { x, z };
}

// src/engine/core/capabilities.ts
function supportsWebGL2() {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

// src/engine/types.ts
var ENGINE_VERSION = "0.7.0";

export {
  QUALITY_PROFILES,
  DEFAULT_QUALITY,
  resolveQuality,
  effectivePixelRatio,
  FIELDLIGHT_STYLE,
  UE4_STYLE,
  VISUAL_STYLES,
  DEFAULT_VISUAL,
  resolveVisual,
  gradeNeeded,
  vignetteUsesShader,
  scaledExposure,
  exposureScaleFor,
  PostPipeline,
  ContextGuard,
  FieldlightRenderer,
  mulberry32,
  TextureLibrary,
  MaterialLibrary,
  LightingRig,
  StageKit,
  FieldlightStage,
  createPlaceholderTexture,
  createPortrait,
  WALK_RADIUS,
  collidesWithObstacles,
  resolveMove,
  supportsWebGL2,
  ENGINE_VERSION
};
//# sourceMappingURL=chunk-KNT3SMTP.js.map
