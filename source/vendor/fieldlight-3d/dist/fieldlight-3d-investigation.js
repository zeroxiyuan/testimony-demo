import {
  ContextGuard,
  DEFAULT_QUALITY,
  DEFAULT_VISUAL,
  ENGINE_VERSION,
  FIELDLIGHT_STYLE,
  FieldlightRenderer,
  FieldlightStage,
  LightingRig,
  MaterialLibrary,
  PostPipeline,
  QUALITY_PROFILES,
  StageKit,
  TextureLibrary,
  UE4_STYLE,
  VISUAL_STYLES,
  WALK_RADIUS,
  collidesWithObstacles,
  createPlaceholderTexture,
  createPortrait,
  effectivePixelRatio,
  exposureScaleFor,
  gradeNeeded,
  mulberry32,
  resolveMove,
  resolveQuality,
  resolveVisual,
  scaledExposure,
  supportsWebGL2,
  vignetteUsesShader
} from "./chunks/chunk-KNT3SMTP.js";

// src/engine/core/InvestigationEngine.ts
import * as THREE3 from "three";

// src/engine/state/InvestigationStore.ts
var InvestigationStore = class {
  constructor(initialRoomId, options = {}) {
    this.seen = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
    this.focused = null;
    this.modal = null;
    this.locked = false;
    this.currentMode = "3d";
    this.currentRoom = initialRoomId;
    this.storageKey = options.storageKey;
    this.restore();
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit() {
    for (const listener of this.listeners) listener();
  }
  restore() {
    if (!this.storageKey) return;
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.seen && typeof parsed.seen === "object") {
        for (const [id, value] of Object.entries(parsed.seen)) {
          if (value === true) this.seen.set(id, true);
        }
      }
    } catch {
    }
  }
  persist() {
    if (!this.storageKey) return;
    try {
      const seen = {};
      for (const [id, value] of this.seen) if (value) seen[id] = true;
      sessionStorage.setItem(this.storageKey, JSON.stringify({ seen }));
    } catch {
    }
  }
  get currentRoomId() {
    return this.currentRoom;
  }
  get mode() {
    return this.currentMode;
  }
  get focusedId() {
    return this.focused;
  }
  get modalId() {
    return this.modal;
  }
  get pointerLocked() {
    return this.locked;
  }
  isSeen(id) {
    return this.seen.get(id) === true;
  }
  seenCount() {
    return this.seen.size;
  }
  setRoom(id) {
    if (this.currentRoom === id && this.modal === null && this.focused === null) return;
    this.currentRoom = id;
    this.modal = null;
    this.focused = null;
    this.locked = false;
    this.emit();
  }
  setMode(mode) {
    if (this.currentMode === mode) return;
    this.currentMode = mode;
    this.modal = null;
    this.focused = null;
    this.locked = false;
    this.emit();
  }
  setFocused(id) {
    if (this.focused === id) return;
    this.focused = id;
    this.emit();
  }
  setPointerLocked(locked) {
    if (this.locked === locked) return;
    this.locked = locked;
    this.emit();
  }
  /** 打开条目即视为“已看/已查”；聚焦与弹层互斥。 */
  openEntry(id) {
    const firstTime = !this.seen.has(id);
    if (firstTime) this.seen.set(id, true);
    const changed = this.modal !== id || this.focused !== null;
    this.modal = id;
    this.focused = null;
    if (firstTime) this.persist();
    if (changed) this.emit();
  }
  closeModal() {
    if (this.modal === null && this.focused === null) return;
    this.modal = null;
    this.focused = null;
    this.emit();
  }
  /** 清空已阅进度与瞬态交互状态；保留当前房间和显示模式。 */
  resetProgress() {
    this.seen.clear();
    this.focused = null;
    this.modal = null;
    this.locked = false;
    this.persist();
    this.emit();
  }
  /** 向后兼容既有测试/调用方。 */
  resetForTest() {
    this.resetProgress();
  }
  /** 引擎销毁时清空订阅者，防止遗留回调触碰已释放的 DOM/Scene。 */
  dispose() {
    this.listeners.clear();
  }
};

// src/engine/interaction/Interactables.ts
import * as THREE from "three";
var GOLD = 15910251;
var TEAL = 8381380;
function markerPosition(def) {
  if (def.marker) return def.marker;
  return [def.center[0], def.center[1], def.center[2] + def.size[2] / 2 + 0.16];
}
var InteractableField = class {
  constructor(definitions) {
    this.group = new THREE.Group();
    this.hitMeshes = [];
    this.runtimes = /* @__PURE__ */ new Map();
    this.focusedId = null;
    this.group.name = "interactables";
    this.goldMarker = new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
    this.tealMarker = new THREE.MeshBasicMaterial({ color: TEAL, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false });
    this.goldLine = new THREE.LineBasicMaterial({ color: GOLD, toneMapped: false, transparent: true, depthTest: false, depthWrite: false });
    this.tealLine = new THREE.LineBasicMaterial({ color: TEAL, toneMapped: false, transparent: true, depthTest: false, depthWrite: false });
    this.hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
    definitions.forEach((def, index) => this.add(def, index));
  }
  add(def, index) {
    if (this.runtimes.has(def.id)) throw new Error(`Duplicate interaction id: ${def.id}`);
    const [cx, cy, cz] = def.center;
    const [w, h, d] = def.size;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.hitMaterial);
    hit.position.set(cx, cy, cz);
    hit.name = `hit:${def.id}`;
    hit.userData.interactionId = def.id;
    hit.updateMatrixWorld(true);
    this.group.add(hit);
    this.hitMeshes.push(hit);
    const mp = markerPosition(def);
    const marker = new THREE.Group();
    marker.position.set(mp[0], mp[1], mp[2]);
    marker.name = `marker:${def.id}`;
    const icon = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), this.goldMarker);
    icon.castShadow = false;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 6e-3, 8, 36), this.goldMarker);
    ring.castShadow = false;
    marker.add(icon, ring);
    this.group.add(marker);
    const pad = 0.04;
    const hw = w / 2 + pad;
    const hh = h / 2 + pad;
    const hd = d / 2 + pad;
    const len = Math.min(0.22, Math.max(0.08, Math.min(w, h, d) * 0.2));
    const verts = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const x = sx * hw;
          const y = sy * hh;
          const z = sz * hd;
          verts.push(x, y, z, x - sx * len, y, z);
          verts.push(x, y, z, x, y - sy * len, z);
          verts.push(x, y, z, x, y, z - sz * len);
        }
      }
    }
    const bracketGeometry = new THREE.BufferGeometry();
    bracketGeometry.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    const bracket = new THREE.LineSegments(bracketGeometry, this.goldLine);
    bracket.position.set(cx, cy, cz);
    bracket.name = `bracket:${def.id}`;
    bracket.renderOrder = 20;
    bracket.frustumCulled = false;
    bracket.visible = false;
    this.group.add(bracket);
    this.runtimes.set(def.id, {
      def,
      marker,
      icon,
      bracket,
      baseScale: def.markerScale ?? 1,
      index,
      done: false
    });
  }
  /** 与状态仓库同步“已读/已查”；完成后标记转青绿、缩到 0.86 并放慢旋转。 */
  setDone(id, done) {
    const rt = this.runtimes.get(id);
    if (!rt || rt.done === done) return;
    rt.done = done;
    rt.marker.traverse((child) => {
      if (child instanceof THREE.Mesh) child.material = done ? this.tealMarker : this.goldMarker;
    });
    rt.bracket.material = done ? this.tealLine : this.goldLine;
  }
  setFocused(id, modalOpen) {
    this.focusedId = id;
    for (const [key, rt] of this.runtimes) {
      rt.bracket.visible = !modalOpen && key === id;
    }
  }
  update(elapsed) {
    for (const rt of this.runtimes.values()) {
      const speed = rt.done ? 0.28 : 0.75;
      rt.marker.rotation.y = elapsed * speed;
      const pulse = rt.done ? 0.86 : 1 + Math.sin(elapsed * 2.05 + rt.index * 1.3) * 0.06;
      rt.marker.scale.setScalar(rt.baseScale * pulse);
    }
  }
  getFocusedId() {
    return this.focusedId;
  }
  getDefinition(id) {
    return this.runtimes.get(id)?.def ?? null;
  }
};

// src/engine/interaction/AimController.ts
import * as THREE2 from "three";
var MOVE_CODES = /* @__PURE__ */ new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
var LOOK_MIN = -0.95;
var LOOK_MAX = 0.85;
var WALK_SPEED = 1.55;
var TOUCH_DRAG_THRESHOLD = 10;
var TOUCH_LOOK_X = 38e-4;
var TOUCH_LOOK_Y = 31e-4;
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
var AimController = class {
  constructor(options) {
    this.raycaster = new THREE2.Raycaster();
    this.aim = new THREE2.Vector2(0, 0);
    this.keys = /* @__PURE__ */ new Set();
    this.touchMoveKeys = /* @__PURE__ */ new Set();
    this.activeMovePointers = /* @__PURE__ */ new Map();
    this.walkPhase = 0;
    this.aimX = 0;
    this.aimY = 0;
    this.aimPctX = 50;
    this.aimPctY = 50;
    this.focusedId = null;
    this.locked = false;
    this.dragging = false;
    this.lastDragX = 0;
    this.lastDragY = 0;
    this.lastClientX = null;
    this.lastClientY = null;
    this.touchPointerId = null;
    this.touchDragging = false;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchLastX = 0;
    this.touchLastY = 0;
    this.disposed = false;
    this.onPointerDown = (event) => {
      if (this.disposed || this.isBlocked()) return;
      if (event.pointerType === "touch") {
        if (this.touchPointerId !== null || event.button !== 0) return;
        event.preventDefault();
        this.touchPointerId = event.pointerId;
        this.touchDragging = false;
        this.touchStartX = event.clientX;
        this.touchStartY = event.clientY;
        this.touchLastX = event.clientX;
        this.touchLastY = event.clientY;
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
        this.applyAimFromClient(event.clientX, event.clientY);
        try {
          this.canvas.setPointerCapture(event.pointerId);
        } catch {
        }
        return;
      }
      if (event.button !== 0) return;
      this.lastClientX = event.clientX;
      this.lastClientY = event.clientY;
      this.dragging = true;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.applyAimFromClient(event.clientX, event.clientY);
      if (!this.testMode) this.requestLock();
    };
    this.onTouchPointerMove = (event) => {
      if (event.pointerType !== "touch" || event.pointerId !== this.touchPointerId || this.disposed) return;
      this.lastClientX = event.clientX;
      this.lastClientY = event.clientY;
      if (this.isBlocked()) {
        this.cancelTouchGesture();
        return;
      }
      if (!this.touchDragging) {
        const distance = Math.hypot(event.clientX - this.touchStartX, event.clientY - this.touchStartY);
        if (distance < TOUCH_DRAG_THRESHOLD) return;
        this.touchDragging = true;
      }
      event.preventDefault();
      const dx = event.clientX - this.touchLastX;
      const dy = event.clientY - this.touchLastY;
      this.touchLastX = event.clientX;
      this.touchLastY = event.clientY;
      this.yaw -= dx * TOUCH_LOOK_X;
      this.pitch = clamp(this.pitch - dy * TOUCH_LOOK_Y, LOOK_MIN, LOOK_MAX);
      this.applyAimFromClient(event.clientX, event.clientY);
    };
    this.onTouchPointerEnd = (event) => {
      if (event.pointerType !== "touch" || event.pointerId !== this.touchPointerId) return;
      event.preventDefault();
      this.lastClientX = event.clientX;
      this.lastClientY = event.clientY;
      this.applyAimFromClient(event.clientX, event.clientY);
      this.cancelTouchGesture();
    };
    this.onMoveButtonDown = (event) => {
      if (this.disposed || this.isBlocked()) return;
      const button = event.currentTarget;
      const code = button.dataset.flMove ?? "";
      if (!MOVE_CODES.has(code)) return;
      event.preventDefault();
      this.activeMovePointers.set(event.pointerId, code);
      this.syncTouchMoveKeys();
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
      }
    };
    this.onMoveButtonEnd = (event) => {
      this.activeMovePointers.delete(event.pointerId);
      this.syncTouchMoveKeys();
    };
    this.onMouseUp = () => {
      this.dragging = false;
    };
    this.onMouseMove = (event) => {
      if (this.disposed) return;
      this.lastClientX = event.clientX;
      this.lastClientY = event.clientY;
      if (this.isBlocked()) {
        this.dragging = false;
        return;
      }
      if (this.locked) {
        const dx = event.movementX || 0;
        const dy = event.movementY || 0;
        if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;
        this.yaw -= dx * 24e-4;
        this.pitch = clamp(this.pitch - dy * 21e-4, LOOK_MIN, LOOK_MAX);
        this.aimX = 0;
        this.aimY = 0;
        this.applyAimCss(50, 50);
        return;
      }
      if (this.dragging && (event.buttons & 1) === 1) {
        const dx = event.clientX - this.lastDragX;
        const dy = event.clientY - this.lastDragY;
        this.lastDragX = event.clientX;
        this.lastDragY = event.clientY;
        this.yaw -= dx * 42e-4;
        this.pitch = clamp(this.pitch - dy * 35e-4, LOOK_MIN, LOOK_MAX);
      }
      this.applyAimFromClient(event.clientX, event.clientY);
    };
    this.onPointerLockChangeEvent = () => {
      if (this.disposed) return;
      const nowLocked = document.pointerLockElement === this.canvas;
      if (nowLocked === this.locked) return;
      this.locked = nowLocked;
      this.dragging = false;
      if (nowLocked) {
        this.aimX = 0;
        this.aimY = 0;
        this.applyAimCss(50, 50);
      } else {
        this.refreshFreeAim();
      }
      this.onPointerLockChange(nowLocked);
    };
    this.onPointerLockError = () => {
      this.dragging = false;
    };
    this.onBlur = () => {
      this.cancelInput();
    };
    this.onKeyDown = (event) => {
      if (this.disposed) return;
      const target = event.target;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.code === "KeyF") {
        if (event.repeat || this.isBlocked()) return;
        const id = this.focusedId;
        if (!id) return;
        event.preventDefault();
        this.onActivate(id);
        return;
      }
      if (MOVE_CODES.has(event.code)) {
        this.keys.add(event.code);
        if (!this.isBlocked()) event.preventDefault();
      }
    };
    this.onKeyUp = (event) => {
      this.keys.delete(event.code);
    };
    this.canvas = options.canvas;
    this.camera = options.camera;
    this.root = options.root;
    this.hitMeshes = options.hitMeshes;
    this.bounds = options.bounds;
    this.obstacles = options.obstacles ?? [];
    this.testMode = options.testMode;
    this.touchControls = options.touchControls ?? null;
    this.moveButtons = this.touchControls ? Array.from(this.touchControls.querySelectorAll("[data-fl-move]")) : [];
    this.isBlocked = options.isBlocked;
    this.onFocus = options.onFocus;
    this.onActivate = options.onActivate;
    this.onPointerLockChange = options.onPointerLockChange;
    this.spawnY = options.spawn.position[1];
    this.yaw = options.spawn.yaw;
    this.pitch = options.spawn.pitch;
    this.px = options.spawn.position[0];
    this.py = options.spawn.position[1];
    this.pz = options.spawn.position[2];
    this.camera.rotation.order = "YXZ";
    this.applyCameraTransform();
    this.applyAimCss(50, 50);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onTouchPointerMove);
    this.canvas.addEventListener("pointerup", this.onTouchPointerEnd);
    this.canvas.addEventListener("pointercancel", this.onTouchPointerEnd);
    for (const button of this.moveButtons) {
      button.addEventListener("pointerdown", this.onMoveButtonDown);
      button.addEventListener("pointerup", this.onMoveButtonEnd);
      button.addEventListener("pointercancel", this.onMoveButtonEnd);
      button.addEventListener("lostpointercapture", this.onMoveButtonEnd);
    }
    window.addEventListener("mousemove", this.onMouseMove, { passive: true });
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("pointerlockchange", this.onPointerLockChangeEvent);
    document.addEventListener("pointerlockerror", this.onPointerLockError);
  }
  get isLocked() {
    return this.locked;
  }
  get focused() {
    return this.focusedId;
  }
  getView() {
    return {
      yaw: this.yaw,
      pitch: this.pitch,
      position: [this.px, this.py, this.pz],
      aspect: this.camera.aspect,
      fov: this.camera.fov
    };
  }
  getCrosshairPercent() {
    return { x: this.aimPctX, y: this.aimPctY };
  }
  applyCameraTransform() {
    this.camera.position.set(this.px, this.py, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    this.camera.updateMatrixWorld();
  }
  applyAimCss(pctX, pctY) {
    this.aimPctX = pctX;
    this.aimPctY = pctY;
    this.root.style.setProperty("--fl-aim-x", `${pctX}%`);
    this.root.style.setProperty("--fl-aim-y", `${pctY}%`);
  }
  /** 锁定模式：准心固定屏幕中心；自由模式：把鼠标位置换算为画布内百分比 + NDC。 */
  applyAimFromClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return false;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    this.aimX = nx * 2 - 1;
    this.aimY = 1 - ny * 2;
    this.applyAimCss(nx * 100, ny * 100);
    return true;
  }
  /** 弹层关闭后让准心回到真实鼠标位置；鼠标在画布外时回到中心。 */
  refreshFreeAim() {
    if (this.disposed || this.locked) return;
    if (this.lastClientX !== null && this.lastClientY !== null && this.applyAimFromClient(this.lastClientX, this.lastClientY)) return;
    this.aimX = 0;
    this.aimY = 0;
    this.applyAimCss(50, 50);
  }
  /** 当前绑定失效时把准心居中（例如仅窗口 resize 后想回到初始瞄准点）。 */
  centerAim() {
    this.aimX = 0;
    this.aimY = 0;
    this.applyAimCss(50, 50);
  }
  syncTouchMoveKeys() {
    this.touchMoveKeys.clear();
    for (const code of this.activeMovePointers.values()) this.touchMoveKeys.add(code);
    for (const button of this.moveButtons) {
      const code = button.dataset.flMove ?? "";
      button.classList.toggle("is-active", code !== "" && this.touchMoveKeys.has(code));
    }
  }
  cancelTouchGesture() {
    const pointerId = this.touchPointerId;
    if (pointerId !== null && this.canvas.hasPointerCapture(pointerId)) {
      try {
        this.canvas.releasePointerCapture(pointerId);
      } catch {
      }
    }
    this.touchPointerId = null;
    this.touchDragging = false;
  }
  cancelInput() {
    this.keys.clear();
    this.activeMovePointers.clear();
    this.syncTouchMoveKeys();
    this.dragging = false;
    this.cancelTouchGesture();
  }
  requestLock() {
    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.then === "function") {
        result.catch(() => {
        });
      }
    } catch {
    }
  }
  move(dt) {
    const forward = (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.touchMoveKeys.has("ArrowUp") ? 1 : 0) - (this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.touchMoveKeys.has("ArrowDown") ? 1 : 0);
    const side = (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.touchMoveKeys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.touchMoveKeys.has("ArrowLeft") ? 1 : 0);
    const moving = forward !== 0 || side !== 0;
    if (moving) {
      const len = Math.hypot(forward, side);
      const f = forward / len;
      const s = side / len;
      const step = WALK_SPEED * dt;
      const dx = (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * step;
      const dz = (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * step;
      const next = resolveMove({ x: this.px, z: this.pz }, dx, dz, this.bounds, this.obstacles);
      this.px = next.x;
      this.pz = next.z;
      this.walkPhase += dt * 8.2;
    }
    const targetY = moving ? this.spawnY + Math.sin(this.walkPhase) * 0.012 : this.spawnY;
    this.py += (targetY - this.py) * Math.min(1, dt * 9);
  }
  updateFocus() {
    this.aim.set(this.aimX, this.aimY);
    this.raycaster.setFromCamera(this.aim, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    const hit = hits.length > 0 ? hits[0].object.userData.interactionId : void 0;
    const next = hits.length > 0 && hit ? hit : null;
    if (next !== this.focusedId) {
      this.focusedId = next;
      this.onFocus(next);
    }
  }
  update(dt) {
    if (this.disposed) return;
    const blocked = this.isBlocked();
    if (blocked) {
      if (this.focusedId !== null) this.focusedId = null;
    } else {
      this.move(dt);
    }
    this.applyCameraTransform();
    if (!blocked) this.updateFocus();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onTouchPointerMove);
    this.canvas.removeEventListener("pointerup", this.onTouchPointerEnd);
    this.canvas.removeEventListener("pointercancel", this.onTouchPointerEnd);
    for (const button of this.moveButtons) {
      button.removeEventListener("pointerdown", this.onMoveButtonDown);
      button.removeEventListener("pointerup", this.onMoveButtonEnd);
      button.removeEventListener("pointercancel", this.onMoveButtonEnd);
      button.removeEventListener("lostpointercapture", this.onMoveButtonEnd);
    }
    this.cancelInput();
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("pointerlockchange", this.onPointerLockChangeEvent);
    document.removeEventListener("pointerlockerror", this.onPointerLockError);
    this.keys.clear();
    if (document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock();
      } catch {
      }
    }
  }
};

// src/engine/interaction/prompt.ts
function interactionVerb(kind, seen) {
  if (kind === "look") return seen ? "\u518D\u770B" : "\u770B";
  return seen ? "\u518D\u67E5" : "\u67E5";
}
function buildPromptText(def, seen, coarse) {
  const key = coarse ? "\u70B9" : "F";
  return `${key} \xB7 ${interactionVerb(def.kind, seen)} \xB7 ${def.label}`;
}
function statusFromSeen(kind, seen) {
  if (!seen) return "unseen";
  return kind === "look" ? "looked" : "surveyed";
}

// src/engine/core/InvestigationEngine.ts
var engineUid = 0;
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== void 0) node.textContent = text;
  return node;
}
var InvestigationEngine = class {
  constructor(options) {
    this.roomMap = /* @__PURE__ */ new Map();
    this.disposed = false;
    this.active = null;
    this.controller = null;
    this.lastModalId = null;
    /** 本次回退是否由上下文丢失触发（用于自动回 3D 与瞬时提示文案）。 */
    this.contextAutoFallback = false;
    // ─────────────────────────── DOM 事件 ───────────────────────────
    this.onPromptClick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (this.mode !== "3d" || this.store.modalId) return;
      const id = this.store.focusedId;
      if (id) this.openEntry(id);
    };
    this.onFallbackClick = (event) => {
      const target = event.target;
      const button = target?.closest("[data-fl-entry]");
      if (button && this.fallbackEl.contains(button)) {
        event.preventDefault();
        const id = button.dataset.flEntry;
        if (id) this.openEntry(id);
      }
    };
    this.onModalClick = (event) => {
      const target = event.target;
      if (target?.closest("[data-fl-close]")) {
        event.preventDefault();
        this.closeModal();
      }
    };
    this.onDocumentKey = (event) => {
      if (event.key === "Tab" && this.store.modalId) {
        const focusable = Array.from(this.modalCardEl.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter((node) => node.getClientRects().length > 0 && node.getAttribute("aria-hidden") !== "true");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) {
          event.preventDefault();
          this.modalCardEl.focus({ preventScroll: true });
          return;
        }
        const active = document.activeElement;
        const outside = !active || !this.modalCardEl.contains(active);
        if (outside || event.shiftKey && active === first || !event.shiftKey && active === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus({ preventScroll: true });
        }
        return;
      }
      if (event.key !== "Escape") return;
      if (this.store.modalId) {
        event.preventDefault();
        this.closeModal();
        return;
      }
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
        }
      }
    };
    // ─────────────────────────── 渲染核心回调与房间生命周期 ───────────────────────────
    this.onRendererFrame = (frame) => {
      this.controller?.update(frame.delta);
      const active = this.active;
      if (!active) return;
      active.world.update(frame.elapsed, frame.delta);
      active.field.update(frame.elapsed);
    };
    this.onRendererQualityChange = (change) => {
      if (this.disposed) return;
      if (this.mode === "3d" && this.active && change.shadowMapSizeChanged) {
        this.buildCurrentRoom();
        return;
      }
      this.syncVignette();
      this.notify();
    };
    this.onRendererVisualChange = () => {
      if (this.disposed) return;
      this.syncVignette();
      this.notify();
    };
    this.onRendererContextLost = () => {
      if (this.disposed) return;
      if (this.mode === "3d") {
        this.contextAutoFallback = true;
        this.controller?.cancelInput();
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
          }
        }
        this.disposeActiveRoom();
        this.mode = "fallback";
        if (this.store.mode !== "fallback") this.store.setMode("fallback");
        else {
          this.syncVignette();
          this.syncUi();
          this.notify();
        }
      }
      this.callbacks.onContextLost?.();
    };
    this.onRendererContextRestored = () => {
      if (this.disposed) return;
      const autoReturn = this.contextAutoFallback && this.mode === "fallback" && this.glAvailable;
      this.contextAutoFallback = false;
      if (autoReturn) this.setMode("3d");
      this.callbacks.onContextRestored?.();
    };
    // ─────────────────────────── 状态 → UI ───────────────────────────
    this.onStoreChange = () => {
      if (this.disposed) return;
      if (this.mode !== this.store.mode) this.mode = this.store.mode;
      if (this.mode === "3d") {
        if (!this.active || this.active.room.id !== this.store.currentRoomId) {
          this.buildCurrentRoom();
          return;
        }
        this.syncFieldState();
        this.syncUi();
        this.notify();
        return;
      }
      if (this.active || this.controller) this.disposeActiveRoom();
      this.syncVignette();
      this.syncUi();
      this.notify();
    };
    this.rooms = options.rooms;
    this.callbacks = options.callbacks ?? {};
    this.testMode = options.testMode === true;
    this.fov = options.fov ?? 52;
    this.assetBase = options.assetBase ?? "./assets";
    this.validateRooms();
    for (const room of this.rooms) this.roomMap.set(room.id, room);
    this.glAvailable = supportsWebGL2();
    this.mode = options.forceFallback === true || !this.glAvailable ? "fallback" : "3d";
    const initialRoom = options.initialRoom && this.roomMap.has(options.initialRoom) ? options.initialRoom : this.rooms[0].id;
    this.store = new InvestigationStore(initialRoom, { storageKey: options.storageKey });
    this.store.setMode(this.mode);
    const container = options.container;
    container.replaceChildren();
    this.root = el("div", "fl-root");
    this.root.dataset.mode = this.mode;
    container.appendChild(this.root);
    const vignette = el("div", "fl-vignette");
    vignette.setAttribute("aria-hidden", "true");
    this.vignetteEl = vignette;
    this.root.appendChild(vignette);
    this.fallbackEl = el("div", "fl-fallback");
    this.fallbackEl.hidden = this.mode !== "fallback";
    this.root.appendChild(this.fallbackEl);
    this.crosshairEl = el("div", "fl-crosshair");
    this.crosshairEl.setAttribute("aria-hidden", "true");
    for (const corner of ["tl", "tr", "bl", "br"]) {
      this.crosshairEl.appendChild(el("i", `fl-crosshair__corner fl-crosshair__corner--${corner}`));
    }
    this.crosshairEl.appendChild(el("i", "fl-crosshair__dot"));
    this.root.appendChild(this.crosshairEl);
    this.promptEl = el("button", "fl-prompt");
    this.promptEl.type = "button";
    this.promptEl.hidden = true;
    this.promptEl.setAttribute("aria-live", "polite");
    this.promptEl.setAttribute("aria-atomic", "true");
    this.root.appendChild(this.promptEl);
    this.touchControlsEl = el("div", "fl-touch-controls");
    this.touchControlsEl.hidden = true;
    this.touchControlsEl.setAttribute("role", "group");
    this.touchControlsEl.setAttribute("aria-label", "\u79FB\u52A8\u63A7\u5236");
    for (const [code, label, arrow] of [
      ["ArrowUp", "\u524D\u8FDB", "\u2191"],
      ["ArrowLeft", "\u5411\u5DE6\u79FB\u52A8", "\u2190"],
      ["ArrowDown", "\u540E\u9000", "\u2193"],
      ["ArrowRight", "\u5411\u53F3\u79FB\u52A8", "\u2192"]
    ]) {
      const button = el("button", `fl-touch-controls__button fl-touch-controls__button--${code.slice(5).toLowerCase()}`, arrow);
      button.type = "button";
      button.dataset.flMove = code;
      button.setAttribute("aria-label", label);
      this.touchControlsEl.appendChild(button);
    }
    this.root.appendChild(this.touchControlsEl);
    this.modalEl = el("div", "fl-modal");
    this.modalEl.hidden = true;
    this.modalEl.appendChild(el("div", "fl-modal__scrim"));
    this.modalEl.firstElementChild.dataset.flClose = "";
    const uid = ++engineUid;
    this.modalCardEl = el("article", "fl-modal__card");
    this.modalCardEl.tabIndex = -1;
    this.modalCardEl.setAttribute("role", "dialog");
    this.modalCardEl.setAttribute("aria-modal", "true");
    this.modalCardEl.setAttribute("aria-labelledby", `fl-modal-title-${uid}`);
    this.modalCardEl.setAttribute("aria-describedby", `fl-modal-body-${uid}`);
    this.modalCloseEl = el("button", "fl-modal__close", "\xD7");
    this.modalCloseEl.type = "button";
    this.modalCloseEl.setAttribute("aria-label", "\u5173\u95ED\u5377\u5B97");
    this.modalCloseEl.dataset.flClose = "";
    this.modalKickerEl = el("p", "fl-modal__kicker");
    this.modalTitleEl = el("h2", "fl-modal__title");
    this.modalTitleEl.id = `fl-modal-title-${uid}`;
    this.modalBodyEl = el("div", "fl-modal__body");
    this.modalBodyEl.id = `fl-modal-body-${uid}`;
    this.modalMetaEl = el("ul", "fl-modal__meta");
    const footer = el("footer", "fl-modal__footer");
    const hint = el("span", "fl-modal__hint", "Esc \u5173\u95ED");
    const doneBtn = el("button", "fl-modal__done", "\u6536\u8D77\u5377\u5B97");
    doneBtn.type = "button";
    doneBtn.dataset.flClose = "";
    footer.append(hint, doneBtn);
    this.modalCardEl.append(this.modalCloseEl, this.modalKickerEl, this.modalTitleEl, this.modalBodyEl, this.modalMetaEl, footer);
    this.modalEl.appendChild(this.modalCardEl);
    this.root.appendChild(this.modalEl);
    this.coarseQuery = typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)") : null;
    this.renderer = new FieldlightRenderer({
      container: this.root,
      fov: this.fov,
      quality: options.quality,
      visual: options.visual,
      canvasFocusable: true,
      canvasLabel: "3D \u73B0\u573A\u753B\u9762\uFF1A\u70B9\u51FB\u9501\u5B9A\u9F20\u6807\uFF0C\u4F7F\u7528 WASD \u79FB\u52A8\u3001\u9F20\u6807\u73AF\u987E\uFF0C\u51C6\u661F\u5BF9\u51C6\u91D1\u8272\u6807\u8BB0\u6309 F \u67E5\u770B\uFF0CEsc \u91CA\u653E\u9F20\u6807\u3002",
      callbacks: {
        onQualityChange: this.onRendererQualityChange,
        onVisualChange: this.onRendererVisualChange,
        onContextLost: this.onRendererContextLost,
        onContextRestored: this.onRendererContextRestored
      }
    });
    this.renderer.addFrameTask(this.onRendererFrame);
    this.promptEl.addEventListener("click", this.onPromptClick);
    this.fallbackEl.addEventListener("click", this.onFallbackClick);
    this.modalEl.addEventListener("click", this.onModalClick);
    document.addEventListener("keydown", this.onDocumentKey);
    this.store.subscribe(this.onStoreChange);
    if (this.mode === "3d") {
      this.buildCurrentRoom();
    } else {
      this.syncUi();
      this.notify();
    }
  }
  // ─────────────────────────── 校验与初始设置 ───────────────────────────
  validateRooms() {
    if (!Array.isArray(this.rooms) || this.rooms.length === 0) {
      throw new Error("InvestigationEngine requires at least one room.");
    }
    const roomIds = /* @__PURE__ */ new Set();
    const entryIds = /* @__PURE__ */ new Set();
    for (const room of this.rooms) {
      if (roomIds.has(room.id)) throw new Error(`Duplicate room id: ${room.id}`);
      roomIds.add(room.id);
      const { minX, maxX, minZ, maxZ } = room.bounds;
      if (![minX, maxX, minZ, maxZ].every(Number.isFinite) || minX >= maxX || minZ >= maxZ) {
        throw new Error(`Room ${room.id} has invalid bounds.`);
      }
      if (!room.spawn.position.every(Number.isFinite)) throw new Error(`Room ${room.id} has invalid spawn.`);
      for (const def of room.interactables) {
        if (entryIds.has(def.id)) throw new Error(`Interaction ids must be globally unique: ${def.id}`);
        entryIds.add(def.id);
        if (![...def.center, ...def.size].every(Number.isFinite) || def.size.some((n) => n <= 0)) {
          throw new Error(`Interaction ${def.id} has invalid center/size.`);
        }
        if (def.marker && !def.marker.every(Number.isFinite)) throw new Error(`Interaction ${def.id} has invalid marker.`);
      }
    }
  }
  disposeActiveRoom() {
    this.controller?.dispose();
    this.controller = null;
    const active = this.active;
    this.active = null;
    this.renderer.stop();
    this.renderer.setView(null);
    if (active) active.world.dispose();
  }
  buildCurrentRoom() {
    if (this.disposed) return;
    if (this.mode !== "3d") return;
    if (!this.renderer.initialize()) {
      this.failToFallback();
      return;
    }
    this.disposeActiveRoom();
    const room = this.roomMap.get(this.store.currentRoomId);
    if (!room) {
      this.failToFallback();
      return;
    }
    const world = new FieldlightStage({
      root: this.root,
      shadowMapSize: this.renderer.qualityProfile.shadowMapSize
    });
    let field;
    try {
      room.build(world);
      field = new InteractableField(room.interactables);
      world.add(field.group);
    } catch {
      world.dispose();
      this.failToFallback();
      return;
    }
    this.active = { room, world, field };
    const canvas = this.renderer.domElement;
    if (!canvas) {
      this.failToFallback();
      return;
    }
    this.renderer.setView(world.scene);
    this.controller = new AimController({
      canvas,
      camera: this.renderer.camera,
      root: this.root,
      hitMeshes: field.hitMeshes,
      bounds: room.bounds,
      obstacles: room.obstacles,
      spawn: room.spawn,
      testMode: this.testMode,
      touchControls: this.touchControlsEl,
      isBlocked: () => this.store.modalId !== null,
      onFocus: (id) => {
        if (!this.disposed) this.store.setFocused(id);
      },
      onActivate: (id) => {
        this.openEntry(id);
      },
      onPointerLockChange: (locked) => {
        if (!this.disposed) this.store.setPointerLocked(locked);
      }
    });
    if (!this.renderer.start()) {
      this.failToFallback();
      return;
    }
    this.syncFieldState();
    this.syncVignette();
    this.syncUi();
    this.notify();
  }
  /** 渲染器不可用或房间 builder 抛错：停循环、清资源、切回 2D 卷宗，绝不白屏。 */
  failToFallback() {
    this.disposeActiveRoom();
    this.mode = "fallback";
    this.glAvailable = false;
    if (this.store.mode !== "fallback") this.store.setMode("fallback");
    else {
      this.syncVignette();
      this.syncUi();
      this.notify();
    }
  }
  syncFieldState() {
    const active = this.active;
    if (!active) return;
    for (const def of active.room.interactables) active.field.setDone(def.id, this.store.isSeen(def.id));
    const modalOpen = this.store.modalId !== null;
    active.field.setFocused(modalOpen ? null : this.store.focusedId, modalOpen);
  }
  currentRoom() {
    return this.roomMap.get(this.store.currentRoomId) ?? this.rooms[0];
  }
  currentModalEntry() {
    const id = this.store.modalId;
    if (!id) return null;
    return this.currentRoom().interactables.find((def) => def.id === id) ?? null;
  }
  coarse() {
    return this.coarseQuery?.matches === true;
  }
  /** CSS 暗角与着色器暗角互斥：后期+调色激活时隐藏 CSS，其余情况保留。 */
  syncVignette() {
    this.vignetteEl.hidden = this.renderer.usesShaderVignette;
  }
  syncUi() {
    const room = this.currentRoom();
    const modalId = this.store.modalId;
    const modalEntry = this.currentModalEntry();
    const focused = this.store.focusedId;
    const focusedEntry = focused ? room.interactables.find((def) => def.id === focused) ?? null : null;
    const fallbackMode = this.mode === "fallback";
    const canvas = this.renderer.domElement;
    this.root.dataset.mode = this.mode;
    this.root.dataset.currentRoom = room.id;
    this.root.dataset.focusedId = focused ?? "";
    this.root.dataset.modalId = modalId ?? "";
    this.root.classList.toggle("is-modal-open", modalId !== null);
    if (canvas) canvas.hidden = fallbackMode;
    this.fallbackEl.hidden = !fallbackMode;
    this.crosshairEl.hidden = fallbackMode || modalId !== null;
    this.touchControlsEl.hidden = fallbackMode || modalId !== null || !this.coarse();
    this.crosshairEl.classList.toggle("is-active", focusedEntry !== null && modalId === null);
    this.crosshairEl.classList.toggle("is-locked", this.store.pointerLocked);
    if (!fallbackMode && focusedEntry && modalId === null) {
      const promptText = buildPromptText(focusedEntry, this.store.isSeen(focusedEntry.id), this.coarse());
      if (this.promptEl.textContent !== promptText) this.promptEl.textContent = promptText;
      if (this.promptEl.hidden) this.promptEl.hidden = false;
      this.promptEl.classList.toggle("is-done", this.store.isSeen(focusedEntry.id));
    } else {
      if (!this.promptEl.hidden) this.promptEl.hidden = true;
      if (this.promptEl.textContent) this.promptEl.textContent = "";
    }
    if (!modalEntry) {
      this.modalEl.hidden = true;
      this.modalCardEl.dataset.entryId = "";
      this.lastModalId = null;
    } else {
      if (this.lastModalId !== modalEntry.id) {
        this.modalKickerEl.textContent = modalEntry.kicker ?? `${room.name} \xB7 ${modalEntry.kind === "look" ? "\u73B0\u573A\u89C2\u5BDF" : "\u8C03\u67E5\u8BB0\u5F55"}`;
        this.modalTitleEl.textContent = modalEntry.title;
        this.modalBodyEl.replaceChildren();
        for (const paragraph of modalEntry.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
          this.modalBodyEl.appendChild(el("p", "", paragraph));
        }
        this.modalMetaEl.replaceChildren();
        for (const item of modalEntry.meta ?? []) this.modalMetaEl.appendChild(el("li", "", item));
        this.modalMetaEl.hidden = (modalEntry.meta ?? []).length === 0;
        this.modalCardEl.dataset.entryId = modalEntry.id;
        this.lastModalId = modalEntry.id;
      }
      this.modalEl.hidden = false;
    }
    if (fallbackMode) this.renderFallback();
  }
  renderFallback() {
    const room = this.currentRoom();
    const panel = el("section", "fl-fallback__panel");
    panel.setAttribute("aria-label", `${room.name}\u7684 2D \u5377\u5B97`);
    const top = el("div", "fl-fallback__top");
    top.appendChild(el("p", "fl-fallback__eyebrow", "2D \u5377\u5B97 \xB7 \u53EF\u8BBF\u95EE\u6A21\u5F0F"));
    top.appendChild(el("h2", "fl-fallback__title", room.name));
    if (room.subtitle) top.appendChild(el("p", "fl-fallback__subtitle", room.subtitle));
    top.appendChild(el("p", "fl-fallback__overview", room.overview));
    panel.appendChild(top);
    const list = el("ul", "fl-fallback__list");
    list.setAttribute("aria-label", `${room.name}\u53EF\u8C03\u67E5\u6761\u76EE\uFF0C\u5171 ${room.interactables.length} \u6761`);
    if (room.interactables.length === 0) {
      list.appendChild(el("li", "fl-fallback__empty", "\u6B64\u623F\u95F4\u6682\u65E0\u53EF\u8C03\u67E5\u6761\u76EE\u3002"));
    }
    room.interactables.forEach((def, index) => {
      const seen = this.store.isSeen(def.id);
      const item = el("li", "fl-fallback__item");
      const button = el("button", "fl-fallback__entry");
      button.type = "button";
      button.dataset.flEntry = def.id;
      button.classList.toggle("is-done", seen);
      const num = el("span", "fl-fallback__num", String(index + 1).padStart(2, "0"));
      const kind = el("span", `fl-fallback__kind fl-fallback__kind--${def.kind}`, def.kind === "look" ? "\u770B" : "\u67E5");
      const text = el("span", "fl-fallback__text");
      text.appendChild(el("strong", "", def.label));
      text.appendChild(el("small", "", def.title));
      const status = el("span", `fl-fallback__status${seen ? " is-done" : ""}`, seen ? def.kind === "look" ? "\u5DF2\u770B" : "\u5DF2\u67E5" : "\u672A\u9605");
      const arrow = el("span", "fl-fallback__arrow", "\u2192");
      arrow.setAttribute("aria-hidden", "true");
      button.append(num, kind, text, status, arrow);
      item.appendChild(button);
      list.appendChild(item);
    });
    panel.appendChild(list);
    const note = this.contextAutoFallback ? "\u56FE\u5F62\u4E0A\u4E0B\u6587\u4E2D\u65AD\uFF0C\u5DF2\u5207\u6362 2D \u5377\u5B97\uFF1B\u6062\u590D\u540E\u81EA\u52A8\u56DE\u5230 3D \u73B0\u573A\uFF0C\u4E5F\u53EF\u70B9\u51FB\u4E0A\u65B9\u6309\u94AE\u7ACB\u5373\u8FD4\u56DE\u3002" : this.glAvailable ? "\u5F53\u524D\u4E3A 2D \u56DE\u9000\u89C6\u56FE\uFF1B\u53EF\u968F\u65F6\u5207\u56DE 3D \u73B0\u573A\u3002" : "\u5F53\u524D\u8BBE\u5907\u6216\u6D4F\u89C8\u5668\u672A\u63D0\u4F9B WebGL2\uFF0C\u5DF2\u81EA\u52A8\u8FDB\u5165 2D \u5377\u5B97\u6A21\u5F0F\uFF1B\u5168\u90E8\u6761\u76EE\u4ECD\u53EF\u9605\u8BFB\u3002";
    panel.appendChild(el("p", "fl-fallback__note", note));
    panel.appendChild(el("p", "fl-fallback__keys", "\u64CD\u4F5C\uFF1A\u70B9\u51FB\u6761\u76EE\u9605\u8BFB\uFF1BEsc \u5173\u95ED\u5F39\u5C42\u3002\u5207\u56DE 3D \u540E\uFF1A\u70B9\u51FB\u753B\u9762\u9501\u5B9A\u9F20\u6807\uFF0CWASD \u79FB\u52A8\uFF0C\u9F20\u6807\u73AF\u987E\uFF0C\u51C6\u661F\u5BF9\u51C6\u91D1\u8272\u6807\u8BB0\u6309 F\u3002"));
    this.fallbackEl.replaceChildren(panel);
  }
  // ─────────────────────────── 公开操作 ───────────────────────────
  switchRoom(roomId) {
    if (this.disposed || !this.roomMap.has(roomId) || roomId === this.store.currentRoomId) return;
    if (this.store.modalId) this.closeModal();
    this.store.setRoom(roomId);
  }
  setMode(mode) {
    if (this.disposed || mode === this.mode) return;
    if (mode === "3d" && !this.glAvailable) return;
    this.contextAutoFallback = false;
    if (this.store.modalId) this.closeModal();
    if (mode === "fallback" && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
      }
    }
    this.mode = mode;
    if (mode === "fallback") this.controller?.cancelInput();
    this.store.setMode(mode);
  }
  /** 运行时切换画质档：委托给 FieldlightRenderer；阴影边长变化时由回调重建当前场景。 */
  setQuality(tier) {
    if (this.disposed) return;
    this.renderer.setQuality(tier);
  }
  /** 运行时切换视觉预设：委托给 FieldlightRenderer，onVisualChange 回调同步暗角归属与订阅者。 */
  setVisual(preset) {
    if (this.disposed) return;
    this.renderer.setVisual(preset);
  }
  /** 打开条目：先退出指针锁定、停掉移动键，再写入状态并聚焦关闭按钮。 */
  openEntry(id) {
    if (this.disposed) return;
    const room = this.currentRoom();
    const def = room.interactables.find((item) => item.id === id);
    if (!def) return;
    if (this.store.modalId && this.store.modalId !== id) this.closeModal();
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
      }
    }
    this.controller?.cancelInput();
    this.store.openEntry(id);
    this.modalCloseEl.focus({ preventScroll: true });
    this.callbacks.onOpenEntry?.(def, room);
  }
  closeModal() {
    if (this.disposed) return;
    const entry = this.currentModalEntry();
    if (!entry) return;
    const room = this.currentRoom();
    this.store.closeModal();
    if (this.mode === "3d") {
      this.controller?.refreshFreeAim();
      this.renderer.domElement?.focus({ preventScroll: true });
    } else {
      const buttons = this.fallbackEl.querySelectorAll("[data-fl-entry]");
      for (const button of buttons) {
        if (button.dataset.flEntry === entry.id) {
          button.focus({ preventScroll: true });
          break;
        }
      }
    }
    this.callbacks.onCloseEntry?.(entry, room);
  }
  /** 清空当前会话的已阅进度，并安全关闭弹层、释放输入。 */
  resetProgress() {
    if (this.disposed) return;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
      }
    }
    this.controller?.cancelInput();
    this.store.resetProgress();
    if (this.mode === "3d") this.renderer.domElement?.focus({ preventScroll: true });
    else this.fallbackEl.querySelector("[data-fl-entry]")?.focus({ preventScroll: true });
  }
  getSnapshot() {
    const entries = {};
    const rooms = this.rooms.map((room2) => {
      let done = 0;
      for (const def of room2.interactables) {
        const seen = this.store.isSeen(def.id);
        entries[def.id] = statusFromSeen(def.kind, seen);
        if (seen) done += 1;
      }
      return { id: room2.id, name: room2.name, subtitle: room2.subtitle, current: room2.id === this.store.currentRoomId, done, total: room2.interactables.length };
    });
    const seenCount = Object.values(entries).filter((status) => status !== "unseen").length;
    const room = this.currentRoom();
    return {
      mode: this.mode,
      roomId: room.id,
      roomName: room.name,
      rooms,
      entries,
      seenCount,
      totalCount: Object.keys(entries).length,
      focusedId: this.store.focusedId,
      modalId: this.store.modalId,
      pointerLocked: this.store.pointerLocked && this.mode === "3d",
      webgl2: this.glAvailable
    };
  }
  notify() {
    this.callbacks.onSnapshot?.(this.getSnapshot());
  }
  // ─────────────────────────── 调试接口 ───────────────────────────
  getDebugApi() {
    const engine = this;
    return {
      version: ENGINE_VERSION,
      rooms: () => engine.rooms.map((room) => ({
        id: room.id,
        name: room.name,
        done: room.interactables.filter((def) => engine.store.isSeen(def.id)).length,
        total: room.interactables.length
      })),
      room: () => engine.store.currentRoomId,
      focused: () => engine.store.focusedId,
      entries: () => engine.currentRoom().interactables.map((def) => ({
        id: def.id,
        kind: def.kind,
        label: def.label,
        seen: engine.store.isSeen(def.id),
        marker: markerPosition(def),
        center: def.center
      })),
      screen: (id) => {
        const canvas = engine.renderer.domElement;
        if (engine.mode !== "3d" || !engine.active || !canvas) return null;
        const def = engine.currentRoom().interactables.find((item) => item.id === id);
        if (!def) return null;
        const camera = engine.renderer.camera;
        camera.updateMatrixWorld();
        const projected = new THREE3.Vector3(...markerPosition(def)).project(camera);
        const rect = canvas.getBoundingClientRect();
        return {
          x: rect.left + (projected.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height,
          ndcZ: projected.z,
          onScreen: projected.z > -1 && projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1
        };
      },
      crosshair: () => engine.controller?.getCrosshairPercent() ?? { x: 50, y: 50 },
      camera: () => engine.controller?.getView() ?? null,
      state: () => engine.getSnapshot(),
      renderInfo: () => engine.renderer.getStats(),
      setQuality: (tier) => {
        engine.setQuality(tier);
      },
      setVisual: (preset) => {
        engine.setVisual(preset);
      },
      loseContext: () => engine.renderer.loseContext(),
      restoreContext: () => engine.renderer.restoreContext(),
      portraitSource: () => engine.root.dataset.portraitSource ?? "none",
      open: (id) => {
        engine.openEntry(id);
      },
      close: () => {
        engine.closeModal();
      }
    };
  }
  // ─────────────────────────── 销毁 ───────────────────────────
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeActiveRoom();
    this.renderer.dispose();
    this.store.dispose();
    document.removeEventListener("keydown", this.onDocumentKey);
    this.promptEl.removeEventListener("click", this.onPromptClick);
    this.fallbackEl.removeEventListener("click", this.onFallbackClick);
    this.modalEl.removeEventListener("click", this.onModalClick);
    this.root.remove();
  }
};
export {
  AimController,
  ContextGuard,
  DEFAULT_QUALITY,
  DEFAULT_VISUAL,
  ENGINE_VERSION,
  FIELDLIGHT_STYLE,
  FieldlightRenderer,
  FieldlightStage,
  InteractableField,
  InvestigationEngine,
  InvestigationStore,
  LightingRig,
  MaterialLibrary,
  PostPipeline,
  QUALITY_PROFILES,
  StageKit,
  TextureLibrary,
  UE4_STYLE,
  VISUAL_STYLES,
  WALK_RADIUS,
  buildPromptText,
  collidesWithObstacles,
  createPlaceholderTexture,
  createPortrait,
  effectivePixelRatio,
  exposureScaleFor,
  gradeNeeded,
  interactionVerb,
  markerPosition,
  mulberry32,
  resolveMove,
  resolveQuality,
  resolveVisual,
  scaledExposure,
  statusFromSeen,
  supportsWebGL2,
  vignetteUsesShader
};
//# sourceMappingURL=fieldlight-3d-investigation.js.map
