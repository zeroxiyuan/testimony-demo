/**
 * 3D 现场 · 第一人称房间
 * 五个地点各有一间可环顾的三维现场：客厅 / 书房 / 厨房 / 花园 / 车库。
 * 房间结构与大部分陈设由程序化几何 + 帆布材质搭建；桌面、椅子、灯、书、木桶、轮胎等
 * 主道具在可读取资源时换用 Poly Haven 的 CC0 写实模型（http / Electron / Android WebView），
 * 普通浏览器 file:// 打不开 glTF 时自动保留同位置、同尺寸的程序化家具，不报错。
 * 给现场调查与人物问话共用。
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  FieldlightRenderer, QUALITY_PROFILES, resolveQuality, resolveVisual, supportsWebGL2, ENGINE_VERSION,
  type QualityTier, type VisualPresetId, type RenderFrameInfo,
} from 'fieldlight-3d';

export type EnvId = 'living' | 'study' | 'kitchen' | 'garden' | 'garage';
export const ENV_BY_LOC: EnvId[] = ['living', 'study', 'kitchen', 'garden', 'garage'];

export interface FigureInfo { id?: string; name: string; role: string; she: boolean; color: string; age?: number; }
export interface RoomState { looked: boolean; surveyed: boolean; }
export interface RoomOptions {
  env: EnvId;
  mode: 'survey' | 'talk';
  figure?: FigureInfo;
  state?: RoomState;
  onLook?: () => void;
  onSurvey?: () => void;
}
export interface RoomView {
  dispose(): void;
  setState(s: RoomState): void;
  reset(): void;
}

const rnd = (seed: number) => { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };

function tex(kind: 'wood' | 'plank' | 'plaster' | 'brick' | 'cobble' | 'paper' | 'cloth' | 'roof' | 'tile', rep: [number, number] = [1, 1], seed = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d')!; const R = rnd(seed);
  x.fillStyle = kind === 'plank' || kind === 'wood' ? '#3a2a1c' : kind === 'plaster' ? '#6d6152' : kind === 'brick' ? '#4f3a2e' : kind === 'cobble' ? '#3b3934' : kind === 'paper' ? '#c7b48d' : kind === 'cloth' ? '#3a2d24' : kind === 'tile' ? '#898672' : '#2b2420';
  x.fillRect(0, 0, 256, 256);
  if (kind === 'plank' || kind === 'wood') {
    for (let y = 0; y < 256; y += 32) {
      x.fillStyle = `rgba(${R() > .5 ? 255 : 0},${R() > .5 ? 240 : 0},${R() > .5 ? 210 : 0},${.03 + R() * .05})`;
      x.fillRect(0, y, 256, 32);
      x.strokeStyle = 'rgba(8,5,3,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke();
      for (let k = 0; k < 22; k++) {
        x.strokeStyle = `rgba(${R() > .5 ? 20 : 120},${R() > .5 ? 12 : 90},${R() > .5 ? 8 : 60},${.05 + R() * .1})`;
        x.lineWidth = .6 + R(); x.beginPath(); const yy = y + R() * 32; x.moveTo(R() * 80, yy); x.bezierCurveTo(80 + R() * 60, yy + (R() - .5) * 5, 160 + R() * 60, yy + (R() - .5) * 5, 256, yy + (R() - .5) * 4); x.stroke();
      }
      x.fillStyle = 'rgba(10,7,4,.6)'; x.fillRect((R() * 256) | 0, y + 4, 2, 24);
    }
  } else if (kind === 'plaster') {
    for (let k = 0; k < 1800; k++) { x.fillStyle = `rgba(${R() > .5 ? 255 : 0},${R() > .5 ? 245 : 0},${R() > .5 ? 220 : 0},${R() * .045})`; x.beginPath(); x.arc(R() * 256, R() * 256, R() * 14 + 1, 0, 7); x.fill(); }
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(10,8,6,.18)'); g.addColorStop(.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  } else if (kind === 'brick') {
    for (let y = 0; y < 256; y += 28) {
      const off = (y / 28) % 2 ? 28 : 0;
      for (let xx = -off; xx < 256; xx += 56) {
        x.fillStyle = `rgb(${54 + R() * 24},${39 + R() * 18},${30 + R() * 14})`; x.fillRect(xx + 2, y + 2, 52, 24);
        x.fillStyle = 'rgba(8,5,3,.22)'; x.fillRect(xx + 2, y + 20, 52, 6);
      }
      x.fillStyle = 'rgba(15,11,8,.6)'; x.fillRect(0, y, 256, 2);
    }
  } else if (kind === 'cobble') {
    for (let y = 0; y < 256; y += 30) for (let xx = 0; xx < 256; xx += 44) {
      x.fillStyle = `rgb(${48 + R() * 20},${46 + R() * 18},${40 + R() * 16})`;
      x.beginPath(); x.ellipse(xx + ((y / 30) % 2 ? 22 : 0) + R() * 6, y + R() * 8, 20 + R() * 3, 12 + R() * 3, R() * .3, 0, 7); x.fill();
      x.strokeStyle = 'rgba(8,7,6,.6)'; x.lineWidth = 2; x.stroke();
    }
  } else if (kind === 'tile') {
    // 老厨房的釉面砖：米黄砖 + 深色勾缝 + 长年油烟与边角污渍
    for (let y = 0; y < 256; y += 32) for (let xx = 0; xx < 256; xx += 32) {
      const rx = 32 + R() * 5, gg = 32 + R() * 4;
      x.fillStyle = `rgb(${148 + rx},${142 + gg},${118 + R() * 8})`; x.fillRect(xx + 2, y + 2, 28, 28);
      x.fillStyle = `rgba(255,248,224,${.1 + R() * .12})`; x.fillRect(xx + 3, y + 3, 26, 5);
      x.fillStyle = 'rgba(52,42,30,.16)'; x.fillRect(xx + 3, y + 24, 26, 5);
      if (R() > .78) { x.strokeStyle = 'rgba(50,38,26,.32)'; x.lineWidth = 1; x.beginPath(); x.moveTo(xx + 6 + R() * 8, y + 6 + R() * 10); x.lineTo(xx + 14 + R() * 8, y + 16 + R() * 8); x.stroke(); }
    }
    x.fillStyle = 'rgba(18,14,11,.5)'; for (let k = 0; k < 8; k++) { x.fillRect(k * 32, 0, 2, 256); x.fillRect(0, k * 32, 256, 2); }
    const sg = x.createLinearGradient(0, 0, 0, 256); sg.addColorStop(0, 'rgba(24,17,11,.42)'); sg.addColorStop(.55, 'rgba(28,20,12,.1)'); sg.addColorStop(1, 'rgba(28,20,12,0)'); x.fillStyle = sg; x.fillRect(0, 0, 256, 256);
  } else if (kind === 'paper' || kind === 'cloth' || kind === 'roof') {
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${R() > .5 ? 30 : 250},${R() > .5 ? 22 : 230},${R() > .5 ? 12 : 190},${R() * .045})`; x.fillRect(R() * 256, R() * 256, R() * 18 + 2, 1); }
    if (kind === 'roof') { for (let y = 0; y < 256; y += 20) { x.fillStyle = 'rgba(8,6,5,.5)'; x.fillRect(0, y, 256, 2); x.fillStyle = 'rgba(255,220,160,.035)'; x.fillRect(0, y + 2, 256, 3); } }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
}

function glowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,210,140,.95)'); g.addColorStop(.25, 'rgba(255,170,90,.45)'); g.addColorStop(1, 'rgba(255,150,70,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function nightTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d')!; const R = rnd(77);
  const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#0a1220'); g.addColorStop(.65, '#1d2a36'); g.addColorStop(1, '#2a2118'); x.fillStyle = g; x.fillRect(0, 0, 256, 160);
  for (let k = 0; k < 70; k++) { x.fillStyle = `rgba(230,225,200,${.15 + R() * .4})`; x.fillRect(R() * 256, R() * 90, 1.2, 1.2); }
  x.fillStyle = 'rgba(224,212,176,.8)'; x.beginPath(); x.arc(200, 34, 12, 0, 7); x.fill();
  x.fillStyle = 'rgba(8,10,12,.85)'; for (let k = 0; k < 9; k++) x.fillRect(k * 32, 110 + R() * 22, 26, 60);
  x.fillStyle = 'rgba(240,180,90,.5)'; for (let k = 0; k < 8; k++) x.fillRect(8 + k * 32, 126 + R() * 18, 4, 5);
  return new THREE.CanvasTexture(c);
}

/** 家具脚下的柔和接触阴影（径向渐变）；不依赖阴影贴图，对模型/程序化家具都能用。 */
function blobTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.72)'); g.addColorStop(.45, 'rgba(0,0,0,.42)'); g.addColorStop(.78, 'rgba(0,0,0,.13)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function createRoomView(container: HTMLElement, opts: RoomOptions): RoomView {
  const env = opts.env;
  const isTalk = opts.mode === 'talk';
  const roomEl = container.closest<HTMLElement>('.fx-room');
  const coarsePointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // Fieldlight 渲染引擎参数：?quality=low|medium|high（别名 q）与 ?visual=fieldlight|ue4（别名 v）。
  // 桌面默认 high（Bloom 后期），触屏默认 medium；普通浏览器/无 WebGL2 仍走原有 2D fallback。
  const renderQuery = new URLSearchParams(location.search);
  const qualityTier = resolveQuality(renderQuery.get('quality') ?? renderQuery.get('q') ?? (coarsePointer ? 'medium' : 'high'));
  const visualPreset = resolveVisual(renderQuery.get('visual') ?? renderQuery.get('v'));
  const initialShadowSize = QUALITY_PROFILES[qualityTier].shadowMapSize;
  container.innerHTML = '';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(env === 'garden' ? 0x080c14 : 0x0b0907);
  scene.fog = new THREE.FogExp2(env === 'garden' ? 0x0a0f18 : 0x0b0907, env === 'garden' ? 0.024 : 0.02);
  // FieldlightRenderer 每帧从 scene.userData.exposure 取场景基准曝光（后期激活时再乘视觉预设倍率）。
  scene.userData.exposure = env === 'garden' ? 1.32 : env === 'garage' ? 1.3 : 1.25;
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 100);

  // lights
  scene.add(new THREE.HemisphereLight(0x958a76, 0x1b140e, env === 'garden' ? 1.0 : .76));
  const amb = new THREE.AmbientLight(0x574a39, env === 'garden' ? .55 : .58); scene.add(amb);

  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  function M(color: number, rough = .86, metal = 0, map?: THREE.Texture, emissive = 0x000000, ei = 0): THREE.MeshStandardMaterial {
    const key = `${color}-${rough}-${metal}-${map ? map.uuid : ''}-${emissive}-${ei}`;
    let m = matCache.get(key);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map: map || null, emissive, emissiveIntensity: ei }); matCache.set(key, m); }
    return m;
  }
  const woodMat = M(0x6b4a2e, .82, 0, tex('wood', [2, 1], 3));
  const darkWood = M(0x35261a, .88, 0, tex('wood', [2, 1], 8));
  const paperMat = M(0xcbb890, .95, 0, tex('paper', [1, 1], 5));
  const ironMat = M(0x1c1a17, .55, .55);
  const brassMat = M(0x927447, .4, .7);

  function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, ry = 0, cast = true, rec = true): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = cast; m.receiveShadow = rec; scene.add(m); return m;
  }
  function cyl(rt: number, rb: number, h: number, material: THREE.Material, x: number, y: number, z: number, seg = 16, ry = 0): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  }
  function glow(x: number, y: number, z: number, size: number, color = 0xffb066, opacity = .55) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); return s;
  }
  const warmLights: THREE.PointLight[] = [];
  const shadowLights: THREE.Light[] = [];
  const dustClouds: { p: THREE.Points; seed: number }[] = [];
  const steams: { s: THREE.Sprite; baseY: number; baseO: number; seed: number }[] = [];
  const clockHands: { m: THREE.Object3D; base: number; speed: number }[] = [];
  function warm(x: number, y: number, z: number, intensity = 16, dist = 7, color = 0xffb066): THREE.PointLight {
    const l = new THREE.PointLight(color, intensity, dist, 2); l.position.set(x, y, z); scene.add(l); warmLights.push(l); return l;
  }
  /** 真正投影的聚光：只给每间房的主灯/桌灯用，落影到地面、桌面与墙上。 */
  function shadowSpot(x: number, y: number, z: number, color = 0xffb066, intensity = 34, angle = .95, ty = 0, tx = x, tz = z): THREE.SpotLight {
    const sp = new THREE.SpotLight(color, intensity, 14, angle, .68, 2);
    sp.position.set(x, y, z); sp.target.position.set(tx, ty, tz);
    sp.castShadow = true; sp.shadow.mapSize.set(initialShadowSize, initialShadowSize); sp.shadow.bias = -.0016; sp.shadow.normalBias = .018; sp.shadow.radius = 3;
    scene.add(sp); scene.add(sp.target); shadowLights.push(sp); return sp;
  }
  function dust(count: number, xr: [number, number], yr: [number, number], zr: [number, number], color = 0xffd69a, opacity = .25) {
    const R = rnd(count * 17 + 3); const pos: number[] = [];
    for (let k = 0; k < count; k++) pos.push(xr[0] + R() * (xr[1] - xr[0]), yr[0] + R() * (yr[1] - yr[0]), zr[0] + R() * (zr[1] - zr[0]));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: .025, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(p); dustClouds.push({ p, seed: count * .37 + opacity * 9 }); return p;
  }

  function shell(w: number, d: number, h: number, wallMat: THREE.Material, floorMat: THREE.Material, ceilMat: THREE.Material | null) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); bw.position.set(0, h / 2, -d / 2); bw.receiveShadow = true; scene.add(bw);
    for (const sx of [-1, 1]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat); sw.position.set(sx * w / 2, h / 2, 0); sw.rotation.y = -sx * Math.PI / 2; sw.receiveShadow = true; scene.add(sw); }
    if (ceilMat) { const ce = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat); ce.position.set(0, h, 0); ce.rotation.x = Math.PI / 2; ce.receiveShadow = true; scene.add(ce); }
    // skirting boards
    box(w, .16, .07, darkWood, 0, .08, -d / 2 + .04, 0, false);
    for (const sx of [-1, 1]) box(.07, .16, d, darkWood, sx * (w / 2 - .04), .08, 0, 0, false);
  }

  function windowAt(x: number, y: number, z: number, w: number, h: number, ry = 0, cool = 0x9fb8d0): void {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: nightTex(), color: 0xbfc4c0 }));
    g.add(pane);
    for (const dx of [-w / 2, w / 2]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.11, h + .2, .14), darkWood); m.position.set(dx, 0, .02); g.add(m); }
    for (const dy of [-h / 2, h / 2]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w + .22, .11, .14), darkWood); m.position.set(0, dy, .02); g.add(m); }
    for (const dx of [-w / 6, w / 6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.035, h, .08), darkWood); m.position.set(dx, 0, .04); g.add(m); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, .035, .08), darkWood); m.position.set(0, 0, .04); g.add(m);
    // 窗台板与窗楣：给窗一个能放盆栽、能落影的厚度
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + .34, .075, .24), darkWood); sill.position.set(0, -h / 2 - .1, .11); sill.castShadow = true; sill.receiveShadow = true; g.add(sill);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + .3, .085, .17), darkWood); lintel.position.set(0, h / 2 + .11, .07); lintel.castShadow = true; g.add(lintel);
    scene.add(g);
    const sp = new THREE.PointLight(cool, 4.5, 6, 2); sp.position.set(x, y, z + .35); scene.add(sp);
  }

  function lampHanging(x: number, y: number, z: number, color = 0xffb066, intensity = 18): void {
    cyl(.012, .012, 1.1, ironMat, x, y + .55, z, 6);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.3, .26, 18, 1, true), M(0x2d2318, .7, .2)); shade.position.set(x, y + .12, z); scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd69a })); bulb.position.set(x, y, z); scene.add(bulb);
    warm(x, y - .05, z, intensity * .38, 8, color); glow(x, y, z, 1.4, color, .6);
    shadowSpot(x, y, z, color, intensity * 2.05, 1.02);
  }
  function table(x: number, z: number, w: number, d: number, h = .78, mat = woodMat): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, .07, d), mat); top.position.y = h; top.castShadow = true; top.receiveShadow = true; g.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.08, h, .08), mat); leg.position.set(sx * (w / 2 - .1), h / 2, sz * (d / 2 - .1)); leg.castShadow = true; leg.receiveShadow = true; g.add(leg); }
    scene.add(g); return g;
  }
  function chair(x: number, z: number, ry = 0): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const s = new THREE.Mesh(new THREE.BoxGeometry(.48, .06, .46), darkWood); s.position.y = .46; s.castShadow = true; g.add(s);
    const b = new THREE.Mesh(new THREE.BoxGeometry(.46, .55, .05), darkWood); b.position.set(0, .78, -.2); b.castShadow = true; g.add(b);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.045, .46, .045), darkWood); l.position.set(sx * .2, .23, sz * .19); l.castShadow = true; g.add(l); }
    scene.add(g); return g;
  }
  function shelf(x: number, z: number, w: number, h: number, ry = 0): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const d = .26;
    for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(.06, h, d), darkWood); s.position.set(sx * (w / 2 - .03), h / 2, 0); s.castShadow = true; g.add(s); }
    const R = rnd(Math.round(x * 31 + z * 17 + 99));
    for (let iy = 0; iy < 5; iy++) {
      const yy = .12 + iy * (h - .2) / 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, .05, d), darkWood); b.position.set(0, yy, 0); b.castShadow = true; g.add(b);
      let cx = -w / 2 + .09;
      while (cx < w / 2 - .12) {
        const bw = .035 + R() * .05, bh = .17 + R() * .09;
        if (R() > .16) { const bk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d * .72), M([0x3a2c22, 0x543d2c, 0x2b3330, 0x5a4631, 0x3f3029, 0x4a2d24][Math.floor(R() * 6)], .9)); bk.position.set(cx + bw / 2, yy + .03 + bh / 2, .01); bk.rotation.z = R() * .04 - .02; g.add(bk); cx += bw + .012; }
        else cx += .07;
      }
    }
    scene.add(g); return g;
  }
  function papers(x: number, y: number, z: number, n = 3, ry = 0): void {
    const R = rnd(Math.round(x * 13 + z * 7 + n));
    for (let k = 0; k < n; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.32 + R() * .14, .23 + R() * .08), paperMat); p.rotation.x = -Math.PI / 2; p.rotation.z = ry + (R() - .5) * .5; p.position.set(x + (R() - .5) * .3, y + .005 + k * .004, z + (R() - .5) * .22); p.receiveShadow = true; scene.add(p); }
  }
  function teaSet(x: number, y: number, z: number, dark = false): void {
    const mm = dark ? darkWood : M(0xd6c7a3, .5, .05);
    for (const [dx, dz] of [[-.28, .08], [.16, -.1]] as [number, number][]) { cyl(.07, .05, .075, mm, x + dx, y + .038, z + dz, 16); cyl(.052, .052, .008, M(0x22170f, .6), x + dx, y + .077, z + dz, 16); }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), mm); pot.position.set(x + .02, y + .13, z - .16); pot.scale.y = .8; pot.castShadow = true; scene.add(pot);
    cyl(.022, .032, .13, mm, x + .02, y + .23, z - .16, 10); cyl(.012, .012, .17, mm, x + .17, y + .16, z - .16).rotation.z = -1.1;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(.012, .025, .14, 10), mm); spout.position.set(x - .14, y + .16, z - .16); spout.rotation.z = 1.05; scene.add(spout);
  }
  function scroll(x: number, y: number, z: number, w: number, h: number, text: string): void {
    box(w + .16, h + .18, .035, darkWood, x, y, z, 0, false);
    const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * h / w); const cx = c.getContext('2d')!;
    cx.fillStyle = '#cdbb92'; cx.fillRect(0, 0, c.width, c.height);
    const R = rnd(text.length * 31 + 5); for (let k = 0; k < 500; k++) { cx.fillStyle = `rgba(60,40,20,${R() * .05})`; cx.fillRect(R() * c.width, R() * c.height, 6, 1); }
    cx.fillStyle = '#2a1e14'; cx.font = 'bold 34px KaiTi, STKaiti, serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const chars = [...text]; const n = Math.min(chars.length, 7);
    for (let i = 0; i < n; i++) cx.fillText(chars[i]!, c.width / 2, (i + .5) * c.height / n * .9 + 8);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .95 })); m.position.set(x, y, z + .025); scene.add(m);
  }
  function cabinet(x: number, z: number, w = 1.5, h = 1.7, d = .55, ry = 0): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat); body.position.y = h / 2; body.castShadow = true; g.add(body);
    for (let i = 0; i < 3; i++) {
      const dr = new THREE.Mesh(new THREE.BoxGeometry(w - .14, h / 3 - .08, .04), darkWood); dr.position.set(0, .12 + (i + .5) * h / 3, d / 2 + .02); g.add(dr);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(.028, 10, 8), brassMat); kn.position.set(0, .12 + (i + .5) * h / 3, d / 2 + .07); g.add(kn);
    }
    scene.add(g); return g;
  }
  function pot(x: number, z: number, r = .18, h = .34, color = 0x3b2c22, by = 0): void {
    cyl(r * .72, r, h, M(color, .8), x, by + h / 2, z, 18); cyl(r * .8, r * .8, .035, M(0x281c14, .7), x, by + h + .015, z, 18);
  }
  function stool(x: number, z: number): void { cyl(.23, .25, .06, darkWood, x, .46, z, 18); for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; cyl(.025, .03, .46, darkWood, x + Math.cos(a) * .16, .23, z + Math.sin(a) * .16, 8); } }

  // ---------------------------------------------------------------- 场景精修助手（v2.6.0）
  // 家具脚下的接触阴影：一块带径向渐变的透明贴地平面，比只靠阴影贴图更有“落地感”。
  const blobTexture = blobTex();
  const blobMats = new Map<number, THREE.MeshBasicMaterial>();
  function contact(x: number, z: number, w: number, d: number, opacity = .34, ry = 0): THREE.Mesh {
    let mat = blobMats.get(opacity);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, opacity, depthWrite: false, color: 0x000000 });
      blobMats.set(opacity, mat);
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.position.set(x, .019, z); m.renderOrder = 1; m.receiveShadow = false;
    scene.add(m); return m;
  }

  /** 手织几何纹地毯：Canvas 现画边框、菱形、中心团花、织纹与流苏（客厅/书房/厨房各有配色）。 */
  function rug(x: number, z: number, w: number, d: number, style: 'red' | 'blue' | 'kitchen' = 'red'): void {
    const W = 640, H = Math.max(250, Math.round(W * d / w));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d')!;
    const pal = style === 'blue'
      ? { base: '#273b46', dark: '#16262f', edge: '#8a6a42', warm: '#a8763e', light: '#d0bb93', accent: '#8b3b2e' }
      : style === 'kitchen'
        ? { base: '#6a5334', dark: '#43331f', edge: '#967a4d', warm: '#b28e58', light: '#d8c298', accent: '#7e3d2c' }
        : { base: '#592c25', dark: '#371a17', edge: '#8a653a', warm: '#b07b45', light: '#d2b78a', accent: '#2f4a42' };
    const R = rnd(701 + Math.round(x * 13 + z * 7));
    ctx.fillStyle = pal.base; ctx.fillRect(0, 0, W, H);
    if (style === 'kitchen') {
      for (let yy = 0; yy < H; yy += 34) { ctx.fillStyle = (Math.floor(yy / 34) % 2) ? pal.dark : pal.warm; ctx.globalAlpha = .55; ctx.fillRect(0, yy, W, 14); ctx.globalAlpha = 1; }
      for (let yy = 18; yy < H; yy += 68) for (let xx = 24; xx < W; xx += 68) { ctx.fillStyle = pal.light; ctx.globalAlpha = .32; ctx.fillRect(xx, yy, 22, 22); ctx.globalAlpha = 1; }
    } else {
      for (const [inset, col, lw] of [[14, pal.dark, 18], [42, pal.edge, 10], [60, pal.light, 5], [76, pal.accent, 12]] as [number, string, number][]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
      }
      ctx.fillStyle = pal.light;
      for (let xx = 100; xx < W - 80; xx += 70) for (const yy of [59, H - 59]) { ctx.save(); ctx.translate(xx, yy); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore(); }
      for (let yy = 110; yy < H - 90; yy += 64) for (const xx of [59, W - 59]) { ctx.save(); ctx.translate(xx, yy); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore(); }
      ctx.strokeStyle = 'rgba(214,186,140,.16)'; ctx.lineWidth = 3;
      for (let yy = 100; yy < H - 90; yy += 62) { ctx.beginPath(); ctx.moveTo(88, yy); ctx.lineTo(W - 88, yy); ctx.stroke(); }
      for (let yy = 100; yy < H - 90; yy += 62) for (let xx = 100 + ((Math.round(yy / 62)) % 2) * 34; xx < W - 90; xx += 68) {
        ctx.fillStyle = 'rgba(33,22,18,.38)'; ctx.save(); ctx.translate(xx, yy + 31); ctx.rotate(Math.PI / 4); ctx.fillRect(-11, -11, 22, 22); ctx.restore();
        ctx.fillStyle = pal.warm; ctx.fillRect(xx - 4, yy + 27, 8, 8);
      }
      const mx = W / 2, my = H / 2, base = Math.min(W, H);
      for (const [rr, col] of [[base * .3, pal.dark], [base * .26, pal.edge], [base * .22, pal.accent], [base * .16, pal.light], [base * .08, pal.warm]] as [number, string][]) {
        ctx.fillStyle = col; ctx.beginPath();
        for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, rad = k % 2 ? rr * .62 : rr; const px = mx + Math.cos(a) * rad * 1.25, py = my + Math.sin(a) * rad * .82; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = pal.light; ctx.lineWidth = 3; ctx.globalAlpha = .55;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(mx, my); ctx.bezierCurveTo(mx + Math.cos(a - .3) * 70, my + Math.sin(a - .3) * 45, mx + Math.cos(a + .3) * 120, my + Math.sin(a + .3) * 72, mx + Math.cos(a) * 150, my + Math.sin(a) * 90); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (let k = 0; k < 3600; k++) { ctx.fillStyle = `rgba(${R() > .5 ? 255 : 20},${R() > .5 ? 236 : 14},${R() > .5 ? 200 : 10},${R() * .055})`; ctx.fillRect(R() * W, R() * H, 1 + R() * 4, 1); }
    ctx.fillStyle = pal.dark; ctx.fillRect(0, 0, 8, H); ctx.fillRect(W - 8, 0, 8, H);
    ctx.strokeStyle = pal.light; ctx.lineWidth = 2.5; ctx.globalAlpha = .7;
    for (let yy = 6; yy < H; yy += 7) { ctx.beginPath(); ctx.moveTo(2, yy); ctx.lineTo(18, yy + (R() - .5) * 3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W - 2, yy); ctx.lineTo(W - 18, yy + (R() - .5) * 3); ctx.stroke(); }
    ctx.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: .97, metalness: 0 }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, .014, z); mesh.receiveShadow = true; scene.add(mesh);
  }

  /** 老木墙裙 + 压条；garage 用无竖框的素面墙裙。 */
  function wainscot(w: number, d: number, zBack: number, h: number, mat: THREE.Material, rail: THREE.Material, stiles = true): void {
    const bz = zBack + .022;
    box(w - .02, h, .032, mat, 0, h / 2, bz, 0, false, true);
    box(w, .065, .075, rail, 0, h + .018, bz + .022, 0, false, true);
    if (stiles) {
      const n = Math.max(2, Math.round(w / .62));
      for (let i = 0; i <= n; i++) box(.048, h - .08, .045, rail, -w / 2 + .13 + (w - .26) * i / n, (h - .08) / 2, bz + .04, 0, false, true);
    }
    for (const sx of [-1, 1]) {
      const xw = sx * (w / 2 - .02);
      box(.032, h, d - .02, mat, xw, h / 2, .01, 0, false, true);
      box(.075, .065, d, rail, sx * (w / 2 - .035), h + .018, 0, 0, false, true);
      if (stiles) {
        const n = Math.max(2, Math.round(d / .62));
        for (let i = 0; i <= n; i++) box(.045, h - .08, .048, rail, sx * (w / 2 - .047), (h - .08) / 2, -d / 2 + .13 + (d - .26) * i / n, 0, false, true);
      }
    }
  }

  /** 顶角线：把墙面与天花收口，顺便压住墙与顶之间过硬的接缝。 */
  function cornice(w: number, d: number, h: number, mat: THREE.Material = darkWood): void {
    box(w, .095, .1, mat, 0, h - .048, -d / 2 + .05, 0, false, true);
    for (const sx of [-1, 1]) box(.1, .095, d, mat, sx * (w / 2 - .05), h - .048, 0, 0, false, true);
  }

  /** 灶台后的釉面砖挡板（带油烟渐变）。 */
  function backsplash(x: number, y: number, z: number, w: number, h: number, seed = 1): void {
    const mat = M(0xc3b8a2, .58, 0, tex('tile', [Math.max(2, Math.round(w / .86)), Math.max(1, Math.round(h / .86))], seed));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.receiveShadow = true; scene.add(m);
    box(w + .08, .055, .09, darkWood, x, y + h / 2 + .02, z + .02, 0, false, true);
  }

  /** 客厅里的旧布艺扶手椅（带坐垫、靠枕与搭在扶手上的毛毯）。 */
  function armchair(x: number, z: number, ry: number, baseColor = 0x563b30, cushionColor = 0x765341): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const fab = M(baseColor, .97, 0, tex('cloth', [2, 2], 121)); const fab2 = M(cushionColor, .96, 0, tex('cloth', [2, 2], 123));
    const add = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number, rx = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); m.rotation.x = rx; m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(.94, .34, .88, fab, 0, .29, 0);
    add(.62, .17, .62, fab2, 0, .55, .07);
    add(.86, .68, .17, fab, 0, .86, -.36, -.12);
    add(.58, .46, .14, fab2, 0, .83, -.25, -.13);
    for (const sx of [-1, 1]) {
      add(.15, .36, .82, fab, sx * .45, .55, .0);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(.092, .092, .8, 12), fab); roll.rotation.x = Math.PI / 2; roll.position.set(sx * .45, .73, .01); roll.castShadow = true; g.add(roll);
      for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.065, .13, .065), darkWood); leg.position.set(sx * .37, .065, sz * .32); leg.castShadow = true; g.add(leg); }
    }
    // 搭在左扶手上的格子毛毯
    const plaid = M(0x7c5438, .98, 0, tex('cloth', [2, 1], 125));
    add(.24, .035, .58, plaid, -.45, .83, .1);
    add(.24, .46, .035, plaid, -.45, .59, .39);
    add(.24, .035, .2, plaid, -.45, .825, .43);
    // 一只米色靠枕
    const pil = add(.34, .32, .13, M(0xbfa982, .97, 0, tex('cloth', [2, 1], 127)), .17, .83, -.2, -.18, .12);
    pil.scale.z = .8;
    scene.add(g); return g;
  }

  /** 墙上的奖状 / 全家福 / 日历 / 儿童画：老房子的生活痕迹。 */
  function frameArt(x: number, y: number, z: number, w: number, h: number, kind: 'award' | 'photo' | 'calendar' | 'child', seed = 1, ry = 0): void {
    const c = document.createElement('canvas'); c.width = 320; c.height = Math.max(160, Math.round(320 * h / w)); const cx = c.getContext('2d')!; const R = rnd(seed * 71 + 3);
    if (kind === 'award') {
      cx.fillStyle = '#d9c69d'; cx.fillRect(0, 0, 320, c.height);
      cx.strokeStyle = '#a3332a'; cx.lineWidth = 10; cx.strokeRect(12, 12, 296, c.height - 24);
      cx.strokeStyle = 'rgba(163,51,42,.5)'; cx.lineWidth = 2; cx.strokeRect(22, 22, 276, c.height - 44);
      cx.fillStyle = '#a3332a'; cx.textAlign = 'center'; cx.font = 'bold 62px KaiTi, STKaiti, serif'; cx.fillText('奖  状', 160, 96);
      cx.fillStyle = '#3d2e20'; cx.font = '24px KaiTi, STKaiti, serif'; cx.textAlign = 'left';
      for (let k = 0; k < 3; k++) cx.fillText('　　' + ['工作积极', '劳动模范', '成绩显著'][seed % 3] + '，特发此状，以资鼓励。', 44, 146 + k * 34);
      cx.textAlign = 'right'; cx.font = '20px KaiTi, serif'; cx.fillStyle = '#5a4632'; cx.fillText('城关公社　一九七六年', 286, c.height - 34);
      cx.fillStyle = 'rgba(163,51,42,.85)'; cx.beginPath(); cx.arc(262, c.height - 52, 22, 0, 7); cx.fill(); cx.fillStyle = '#e2c992'; cx.font = 'bold 20px KaiTi, serif'; cx.textAlign = 'center'; cx.fillText('奖', 262, c.height - 45);
    } else if (kind === 'photo') {
      cx.fillStyle = '#c9b58d'; cx.fillRect(0, 0, 320, c.height);
      const g = cx.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#8e8774'); g.addColorStop(1, '#4e4538'); cx.fillStyle = g; cx.fillRect(14, 14, 292, c.height - 28);
      cx.fillStyle = 'rgba(230,216,188,.18)'; cx.beginPath(); cx.arc(160, 70, 80, 0, 7); cx.fill();
      const n = 2 + (seed % 2);
      for (let k = 0; k < n; k++) { const px = 160 + (k - (n - 1) / 2) * 80; const hh = k === 1 && n === 3 ? .72 : .96; cx.fillStyle = ['#2b2119', '#3c2d21', '#241c15'][k % 3]; cx.beginPath(); cx.ellipse(px, c.height * .48, 28 * hh, 32 * hh, 0, 0, 7); cx.fill(); cx.fillRect(px - 42 * hh, c.height * .58, 84 * hh, c.height); cx.fillStyle = '#8b6b52'; cx.beginPath(); cx.arc(px, c.height * .42, 21 * hh, 0, 7); cx.fill(); cx.fillStyle = '#1a1410'; cx.beginPath(); cx.arc(px, c.height * .385, 22 * hh, Math.PI, Math.PI * 2); cx.fill(); }
      for (let k = 0; k < 400; k++) { cx.fillStyle = `rgba(245,230,200,${R() * .08})`; cx.fillRect(R() * 320, R() * c.height, 2, 1); }
      cx.strokeStyle = '#e1d2b4'; cx.lineWidth = 12; cx.strokeRect(6, 6, 308, c.height - 12);
    } else if (kind === 'calendar') {
      cx.fillStyle = '#e3d7bb'; cx.fillRect(0, 0, 320, c.height);
      cx.fillStyle = '#a3332a'; cx.fillRect(0, 0, 320, 82); cx.fillStyle = '#f0e2c6'; cx.textAlign = 'center'; cx.font = 'bold 32px KaiTi, serif'; cx.fillText('一九七六', 160, 42); cx.font = '22px KaiTi, serif'; cx.fillText('十二 月', 160, 70);
      cx.fillStyle = '#a3332a'; cx.font = 'bold 92px Georgia, serif'; cx.fillText('24', 160, 176);
      cx.strokeStyle = 'rgba(70,50,30,.28)'; cx.lineWidth = 1; for (let r = 0; r < 3; r++) for (let q = 0; q < 7; q++) cx.strokeRect(26 + q * 38, c.height - 74 + r * 20, 38, 20);
      cx.fillStyle = '#3a2c20'; cx.font = '17px KaiTi, serif'; for (let q = 0; q < 7; q++) cx.fillText(String(20 + q), 45 + q * 38, c.height - 59);
    } else {
      cx.fillStyle = '#e8dcc0'; cx.fillRect(0, 0, 320, c.height);
      cx.fillStyle = '#d6a23e'; cx.beginPath(); cx.arc(258, 64, 32, 0, 7); cx.fill(); for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4.5; cx.strokeStyle = '#d6a23e'; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(258 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); cx.lineTo(258 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); cx.stroke(); }
      cx.fillStyle = '#b6a06d'; cx.fillRect(46, c.height - 132, 160, 92); cx.fillStyle = '#8c5b40'; cx.beginPath(); cx.moveTo(30, c.height - 132); cx.lineTo(126, c.height - 186); cx.lineTo(222, c.height - 132); cx.closePath(); cx.fill(); cx.fillStyle = '#6e4c35'; cx.fillRect(108, c.height - 92, 36, 52); cx.fillStyle = '#586c50'; cx.fillRect(66, c.height - 112, 30, 26); cx.fillRect(156, c.height - 112, 30, 26);
      for (let k = 0; k < 2; k++) { cx.fillStyle = ['#a3332a', '#405465'][k]; cx.beginPath(); cx.arc(78 + k * 160, c.height - 82, 22, 0, 7); cx.fill(); cx.fillRect(54 + k * 160, c.height - 60, 48, 110); }
      cx.fillStyle = '#d35c45'; cx.font = 'bold 34px KaiTi, serif'; cx.textAlign = 'left'; cx.fillText(kind === 'child' ? '妈妈和我' : '', 22, c.height - 16);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + .09, h + .09, .035), darkWood); fr.castShadow = true; g.add(fr);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .94 })); pic.position.z = .022; g.add(pic);
    scene.add(g);
  }

  /** 窗帘：一根木杆，两侧收拢的布褶。 */
  function curtains(x: number, y: number, z: number, w: number, h: number, color = 0x4b3a2e, ry = 0): void {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, w + .6, 10), darkWood); rod.rotation.z = Math.PI / 2; rod.position.y = h / 2 + .08; g.add(rod);
    for (const sx of [-1, 1]) { const br = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), brassMat); br.position.set(sx * (w / 2 + .3), h / 2 + .08, 0); g.add(br); }
    const cm = M(color, .98, 0, tex('cloth', [2, 2], 37));
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const fold = new THREE.Mesh(new THREE.CylinderGeometry(.028, .05, h, 8, 1, true), cm);
        fold.position.set(sx * (w / 2 - .12 - k * .095), 0, .02 + (k % 2) * .035); fold.scale.z = .7; fold.castShadow = true; g.add(fold);
      }
      const tie = new THREE.Mesh(new THREE.TorusGeometry(.102, .018, 6, 16), M(0x8b7550, .9)); tie.rotation.x = Math.PI / 2; tie.position.set(sx * (w / 2 - .22), -.18, .035); tie.scale.y = .62; g.add(tie);
    }
    scene.add(g);
  }

  function ceilingBeams(w: number, d: number, h: number, n = 4): void {
    for (let k = 0; k < n; k++) box(w + .1, .13, .17, darkWood, 0, h - .085, -d / 2 + (k + .5) * d / n, 0, false);
    box(.16, .12, d, darkWood, 0, h - .18, 0, 0, false);
  }

  function wallBanner(x: number, y: number, z: number, w: number, h: number, text: string, bg = '#8e2c23', fg = '#f0dfbf'): void {
    const c = document.createElement('canvas'); c.width = 640; c.height = Math.max(100, Math.round(640 * h / w)); const cx = c.getContext('2d')!;
    cx.fillStyle = bg; cx.fillRect(0, 0, 640, c.height);
    cx.strokeStyle = 'rgba(240,223,191,.25)'; cx.lineWidth = 6; cx.strokeRect(8, 8, 624, c.height - 16);
    cx.fillStyle = fg; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `bold ${Math.min(80, c.height * .58)}px KaiTi, STKaiti, serif`; cx.fillText(text, 320, c.height / 2 + 4);
    if (c.height > 130) { cx.font = '24px KaiTi, serif'; cx.fillText('城关公社 · 一九七六', 320, c.height - 30); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .96, side: THREE.DoubleSide })); mesh.position.set(x, y, z); scene.add(mesh);
  }

  function typewriter(x: number, y: number, z: number, ry = 0): void {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const metal = M(0x262725, .5, .55);
    const base = new THREE.Mesh(new THREE.BoxGeometry(.46, .075, .34), metal); base.position.y = .04; base.castShadow = true; g.add(base);
    const front = new THREE.Mesh(new THREE.BoxGeometry(.44, .09, .1), M(0x1e1f1d, .5, .5)); front.position.set(0, .09, .1); front.rotation.x = .3; g.add(front);
    const platen = new THREE.Mesh(new THREE.CylinderGeometry(.046, .046, .42, 18), M(0x151514, .7, .3)); platen.rotation.z = Math.PI / 2; platen.position.set(0, .16, -.09); platen.castShadow = true; g.add(platen);
    for (const sx of [-1, 1]) { const knob = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .045, 14), brassMat); knob.rotation.z = Math.PI / 2; knob.position.set(sx * .24, .16, -.09); g.add(knob); }
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(.3, .36), paperMat); sheet.position.set(0, .3, -.095); sheet.rotation.x = -.16; g.add(sheet);
    for (let row = 0; row < 3; row++) for (let col = 0; col < 8; col++) { const key = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .014, 10), M(0xd2c4a8, .7)); key.position.set(-.155 + col * .044, .1 + row * .012, .05 + row * .045); g.add(key); }
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .28, 6), brassMat); lever.position.set(.2, .24, -.07); lever.rotation.z = -.35; g.add(lever);
    scene.add(g);
  }

  function abacus(x: number, y: number, z: number, ry = 0): void {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const fr = darkWood;
    for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.62, .028, .038), fr); b.position.set(0, .022, sz * .155); b.castShadow = true; g.add(b); }
    for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.038, .028, .34), fr); b.position.set(sx * .3, .022, 0); g.add(b); }
    const bead = M(0x5a3a22, .65);
    for (let row = 0; row < 5; row++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .31, 6), brassMat); rod.rotation.x = Math.PI / 2; rod.position.set(-.24 + row * .12, .03, 0); g.add(rod);
      for (let k = 0; k < 6; k++) { const bd = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), bead); bd.position.set(-.24 + row * .12, .035 + (k > 2 ? .04 : 0), -.12 + k * .038); bd.scale.y = .75; g.add(bd); }
    }
    scene.add(g);
  }

  function thermos(x: number, y: number, z: number, color = 0x8f3a2c): void {
    cyl(.065, .07, .3, M(color, .55, .15), x, y + .15, z, 18); cyl(.056, .065, .06, brassMat, x, y + .33, z, 18);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(.075, .014, 6, 14, Math.PI), M(0x514232, .6, .3)); handle.position.set(x + .085, y + .17, z); handle.rotation.z = -Math.PI / 2; scene.add(handle);
  }

  function radio(x: number, y: number, z: number): void {
    box(.36, .2, .13, M(0x4b3525, .8, 0, tex('wood', [1, 1], 41)), x, y + .1, z);
    const sp = new THREE.Mesh(new THREE.CircleGeometry(.065, 18), M(0x1e1a16, .8)); sp.position.set(x - .075, y + .1, z + .068); scene.add(sp);
    for (let k = 0; k < 3; k++) { const grille = new THREE.Mesh(new THREE.BoxGeometry(.11, .008, .01), brassMat); grille.position.set(x - .075, y + .07 + k * .03, z + .074); scene.add(grille); }
    cyl(.03, .03, .018, M(0xd9cdb2, .7), x + .095, y + .13, z + .07, 14).rotation.x = Math.PI / 2;
    for (let k = 0; k < 2; k++) cyl(.022, .022, .025, brassMat, x + .07 + k * .055, y + .06, z + .07, 12).rotation.x = Math.PI / 2;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .36, 6), brassMat); ant.position.set(x + .13, y + .34, z); ant.rotation.z = -.35; scene.add(ant);
  }

  function bookStack(x: number, y: number, z: number, n = 4): THREE.Group {
    const g = new THREE.Group(); g.position.set(x, y, z);
    for (let k = 0; k < n; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.24 - k * .015, .035, .17 - k * .008), M([0x4a3628, 0x3b3f35, 0x5a4130, 0x343a3b][k % 4], .9)); b.position.set((k % 2) * .02, .02 + k * .038, 0); b.rotation.y = .08 * k; b.castShadow = true; g.add(b); }
    scene.add(g); return g;
  }

  // 问话人物改由 2D 立绘承担（见上方 talk 段）；这里不再保留程序化 3D 人物。

  // ---------------------------------------------------------------- Poly Haven CC0 写实道具（v2.6.0）
  // 桌、椅、油灯、书、木桶、木箱、马灯、轮胎、手推车、撬棍在可读资源时替换成写实模型。
  // 普通浏览器 file:// 下 glTF 的 fetch 会被 CORS 拦截：这里直接跳过（零网络错误），
  // 保留同位置、同尺寸、同朝向的程序化家具；Electron / http / Android WebView 才加载模型。
  const MODELS_ENABLED = !(location.protocol === 'file:' && !/Electron/i.test(navigator.userAgent));
  const gltfLoader = new GLTFLoader();
  interface ModelTemplate { root: THREE.Object3D; size: THREE.Vector3; }
  const MODEL_FILES: Record<string, [string, string]> = {
    table: ['wooden_table_02', 'wooden_table_02_1k.gltf'],
    chair: ['painted_wooden_chair_02', 'painted_wooden_chair_02_1k.gltf'],
    lamp: ['vintage_oil_lamp', 'vintage_oil_lamp_1k.gltf'],
    books: ['book_encyclopedia_set_01', 'book_encyclopedia_set_01_1k.gltf'],
    binder: ['binder_notebook', 'binder_notebook_1k.gltf'],
    bucket: ['wooden_bucket_02', 'wooden_bucket_02_1k.gltf'],
    crate: ['wooden_crate_01', 'wooden_crate_01_1k.gltf'],
    lantern: ['Lantern_01', 'Lantern_01_1k.gltf'],
    tyre: ['old_tyre', 'old_tyre_1k.gltf'],
    truck: ['hand_truck', 'hand_truck_1k.gltf'],
    crowbar: ['crowbar_01', 'crowbar_01_1k.gltf'],
  };
  // 少量“做旧”调色：白漆椅在暖灯下别太新、松木桌别太橙、木箱别太亮。
  const MODEL_TINTS: Record<string, number> = { chair: 0xcdbda3, table: 0xe3d0bd, crate: 0xdfcfba };
  const modelTemplates = new Map<string, ModelTemplate>();
  const modelPending = new Map<string, Array<(tpl: ModelTemplate | null) => void>>();
  const modelLoaded = new Set<string>();

  function loadModelTemplate(key: string, cb: (tpl: ModelTemplate | null) => void): void {
    if (!MODELS_ENABLED) return;
    const cached = modelTemplates.get(key);
    if (cached) { cb(cached); return; }
    const waiting = modelPending.get(key);
    if (waiting) { waiting.push(cb); return; }
    const spec = MODEL_FILES[key]; if (!spec) return;
    modelPending.set(key, [cb]);
    gltfLoader.load(`assets/models/${spec[0]}/${spec[1]}`, (gltf) => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      // 归一化：底面对齐 y=0，水平居中；这样所有位置都能按“落地高度”直接摆。
      root.position.x -= center.x; root.position.z -= center.z; root.position.y -= bounds.min.y;
      root.updateMatrixWorld(true);
      root.traverse((o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true; mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mm of mats) {
          const sm = mm as THREE.MeshStandardMaterial;
          if (sm && (sm as any).isMeshStandardMaterial) { sm.envMapIntensity = .85; sm.needsUpdate = true; }
        }
      });
      const tpl: ModelTemplate = { root, size };
      modelTemplates.set(key, tpl); modelLoaded.add(key);
      const callbacks = modelPending.get(key) ?? []; modelPending.delete(key);
      if (disposed) return;
      for (const fn of callbacks) { try { fn(tpl); } catch { /* 单个摆件失败不影响房间 */ } }
    }, undefined, () => {
      // 失败时静默：不注册回调、不打印错误，画面保留程序化 fallback。
      modelPending.delete(key);
    });
  }

  interface ModelPlace {
    x: number; z: number; y?: number; ry?: number; rot?: [number, number, number];
    target: [number, number, number]; hide?: THREE.Object3D[]; parent?: THREE.Object3D; tint?: number;
  }
  /** 按目标尺寸落地放置；成功加载后隐藏同位置的程序化 fallback。 */
  function placeModel(key: string, o: ModelPlace): void {
    loadModelTemplate(key, (tpl) => {
      if (!tpl || disposed) return;
      const root = tpl.root.clone(true);
      const tint = o.tint ?? MODEL_TINTS[key];
      if (tint) {
        const tc = new THREE.Color(tint);
        root.traverse((n: THREE.Object3D) => {
          const mesh = n as THREE.Mesh; if (!mesh.isMesh) return;
          const wasArray = Array.isArray(mesh.material);
          const mats = (wasArray ? mesh.material as THREE.Material[] : [mesh.material as THREE.Material]).map((mm) => {
            const c = mm.clone() as THREE.MeshStandardMaterial;
            if (c.color) c.color.multiply(tc);
            return c;
          });
          mesh.material = wasArray ? mats : mats[0];
        });
      }
      const wrap = new THREE.Group();
      wrap.add(root);
      wrap.scale.set(o.target[0] / tpl.size.x, o.target[1] / tpl.size.y, o.target[2] / tpl.size.z);
      wrap.position.set(o.x, o.y ?? 0, o.z);
      if (o.rot) wrap.rotation.set(o.rot[0], o.rot[1], o.rot[2]); else wrap.rotation.y = o.ry ?? 0;
      wrap.name = 'fx-model-' + key;
      (o.parent ?? scene).add(wrap);
      for (const h of o.hide ?? []) h.visible = false;
    });
  }

  // 调试/自动化：确认当前房间加载了哪些模型（普通 file:// 下恒为空）。
  (window as any).__v2Models = {
    enabled: MODELS_ENABLED,
    loaded: () => Array.from(modelLoaded),
    pending: () => Array.from(modelPending.keys()),
  };

  // 3D 交互实体：每间房 2 个（看门窗 / 盘查）。每实体 = 不可见碰撞盒（射线命中）+ 金色 3D 标记 + 瞄准括号框。
  type EntityKind = 'look' | 'survey';
  interface EntityDef { kind: EntityKind; label: string; icon: string; center: [number, number, number]; size: [number, number, number]; mark: [number, number, number]; }
  const ENTITY_DEFS: Record<EnvId, EntityDef[]> = {
    living: [
      { kind: 'look', label: '窗边', icon: '目', center: [2.45, 1.86, -3.12], size: [1.9, 1.55, .55], mark: [2.35, 1.86, -2.92] },
      { kind: 'survey', label: '茶桌', icon: '查', center: [-.2, .95, -.65], size: [2.7, 1.2, 1.35], mark: [-.2, 1.06, -.02] },
    ],
    study: [
      { kind: 'look', label: '窗台', icon: '目', center: [-2.25, 1.86, -3.14], size: [1.9, 1.55, .5], mark: [-2.15, 1.86, -2.92] },
      { kind: 'survey', label: '书桌', icon: '查', center: [.15, .95, -1.02], size: [2.85, 1.25, 1.15], mark: [.55, 1.07, -.40] },
    ],
    kitchen: [
      { kind: 'look', label: '窗边', icon: '目', center: [2.0, 1.8, -3.1], size: [1.9, 1.5, .5], mark: [1.9, 1.8, -2.92] },
      { kind: 'survey', label: '灶台', icon: '查', center: [-1.35, .95, -2.15], size: [1.9, 1.3, .95], mark: [-1.25, 1.1, -1.68] },
    ],
    garden: [
      { kind: 'look', label: '井台', icon: '目', center: [0, 1.05, -1.25], size: [2.0, 1.45, 2.05], mark: [.52, 1.34, -.72] },
      { kind: 'survey', label: '院门', icon: '查', center: [-2.25, 1.2, -3.38], size: [2.3, 1.9, .5], mark: [-2.2, 1.46, -3.06] },
    ],
    garage: [
      { kind: 'look', label: '车库门', icon: '目', center: [0, 1.65, -3.18], size: [3.0, 2.3, .45], mark: [0, 1.68, -2.94] },
      // 车斗碰撞盒收紧到车身高度/车尾附近：原先 1.75 高、2.1 深的盒子会挡住从机位看向车库门标记的射线，
      // 导致瞄“车库门”时总先命中了“车斗”。现在上沿留出视线，车库门可正常瞄准。
      { kind: 'survey', label: '车斗', icon: '查', center: [.45, .98, -.85], size: [3.0, 1.25, 1.7], mark: [.55, 1.28, -.05] },
    ],
  };
  interface EntityRuntime { def: EntityDef; collider: THREE.Mesh; marker: THREE.Group; frame: THREE.LineSegments; frameMat: THREE.LineBasicMaterial; done: boolean; }
  const entities: EntityRuntime[] = [];
  const colliders: THREE.Mesh[] = [];
  let focusedEntity: EntityRuntime | null = null;
  let state = opts.state || { looked: false, surveyed: false };

  // ------------------------------------------------------------------ 房间
  let camMinX = -2.6, camMaxX = 2.6, camMinZ = -2.2, camMaxZ = 2.7;
  let yaw = 0, pitch = 0, startYaw = 0, startPitch = 0, startX = 0, startY = 1.62, startZ = 2.2;
  let disposed = false;
  let locked = false;

  function buildLiving() {
    shell(7.2, 6.6, 3.05, M(0x6a5b49, .95, 0, tex('plaster', [3, 2], 9)), M(0x4b3524, .86, 0, tex('plank', [4, 3], 13)), M(0x2d241c, .9));
    wainscot(7.2, 6.6, -3.3, 1.0, M(0x4b3726, .9, 0, tex('wood', [4, 1], 131)), darkWood);
    cornice(7.2, 6.6, 3.05);
    ceilingBeams(7.2, 6.6, 3.05, 4);
    windowAt(2.5, 1.85, -3.24, 1.5, 1.15);
    curtains(2.5, 1.82, -3.14, 1.5, 1.18, 0x4a382b);
    // 窗台小盆栽
    pot(2.2, -3.05, .075, .15, 0x7a5c3d, 1.215);
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + .3; const leaf = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), M(0x46553a, .95)); leaf.position.set(2.2 + Math.cos(a) * .08, 1.44 + (k % 2) * .06, -3.05 + Math.sin(a) * .05); leaf.scale.set(.65, 1.3, .55); leaf.castShadow = true; scene.add(leaf); }
    box(2.0, 2.35, .12, darkWood, -2.3, 1.17, -3.24); box(1.7, 2.1, .06, M(0x4a3929, .86, 0, tex('wood', [1, 2], 4)), -2.3, 1.17, -3.16);
    for (const xx of [-3.32, -1.28]) box(.1, 2.5, .16, darkWood, xx, 1.25, -3.2);
    box(2.14, .12, .18, darkWood, -2.3, 2.48, -3.2);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.042, 12, 10), brassMat); knob.position.set(-1.48, 1.08, -3.1); scene.add(knob);
    box(.95, .06, .95, paperMat, -2.3, 1.17, -3.12, .0);
    scroll(.55, 2.05, -3.22, .62, 1.16, '静观其变');
    frameArt(-.95, 2.12, -3.23, .46, .58, 'calendar', 2);
    frameArt(-2.82, 1.98, -3.22, .74, .58, 'photo', 4);
    // 墙上的老挂钟（静态装饰）
    {
      const wc = new THREE.Group(); wc.position.set(1.34, 2.34, -3.29);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.2, .024, 8, 28), darkWood); wc.add(rim);
      const face = new THREE.Mesh(new THREE.CircleGeometry(.185, 28), M(0xd8c9a7, .82)); face.position.z = .012; wc.add(face);
      for (let k = 0; k < 12; k++) { const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 3 === 0 ? .012 : .007, k % 3 === 0 ? .03 : .018, .008), ironMat); tick.position.set(Math.sin(k * Math.PI / 6) * .155, Math.cos(k * Math.PI / 6) * .155, .018); tick.rotation.z = -k * Math.PI / 6; wc.add(tick); }
      const h1 = new THREE.Mesh(new THREE.BoxGeometry(.018, .095, .008), ironMat); h1.position.set(.025, .035, .022); h1.rotation.z = -.5; wc.add(h1);
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(.012, .145, .008), ironMat); h2.position.set(-.035, .054, .024); h2.rotation.z = .75; wc.add(h2);
      wc.traverse((o: THREE.Object3D) => { const mm = o as THREE.Mesh; if (mm.isMesh) mm.castShadow = true; });
      scene.add(wc);
    }
    // table + chairs + tea
    const oldTable = table(-.3, -.65, 2.25, 1.15, .78);
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(.72, 2.14), M(0x6a3c2f, .98, 0, tex('cloth', [1, 3], 23))); runner.rotation.x = -Math.PI / 2; runner.rotation.z = Math.PI / 2; runner.position.set(-.3, .824, -.65); scene.add(runner);
    const oldChairL = chair(-1.65, -.4, Math.PI / 2 + .15); const oldChairR = chair(.85, -1.05, -Math.PI / 2 - .1);
    placeModel('table', { x: -.3, z: -.65, target: [2.25, .82, 1.15], hide: [oldTable] });
    placeModel('chair', { x: -1.65, z: -.4, ry: Math.PI / 2 + .15, target: [.64, 1.22, .66], hide: [oldChairL] });
    placeModel('chair', { x: .85, z: -1.05, ry: -Math.PI / 2 - .1, target: [.64, 1.22, .66], hide: [oldChairR] });
    contact(-.3, -.65, 2.8, 1.55, .42); contact(-1.65, -.4, .95, 1.0, .4); contact(.85, -1.05, .95, 1.0, .4);
    teaSet(-.2, .82, -.55); papers(.55, .825, -.95, 2, .3);
    const oldBooks = bookStack(-1.05, .82, -.92, 3); pot(-1.02, -1.02, .075, .17, 0x4c3d2d, .82);
    placeModel('books', { x: -1.05, y: .82, z: -.92, ry: .08, target: [.55, .24, .17], hide: [oldBooks] });
    // 茶桌边的小碟与点心
    cyl(.13, .11, .026, M(0xd2c4a4, .75), .62, .82, -.42, 20);
    for (let k = 0; k < 3; k++) { const nut = new THREE.Mesh(new THREE.SphereGeometry(.032, 10, 8), M(0x9a7848, .9)); nut.position.set(.55 + k * .07, .855, -.42 + (k % 2) * .05); nut.scale.y = .72; scene.add(nut); }
    // 搪瓷缸
    cyl(.05, .045, .09, M(0xd9d2bd, .5, .1), -.82, .868, -.45, 16); cyl(.055, .055, .01, M(0x8f3a2c, .55), -.82, .912, -.45, 16);
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(.036, .009, 6, 12, Math.PI), M(0xd9d2bd, .5, .1)); mugHandle.position.set(-.875, .87, -.45); mugHandle.rotation.z = -Math.PI / 2; scene.add(mugHandle);
    // cabinet / shelf / lamp
    cabinet(2.85, -2.95, 1.35, 1.75, .52, 0);
    pot(2.98, -2.92, .1, .2, 0x3b3d34, 1.78); pot(2.72, -2.9, .085, .24, 0x5a4430, 1.78);
    shelf(-3.35, -1.4, 1.25, 2.0, Math.PI / 2);
    contact(2.85, -2.95, 1.65, .95, .42); contact(-3.35, -1.4, .95, 1.55, .32);
    lampHanging(.2, 2.35, -.35, 0xffb066, 20);
    // sideboard + jars
    box(1.25, .95, .5, woodMat, -2.8, .48, -2.9); pot(-3.1, -2.9, .12, .3, 0x3a2c24, .96); pot(-2.65, -2.9, .1, .24, 0x4c3b28, .96);
    radio(-2.62, .96, -3.02); thermos(-3.18, .96, -3.02, 0x8f3a2c);
    contact(-2.8, -2.9, 1.55, .8, .38);
    placeModel('lamp', { x: -2.28, y: .96, z: -2.82, ry: .28, target: [.24, .82, .24] });
    glow(-2.28, 1.5, -2.72, .72, 0xffb066, .3);
    warm(-2.4, 1.45, -2.35, 6.8, 4.4, 0xffc07a);
    // 门边的衣帽架与一只帆布包
    cyl(.035, .045, 1.85, darkWood, -3.38, .92, -2.45, 8);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + .4; const hook = new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, .3, 8), darkWood); hook.position.set(-3.38 + Math.cos(a) * .12, 1.82, -2.45 + Math.sin(a) * .12); hook.rotation.z = Math.cos(a) * .9; hook.rotation.x = Math.sin(a) * .9; scene.add(hook); }
    const coat = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .62, 6, 12), M(0x3e3a32, .96)); coat.position.set(-3.25, 1.32, -2.36); coat.scale.z = .62; coat.castShadow = true; scene.add(coat);
    // 右半场的旧布艺扶手椅 + 小圆几：把原先空着的客厅右侧补成“能坐人”的角落
    armchair(2.18, -.48, -Math.PI / 2, 0x78523f, 0x9a705a);
    contact(2.18, -.48, 1.5, 1.35, .45);
    cyl(.27, .29, .045, woodMat, 1.84, .555, -1.44, 20); cyl(.045, .06, .54, darkWood, 1.84, .275, -1.44, 10); cyl(.2, .22, .03, darkWood, 1.84, .04, -1.44, 18);
    contact(1.84, -1.44, .8, .8, .35);
    placeModel('binder', { x: 1.84, y: .583, z: -1.44, ry: .45, target: [.4, .04, .21] });
    cyl(.048, .042, .085, M(0xd8ccb2, .5, .1), 1.71, .625, -1.29, 16); cyl(.052, .052, .009, M(0x8f3a2c, .55), 1.71, .67, -1.29, 16);
    const mugH2 = new THREE.Mesh(new THREE.TorusGeometry(.034, .008, 6, 12, Math.PI), M(0xd8ccb2, .5, .1)); mugH2.position.set(1.657, .628, -1.29); mugH2.rotation.z = -Math.PI / 2; scene.add(mugH2);
    // 地毯
    rug(-.1, -.15, 3.0, 2.1, 'red');
    // 补光：照亮右侧扶手椅与左侧边柜，避免房间只有中间一圈亮
    warm(.35, 2.15, 1.2, 8.5, 7.2, 0xffd2a6);
    warm(2.55, 1.75, -2.08, 7.6, 5.2, 0xffc890);
    warm(2.95, 1.55, -.9, 5.0, 4.6, 0xffcf9f);
    warm(2.55, 1.35, .45, 4.2, 3.4, 0xffcf9f);
    dust(70, [-2.5, 2.5], [.4, 2.4], [-2.5, 2.0], 0xffd69a, .24);
    startX = 0; startY = 1.62; startZ = 2.35; yaw = 0; pitch = -.035; camMinX = -2.7; camMaxX = 2.7; camMinZ = -2.1; camMaxZ = 2.7;
  }

  function buildStudy() {
    shell(6.8, 6.2, 3.0, M(0x5e5141, .95, 0, tex('plaster', [3, 2], 14)), M(0x44301f, .86, 0, tex('plank', [4, 3], 17)), M(0x2a2119, .9));
    wainscot(6.8, 6.2, -3.1, 1.0, M(0x453325, .9, 0, tex('wood', [4, 1], 141)), darkWood);
    cornice(6.8, 6.2, 3.0);
    ceilingBeams(6.8, 6.2, 3.0, 4);
    windowAt(-2.25, 1.85, -3.05, 1.4, 1.12);
    curtains(-2.25, 1.82, -2.98, 1.4, 1.12, 0x3d4a3b);
    frameArt(-.66, 2.16, -3.02, .78, .56, 'award', 3);
    frameArt(1.58, 2.18, -3.02, .82, .58, 'photo', 7);
    // 左墙的城关镇手绘地图（调查员的案头参考）
    {
      const c = document.createElement('canvas'); c.width = 640; c.height = 420; const cx = c.getContext('2d')!; const R = rnd(801);
      cx.fillStyle = '#b7a278'; cx.fillRect(0, 0, 640, 420);
      const g = cx.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(255,240,205,.22)'); g.addColorStop(1, 'rgba(45,30,16,.3)'); cx.fillStyle = g; cx.fillRect(0, 0, 640, 420);
      cx.strokeStyle = '#4a3724'; cx.lineWidth = 7; cx.strokeRect(10, 10, 620, 400);
      cx.strokeStyle = 'rgba(74,55,36,.45)'; cx.lineWidth = 2; cx.strokeRect(22, 22, 596, 376);
      // 河流
      cx.strokeStyle = 'rgba(66,100,112,.62)'; cx.lineWidth = 24; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(30, 320); cx.bezierCurveTo(160, 280, 240, 380, 350, 320); cx.bezierCurveTo(450, 265, 530, 300, 625, 250); cx.stroke();
      cx.strokeStyle = 'rgba(186,206,206,.3)'; cx.lineWidth = 7; cx.stroke();
      // 道路
      const road = (pts: [number, number][], w: number) => { cx.strokeStyle = 'rgba(82,62,42,.78)'; cx.lineWidth = w; cx.beginPath(); pts.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.stroke(); };
      road([[60, 110], [230, 140], [360, 120], [520, 160], [600, 130]], 9);
      road([[250, 40], [245, 160], [270, 250], [320, 360]], 7);
      road([[420, 80], [400, 200], [360, 280], [330, 360]], 6);
      // 街区
      for (let k = 0; k < 22; k++) { const px = 80 + R() * 500, py = 70 + R() * 230; cx.fillStyle = `rgba(${84 + R() * 30},${64 + R() * 22},${44 + R() * 16},.58)`; cx.fillRect(px, py, 14 + R() * 26, 10 + R() * 18); }
      cx.fillStyle = 'rgba(150,50,38,.8)'; for (const [px, py] of [[360, 150], [242, 195], [470, 220], [150, 245]] as [number, number][]) { cx.beginPath(); cx.arc(px, py, 7, 0, 7); cx.fill(); }
      cx.fillStyle = '#33261a'; cx.textAlign = 'center'; cx.font = 'bold 46px KaiTi, STKaiti, serif'; cx.fillText('城 关 镇', 320, 66);
      cx.font = '22px KaiTi, STKaiti, serif'; cx.fillStyle = '#4a3724';
      cx.fillText('供销社', 392, 132); cx.fillText('井台', 262, 192); cx.fillText('人民公社', 462, 208); cx.fillText('老车站', 130, 236); cx.fillText('城关河', 170, 352);
      cx.font = '16px serif'; cx.fillStyle = 'rgba(74,55,36,.8)'; cx.textAlign = 'left'; cx.fillText('一九七六年 · 现场勘查用图', 36, 388);
      for (let k = 0; k < 1400; k++) { cx.fillStyle = `rgba(${R() > .5 ? 250 : 40},${R() > .5 ? 235 : 28},${R() > .5 ? 200 : 16},${R() * .05})`; cx.fillRect(R() * 640, R() * 420, 2 + R() * 5, 1); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const mp = new THREE.Group(); mp.position.set(-3.382, 1.86, -1.45); mp.rotation.y = Math.PI / 2;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.26, .86, .03), darkWood); fr.castShadow = true; mp.add(fr);
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.17, .77), new THREE.MeshStandardMaterial({ map: t, roughness: .95 })); paper.position.z = .018; mp.add(paper);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) { const pin = new THREE.Mesh(new THREE.SphereGeometry(.024, 8, 6), M(0x8f3a2c, .5, .2)); pin.position.set(sx * .56, sy * .36, .04); mp.add(pin); }
      scene.add(mp);
    }
    shelf(2.95, -1.1, 2.1, 2.15, -Math.PI / 2);
    // desk across back center
    const oldDesk = table(.15, -1.05, 2.5, 1.05, .79);
    const oldBackChair = chair(.15, -2.2, 0); const oldFrontChair = chair(-.62, .48, Math.PI - .42);
    placeModel('table', { x: .15, z: -1.05, target: [2.5, .826, 1.05], hide: [oldDesk] });
    placeModel('chair', { x: .15, z: -2.2, ry: 0, target: [.64, 1.22, .66], hide: [oldBackChair] });
    placeModel('chair', { x: -.62, z: .48, ry: Math.PI - .42, target: [.64, 1.22, .66], hide: [oldFrontChair] });
    contact(.15, -1.05, 2.95, 1.45, .42); contact(.15, -2.2, .95, .95, .34); contact(-.62, .48, 1.0, 1.0, .4);
    contact(2.95, -1.1, .95, 1.65, .34); contact(2.7, -2.7, 1.15, 1.1, .4);
    // papers, ledger, lamp, typewriter-ish box, cup
    papers(-.35, .83, -1.1, 4, .2); papers(.52, .83, -1.0, 2, -.15);
    typewriter(.95, .83, -1.25, -.12);
    abacus(1.16, .823, -.92, Math.PI / 2 + .08);
    const oldBooks = bookStack(-.95, .82, -.86, 3);
    placeModel('books', { x: -.98, y: .825, z: -.9, ry: .04, target: [.55, .24, .17], hide: [oldBooks] });
    cyl(.05, .04, .11, brassMat, -1.05, .86, -.75, 12); cyl(.09, .07, .015, M(0x2c2117, .6), -1.05, .93, -.75, 14);
    // 墨水瓶、钢笔、卷宗纸夹
    cyl(.045, .04, .07, M(0x1d2422, .25, .2), -.72, .865, -.62, 14); cyl(.028, .035, .03, brassMat, -.72, .915, -.62, 12);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(.009, .012, .26, 8), M(0x231c17, .45, .2)); pen.rotation.z = Math.PI / 2 - .25; pen.rotation.y = .3; pen.position.set(-.32, .84, -.5); scene.add(pen);
    // 打开的卷宗夹换用写实模型；旁边的印泥与印章
    placeModel('binder', { x: .64, y: .827, z: -.68, ry: .04, target: [.58, .045, .24] });
    box(.13, .022, .095, M(0x8f3a2c, .78), 1.34, .838, -.66, .14); cyl(.03, .034, .085, darkWood, 1.29, .875, -.65, 10); cyl(.032, .032, .012, brassMat, 1.29, .923, -.65, 10);
    // desk lamp
    cyl(.11, .13, .035, brassMat, -1.28, .83, -1.28, 16); cyl(.018, .018, .38, brassMat, -1.28, 1.02, -1.28, 8);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.22, .2, 16, 1, true), M(0x314234, .6, .25)); shade.position.set(-1.28, 1.25, -1.28); shade.rotation.x = .3; scene.add(shade);
    warm(-1.28, 1.16, -1.25, 4.2, 5.5, 0xffb066); glow(-1.28, 1.14, -1.23, .8, 0xffb066, .55);
    shadowSpot(-1.28, 1.2, -1.25, 0xffb066, 20, 1.08, .78, .05, -1.05);
    cabinet(-2.65, -2.9, 1.15, 1.62, .5, 0);
    contact(-2.65, -2.9, 1.4, .85, .38);
    warm(-2.25, 1.5, -2.2, 6.0, 4.4, 0xffc07a);
    pot(-2.65, -2.9, .09, .22, 0x3e3d32, 1.64);
    box(.7, .7, .7, woodMat, 2.7, .35, -2.7); pot(2.7, -2.7, .14, .34, 0x3c2e24, .7);
    // 窗台上的小盆栽 & 地上的卷宗箱
    pot(-2.68, -2.9, .07, .14, 0x5b4530, 1.23);
    for (let k = 0; k < 5; k++) { const a = k * 1.25; const leaf = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), M(0x435239, .95)); leaf.position.set(-2.68 + Math.cos(a) * .075, 1.43 + (k % 2) * .06, -2.9 + Math.sin(a) * .05); leaf.scale.set(.65, 1.25, .55); scene.add(leaf); }
    box(.58, .28, .42, M(0x6c5a43, .92, 0, tex('paper', [2, 1], 61)), 1.85, .14, -2.62, .08);
    box(.54, .25, .4, M(0x57493a, .92, 0, tex('paper', [2, 1], 63)), 1.82, .405, -2.6, -.05);
    box(.32, .05, .02, paperMat, 1.84, .42, -2.39, -.05);
    // 地上另一摞待整理卷宗与麻绳
    box(.62, .3, .44, M(0x685744, .93, 0, tex('paper', [2, 1], 65)), -1.72, .15, -1.52, -.08);
    box(.56, .24, .4, M(0x51463a, .93, 0, tex('paper', [2, 1], 67)), -1.7, .43, -1.5, .06);
    box(.58, .02, .31, M(0x8f3a2c, .82), -1.7, .56, -1.5, .06);
    box(.025, .018, .34, M(0x8a6d45, .95), -1.76, .575, -1.5, .06); box(.025, .018, .34, M(0x8a6d45, .95), -1.64, .575, -1.5, .06);
    contact(-1.72, -1.5, 1.0, .85, .36); contact(1.85, -2.6, 1.0, .8, .34);
    // 桌边的废纸篓
    {
      const wb = new THREE.Mesh(new THREE.CylinderGeometry(.2, .16, .36, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x5d4b36, roughness: .92, side: THREE.DoubleSide, map: tex('cloth', [1, 1], 133) }));
      wb.position.set(-1.82, .18, -.55); wb.castShadow = true; wb.receiveShadow = true; scene.add(wb);
      const rimW = new THREE.Mesh(new THREE.TorusGeometry(.2, .016, 6, 18), darkWood); rimW.rotation.x = Math.PI / 2; rimW.position.set(-1.82, .36, -.55); scene.add(rimW);
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(.16, 16), darkWood); bottom.rotation.x = -Math.PI / 2; bottom.position.set(-1.82, .012, -.55); scene.add(bottom);
      const RB = rnd(833);
      for (let k = 0; k < 5; k++) { const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(.045 + RB() * .02, 0), M(0xd4c6a6, .96)); cr.position.set(-1.86 + RB() * .09, .28 + RB() * .12, -.6 + RB() * .1); cr.rotation.set(RB() * 3, RB() * 3, RB() * 3); cr.castShadow = true; scene.add(cr); }
      contact(-1.82, -.55, .65, .65, .34);
    }
    // wall clock
    const clockG = new THREE.Group(); clockG.position.set(.55, 2.47, -3.0); const rim = new THREE.Mesh(new THREE.TorusGeometry(.24, .025, 8, 32), darkWood); clockG.add(rim); const face = new THREE.Mesh(new THREE.CircleGeometry(.22, 32), M(0xd9cba9, .8)); face.position.z = .01; clockG.add(face);
    for (let k = 0; k < 12; k++) { const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 3 === 0 ? .014 : .008, k % 3 === 0 ? .034 : .02, .008), ironMat); tick.position.set(Math.sin(k * Math.PI / 6) * .19, Math.cos(k * Math.PI / 6) * .19, .016); tick.rotation.z = -k * Math.PI / 6; clockG.add(tick); }
    const mkHand = (w: number, len: number, rot: number, col: THREE.Material) => { const p = new THREE.Group(); p.position.z = .022; p.rotation.z = rot; const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, .009), col); m.position.y = len / 2 - .012; p.add(m); clockG.add(p); return p; };
    // 11:05：和第三案里的挂钟对齐；秒针/分针会慢慢走
    clockHands.push({ m: mkHand(.021, .105, -(11 + 5 / 60) * Math.PI / 6, ironMat), base: -(11 + 5 / 60) * Math.PI / 6, speed: .0028 });
    clockHands.push({ m: mkHand(.015, .17, -Math.PI / 6, ironMat), base: -Math.PI / 6, speed: .034 });
    clockHands.push({ m: mkHand(.006, .19, 0, M(0x8e2c23, .8)), base: 0, speed: .16 });
    scene.add(clockG);
    // 地毯与补光（原先书房偏暗、地面留白）
    rug(.1, -.22, 3.1, 2.15, 'blue');
    warm(.35, 2.15, 1.25, 8.5, 7.0, 0xffd2a6);
    warm(2.25, 1.85, -2.15, 6.0, 5.0, 0xffc890);
    dust(55, [-2.4, 2.4], [.4, 2.4], [-2.5, 2.1], 0xffd69a, .2);
    startX = .15; startY = 1.6; startZ = 2.25; yaw = 0; pitch = -.05; camMinX = -2.5; camMaxX = 2.5; camMinZ = -1.2; camMaxZ = 2.5;
  }

  function buildKitchen() {
    shell(6.6, 6.0, 3.0, M(0x65594a, .95, 0, tex('plaster', [3, 2], 24)), M(0x3f3830, .9, 0, tex('cobble', [5, 4], 27)), M(0x261e18, .9));
    wainscot(6.6, 6.0, -3.0, .95, M(0x4b3a29, .9, 0, tex('wood', [4, 1], 151)), darkWood);
    cornice(6.6, 6.0, 3.0);
    ceilingBeams(6.6, 6.0, 3.0, 4);
    windowAt(2.1, 1.8, -2.95, 1.3, 1.0);
    curtains(2.1, 1.78, -2.88, 1.3, 1.0, 0x564636);
    frameArt(.28, 2.17, -2.97, .44, .56, 'calendar', 6);
    // 灶台后的釉面砖挡板（大片空墙的视觉中心）
    backsplash(-2.15, 1.6, -2.985, 2.05, 1.2, 31);
    // 窗台草药盆
    pot(1.82, -2.82, .065, .13, 0x6b4d35, 1.24);
    for (let k = 0; k < 5; k++) { const a = k * 1.2 + .4; const leaf = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), M(0x4c5c38, .95)); leaf.position.set(1.82 + Math.cos(a) * .07, 1.42 + (k % 2) * .05, -2.82 + Math.sin(a) * .045); leaf.scale.set(.7, 1.3, .55); scene.add(leaf); }
    // 后墙的开放式木搁板 + 粗陶罐、碗、酱瓶（原先前墙只剩一张日历）
    {
      const shelfWood = M(0x4a3524, .9, 0, tex('wood', [1, 1], 157));
      for (const sy of [1.76, 2.22]) {
        box(1.0, .05, .26, shelfWood, -.48, sy, -2.82, 0, true, true);
        box(1.0, .075, .035, darkWood, -.48, sy - .05, -2.7, 0, false);
        for (const sx of [-1, 1]) { box(.045, .15, .045, darkWood, -.48 + sx * .4, sy - .1, -2.9); box(.045, .035, .22, darkWood, -.48 + sx * .4, sy - .04, -2.81); }
      }
      // 下层：粗陶罐 + 一摞碗 + 小酱瓶
      cyl(.085, .075, .21, M(0x6d5a40, .46, .04), -.8, 1.89, -2.82, 16); cyl(.093, .093, .028, M(0x3d2f22, .5, .05), -.8, 2.01, -2.82, 16);
      for (let k = 0; k < 3; k++) cyl(.095 + k * .012, .075 + k * .008, .055, M(0xc9bc9c, .78), -.54, 1.83 + k * .05, -2.82, 18);
      cyl(.055, .065, .17, M(0x39403a, .28, .12), -.31, 1.875, -2.82, 14); cyl(.032, .035, .07, M(0x2b2823, .5), -.31, 1.99, -2.82, 12);
      cyl(.07, .062, .18, M(0x795439, .48, .04), -.13, 1.88, -2.82, 14); cyl(.075, .075, .026, M(0x33261b, .55), -.13, 1.985, -2.82, 14);
      // 上层：白瓷罐、干粮罐、酱油瓶与小碗
      cyl(.08, .07, .19, M(0xd2c6aa, .42, .02), -.8, 2.345, -2.82, 16); cyl(.086, .086, .026, M(0x8f3a2c, .5), -.8, 2.455, -2.82, 16);
      cyl(.075, .067, .2, M(0x6a533a, .5, .04), -.58, 2.35, -2.82, 14); cyl(.08, .08, .026, M(0x2e241a, .55), -.58, 2.462, -2.82, 14);
      cyl(.04, .045, .24, M(0x2e3b31, .25, .15), -.36, 2.37, -2.82, 12); cyl(.024, .026, .075, M(0x22201d, .5), -.36, 2.52, -2.82, 10);
      for (let k = 0; k < 2; k++) cyl(.085 - k * .012, .065 - k * .008, .052, M(0xbba987, .8), -.17, 2.27 + k * .05, -2.82, 16);
    }
    // stove / counter left back
    box(1.85, .92, .8, M(0x4d3a2e, .92, 0, tex('brick', [2, 1], 30)), -2.15, .46, -2.3);
    box(1.95, .08, .9, M(0x2c2722, .6, .1), -2.15, .94, -2.3);
    // 砖灶的灶膛火光与铁皮烟囱
    box(.5, .3, .05, M(0x161311, .9), -2.62, .33, -1.88); const ember = new THREE.Mesh(new THREE.PlaneGeometry(.34, .16), new THREE.MeshBasicMaterial({ color: 0xff7b3a, transparent: true, opacity: .55 })); ember.position.set(-2.62, .27, -1.85); scene.add(ember); glow(-2.62, .32, -1.82, .55, 0xff7a3a, .35);
    cyl(.09, .1, 1.45, M(0x262422, .6, .35), -2.62, 1.7, -2.55, 16); cyl(.115, .115, .07, M(0x1e1d1b, .6, .4), -2.62, 2.44, -2.55, 18);
    // 梁下挂的蒜辫与红辣椒
    box(.98, .035, .035, darkWood, -2.02, 2.43, -2.79);
    for (let k = 0; k < 6; k++) { const gh = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), M(0xcfc2a3, .95)); gh.position.set(-2.42 + k * .13, 2.3 - (k % 2) * .04, -2.79); gh.scale.set(.9, 1.1, .9); scene.add(gh); }
    for (let k = 0; k < 5; k++) { const ch = new THREE.Mesh(new THREE.ConeGeometry(.027, .12, 8), M(0x9e2f25, .82)); ch.position.set(-1.62 + k * .055, 2.22 - (k % 3) * .03, -2.78); ch.rotation.z = (k % 2 ? 1 : -1) * .25; ch.rotation.x = Math.PI; scene.add(ch); }
    // iron pot + steam
    const potM = M(0x1c1a18, .45, .65); cyl(.26, .22, .26, potM, -2.35, 1.11, -2.3, 20); cyl(.28, .28, .025, potM, -2.35, 1.25, -2.3, 20);
    const glowL = warm(-2.35, 1.02, -2.25, 8, 4.5, 0xff7a3a); glow(-2.35, 1.28, -2.3, .8, 0xff8a4a, .3);
    for (let k = 0; k < 5; k++) { const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xdfe1d8, transparent: true, opacity: .07 + k * .008, depthWrite: false })); st.position.set(-2.35 + (k - 2) * .07, 1.44 + k * .17, -2.28); st.scale.setScalar(.5 + k * .16); scene.add(st); steams.push({ s: st, baseY: 1.44 + k * .17, baseO: .07 + k * .008, seed: k * 1.7 }); }
    // kettle on another burner
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 10), M(0x2a2622, .5, .5)); kettle.position.set(-1.65, 1.08, -2.3); kettle.scale.y = .8; scene.add(kettle); cyl(.025, .035, .12, ironMat, -1.65, 1.24, -2.3, 10);
    // hanging utensils
    for (let k = 0; k < 4; k++) { const xx = -1.2 + k * .26; cyl(.008, .008, .42, ironMat, xx, 2.28, -2.75, 6); const pan = new THREE.Mesh(new THREE.CircleGeometry(.11, 16), ironMat); pan.position.set(xx, 2.02, -2.74); scene.add(pan); }
    // sideboard right with bowls and jars
    cabinet(2.85, -2.75, 1.45, 1.58, .5, 0);
    for (let k = 0; k < 3; k++) {
      cyl(.15 - k * .015, .12 - k * .012, .085, M(k === 1 ? 0x4c3a2c : 0xcbbd9d, .8), 2.42 + k * .4, 1.64, -2.62 + (k % 2) * .06, 18);
    }
    warm(2.65, 1.95, -2.45, 8, 4.5, 0xffb066); glow(2.65, 1.9, -2.5, .8, 0xffb066, .25);
    thermos(3.24, 1.58, -2.58, 0x486352); pot(2.64, -2.72, .085, .17, 0x4a3c2e, 1.58);
    contact(2.85, -2.75, 1.72, .92, .4); contact(-2.15, -2.3, 2.2, 1.15, .42);
    // center prep table
    const oldTable = table(.45, .15, 2.15, 1.1, .8);
    placeModel('table', { x: .45, z: .15, target: [2.15, .835, 1.1], hide: [oldTable] });
    contact(.45, .15, 2.6, 1.5, .42);
    stool(-.85, .4); stool(1.65, .5);
    contact(-.85, .4, .7, .7, .38); contact(1.65, .5, .7, .7, .38);
    for (let k = 0; k < 3; k++) { cyl(.16, .13, .09, M(0xc7b998, .75), .0 + k * .46, .865, .15 + (k % 2) * .18, 18); const veg = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), M(k === 1 ? 0x5a4a2c : 0x455535, .9)); veg.position.set(.0 + k * .46, .96, .15 + (k % 2) * .18); scene.add(veg); }
    // 案板、菜刀与一小篮青菜
    box(.52, .04, .32, M(0x7b5c3d, .9, 0, tex('wood', [1, 1], 67)), 1.08, .835, .42, .12);
    box(.27, .012, .075, M(0x9aa0a0, .32, .8), 1.05, .86, .42, .12); box(.13, .034, .035, darkWood, 1.32, .862, .42, .12);
    for (let k = 0; k < 3; k++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(.085, 10, 8), M(0x4b5a35, .94)); leaf.position.set(1.12 + k * .075, .9, .55 - k * .03); leaf.scale.set(1, .8, .7); scene.add(leaf); }
    cyl(.24, .19, .24, M(0x6c5432, .95, 0, tex('cloth', [2, 1], 69)), -1.28, .12, -.02, 18);
    for (let k = 0; k < 4; k++) { const veg = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), M(0x5d6c3d, .93)); veg.position.set(-1.34 + k * .07, .27, -.02 + (k % 2) * .05); scene.add(veg); }
    contact(-1.28, -.02, .75, .75, .36);
    // 桌上的竹蒸笼（三屉 + 笼盖）
    for (let k = 0; k < 3; k++) { cyl(.22, .23, .112, M(k % 2 ? 0xb4945e : 0xc2a36c, .9, 0, tex('cloth', [2, 1], 159)), 1.24, .893 + k * .112, -.12, 22); const band = new THREE.Mesh(new THREE.TorusGeometry(.228, .012, 6, 24), M(0x8a6a3f, .9)); band.rotation.x = Math.PI / 2; band.position.set(1.24, .893 + k * .112, -.12); scene.add(band); }
    { const lid = new THREE.Mesh(new THREE.SphereGeometry(.235, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xbb9a62, .9, 0, tex('cloth', [2, 1], 161))); lid.scale.y = .3; lid.position.set(1.24, 1.22, -.12); lid.castShadow = true; scene.add(lid); cyl(.03, .035, .045, darkWood, 1.24, 1.31, -.12, 10); }
    // small towel by the stove + lamp
    box(.46, .62, .02, M(0x584a3d, .98, 0, tex('cloth', [2, 2], 31)), -1.1, 1.94, -2.86);
    lampHanging(.6, 2.38, -.35, 0xffb066, 18);
    // water vat
    cyl(.34, .28, .62, M(0x3a2e23, .9, 0, tex('wood', [1, 1], 33)), -2.8, .31, .65, 20); cyl(.35, .35, .025, darkWood, -2.8, .63, .65, 20);
    contact(-2.8, .65, 1.0, 1.0, .42);
    // 灶前的柴火堆、木桶与右侧木箱
    {
      const logM = M(0x4d3a27, .96, 0, tex('wood', [1, 1], 153));
      const log = (lx: number, ly: number, lz: number, len = .52, r = .07) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .9, len, 9), logM); m.rotation.x = Math.PI / 2; m.position.set(lx, ly, lz); m.castShadow = true; m.receiveShadow = true; scene.add(m); };
      log(-3.14, .075, -1.62); log(-2.99, .075, -1.64); log(-2.84, .075, -1.63);
      log(-3.07, .2, -1.63); log(-2.92, .2, -1.62); log(-2.995, .325, -1.63);
      box(.22, .1, .2, M(0x4a3623, .95, 0, tex('wood', [1, 1], 155)), -2.66, .07, -1.62, .3);
      contact(-3.0, -1.6, 1.0, .85, .42);
    }
    placeModel('bucket', { x: -2.35, z: -1.24, ry: .35, target: [.54, .35, .54] });
    contact(-2.35, -1.24, .8, .8, .38);
    const oldCrate = box(.72, .34, .46, M(0x5e4932, .92, 0, tex('wood', [1, 1], 163)), 2.42, .17, -1.12, .22);
    placeModel('crate', { x: 2.42, z: -1.12, ry: .22, target: [.78, .44, .52], hide: [oldCrate] });
    contact(2.42, -1.12, 1.0, .8, .38);
    // 门口的手织小地垫
    rug(.22, 1.15, 1.95, .86, 'kitchen');
    // 补光：照亮灶台搁板与前景，避免只亮一盏吊灯
    warm(.35, 2.2, 1.25, 9.0, 7.2, 0xffd2a6);
    warm(-.35, 1.9, -2.15, 4.6, 4.4, 0xffc68a);
    warm(-1.9, 1.35, -1.25, 4.2, 3.6, 0xffb066);
    dust(65, [-2.3, 2.3], [.4, 2.4], [-2.4, 1.9], 0xffd69a, .22);
    startX = .45; startY = 1.61; startZ = 2.15; yaw = 0; pitch = -.03; camMinX = -2.45; camMaxX = 2.45; camMinZ = -1.1; camMaxZ = 2.4;
  }

  function buildGarden() {
    const moonLight = new THREE.DirectionalLight(0xa9bbd0, 1.26); moonLight.position.set(5, 11, 4); scene.add(moonLight);
    moonLight.castShadow = true; moonLight.shadow.mapSize.set(initialShadowSize, initialShadowSize); moonLight.shadow.camera.left = -10; moonLight.shadow.camera.right = 10; moonLight.shadow.camera.top = 10; moonLight.shadow.camera.bottom = -10; moonLight.shadow.camera.near = 1; moonLight.shadow.camera.far = 34; moonLight.shadow.bias = -.0012; moonLight.shadow.normalBias = .02; shadowLights.push(moonLight);
    const moonLight2 = new THREE.DirectionalLight(0x6b7d99, .5); moonLight2.position.set(-5, 6, 3); scene.add(moonLight2);
    // night sky + moon + stars
    const sky = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 16), new THREE.MeshBasicMaterial({ color: 0x070b14, side: THREE.BackSide })); scene.add(sky);
    const R = rnd(409);
    const starPos: number[] = []; for (let k = 0; k < 260; k++) { const a = R() * Math.PI * 2, e = R() * 1.15; starPos.push(Math.sin(a) * Math.cos(e) * 40, Math.sin(e) * 40 + 2, Math.cos(a) * Math.cos(e) * 40); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xd9d2bb, size: .14, transparent: true, opacity: .7, sizeAttenuation: true })));
    const moon = glow(9, 11, -26, 9, 0xdfe6e8, .55); glow(9, 11, -26, 3.2, 0xffffff, .9);
    // ground: cobble path + dark earth
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 22), M(0x4d483d, .98, 0, tex('cobble', [8, 7], 44))); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const pathMat = M(0x655e4f, .95, 0, tex('cobble', [3, 6], 46));
    const path = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 8.5), pathMat); path.rotation.x = -Math.PI / 2; path.position.set(0, .012, 2.7); path.receiveShadow = true; scene.add(path);
    // gable roof (triangular prism laid along x)
    function gableRoof(x: number, y: number, z: number, w: number, d: number, roofH: number, mat: THREE.Material) {
      const r = roofH / 1.5;
      const geo = new THREE.CylinderGeometry(r, r, w + .7, 3, 1);
      const m = new THREE.Mesh(geo, mat); m.rotation.z = Math.PI / 2; m.scale.z = (d / 2 + .3) / (.866 * r);
      m.position.set(x, y + r / 2, z); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
    }
    const roofMat = M(0x30251c, .96, 0, tex('roof', [2, 2], 55));
    // houses at back (boxes + roofs + warm windows)
    function house(x: number, z: number, w: number, h: number, d: number, roofH: number, lit: number) {
      box(w, h, d, M(0x3b2d21, .94, 0, tex('plank', [3, 2], 51)), x, h / 2, z);
      gableRoof(x, h, z, w, d, roofH, roofMat);
      for (let k = 0; k < 2; k++) {
        const wx = x - w * .24 + k * w * .36; const pane = new THREE.Mesh(new THREE.PlaneGeometry(.42, .52), new THREE.MeshBasicMaterial({ color: lit ? 0xffc777 : 0x1a1c20 })); pane.position.set(wx, 1.45, z + d / 2 + .012); scene.add(pane);
        box(.54, .05, .04, darkWood, wx, 1.15, z + d / 2 + .03); box(.54, .05, .04, darkWood, wx, 1.74, z + d / 2 + .03);
        for (const sx of [-1, 1]) box(.045, .62, .04, darkWood, wx + sx * .225, 1.45, z + d / 2 + .03);
        box(.03, .52, .025, darkWood, wx, 1.45, z + d / 2 + .04); box(.42, .028, .03, darkWood, wx, 1.45, z + d / 2 + .04);
        // 窗边帘子与窗台小物
        const curt = new THREE.Mesh(new THREE.BoxGeometry(.11, .58, .035), M(0x563629, .97, 0, tex('cloth', [1, 2], 53))); curt.position.set(wx + .25, 1.45, z + d / 2 + .055); scene.add(curt);
        box(.5, .06, .12, darkWood, wx, 1.14, z + d / 2 + .06);
      }
      warm(x, 1.65, z + d / 2 + .85, 9, 6, 0xffb066);
      // 木门、门框、台阶与烟囱
      const dx = x + w * .33;
      box(.64, 1.72, .07, M(0x2f261d, .93, 0, tex('wood', [1, 2], 57)), dx, .87, z + d / 2 + .025);
      box(.74, .09, .12, darkWood, dx, 1.76, z + d / 2 + .05);
      for (const sx of [-1, 1]) box(.075, 1.76, .09, darkWood, dx + sx * .36, .89, z + d / 2 + .045);
      const dk = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), brassMat); dk.position.set(dx + .2, .94, z + d / 2 + .075); scene.add(dk);
      box(.88, .1, .42, M(0x514c42, .96, 0, tex('cobble', [1, 1], 59)), dx, .05, z + d / 2 + .26);
      box(.32, .86, .32, M(0x4c3d31, .95, 0, tex('brick', [1, 2], 61)), x + w * .24, h + roofH * .5 + .26, z - .22);
      box(.4, .09, .4, M(0x322b24, .95), x + w * .24, h + roofH * .5 + .72, z - .22);
    }
    house(-4.7, -7.2, 4.0, 2.65, 2.4, .85, 1); house(-.1, -8.0, 3.2, 2.4, 2.2, .75, 1); house(4.6, -7.0, 4.0, 2.55, 2.4, .8, 1);
    // 屋顶炊烟：三户人家的烟囱冒着淡淡的烟，让夜景有人气
    for (const [hx, hz, hy] of [[-4.6, -7.2, 3.3], [-.1, -8.0, 3.02], [4.5, -7.0, 3.18]] as [number, number, number][]) {
      for (let k = 0; k < 3; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9aa3a8, transparent: true, opacity: .05 - k * .008, depthWrite: false }));
        s.position.set(hx + (k - 1) * .1, hy + k * .34, hz + .42); s.scale.setScalar(.95 + k * .45); scene.add(s);
        steams.push({ s, baseY: hy + k * .34, baseO: .05 - k * .008, seed: Math.abs(hx) + k * 1.6 });
      }
    }
    // bare trees
    function tree(x: number, z: number, s = 1) {
      cyl(.11 * s, .18 * s, 2.8 * s, M(0x231b14, .98, 0, tex('wood', [1, 2], 61)), x, 1.4 * s, z, 7);
      const R2 = rnd(Math.round(x * 33 + z * 13 + 7));
      for (let k = 0; k < 5; k++) { const a = R2() * Math.PI * 2, len = (.65 + R2() * .75) * s; const br = new THREE.Mesh(new THREE.CylinderGeometry(.018 * s, .05 * s, len, 5), M(0x211a14, .98)); br.position.set(x + Math.cos(a) * len * .26, 2.5 * s + R2() * .45 * s + len * .3, z + Math.sin(a) * len * .26); br.rotation.z = Math.cos(a) * .55; br.rotation.x = Math.sin(a) * .55; scene.add(br); }
      // 夜色里的树冠：深绿团块，只在月光/窗灯边缘露一点轮廓
      const FM = M(0x1b281d, .98, 0, tex('cloth', [2, 2], 65));
      for (let k = 0; k < 10; k++) { const a = R2() * Math.PI * 2, rr = (.3 + R2() * .6) * s; const fol = new THREE.Mesh(new THREE.SphereGeometry((.28 + R2() * .22) * s, 9, 7), FM); fol.position.set(x + Math.cos(a) * rr, (2.95 + R2() * .75) * s, z + Math.sin(a) * rr); fol.scale.set(.9 + R2() * .35, .7 + R2() * .25, .9 + R2() * .3); fol.castShadow = true; scene.add(fol); }
    }
    tree(-4.6, .2, 1.0); tree(4.9, -1.0, .9); tree(-3.0, -5.2, 1.0);
    // well: stone ring, posts, little roof, bucket, rope
    const wellG = new THREE.Group(); wellG.position.set(0, 0, -1.15);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(.86, .92, .72, 28, 1, true), M(0x6e695f, .95, 0, tex('cobble', [3, 2], 71))); ring.position.y = .36; ring.castShadow = true; ring.receiveShadow = true; wellG.add(ring);
    const rimG = new THREE.Mesh(new THREE.TorusGeometry(.82, .12, 10, 32), M(0x777064, .92, 0, tex('cobble', [2, 1], 73))); rimG.rotation.x = Math.PI / 2; rimG.position.y = .74; rimG.castShadow = true; wellG.add(rimG);
    const water = new THREE.Mesh(new THREE.CircleGeometry(.72, 28), new THREE.MeshStandardMaterial({ color: 0x0b1418, roughness: .08, metalness: .5 })); water.rotation.x = -Math.PI / 2; water.position.y = .72; wellG.add(water);
    // 井沿压石、井台石板与青苔（原先只有一圈光滑圆筒）
    {
      const stA = M(0x777469, .93, 0, tex('cobble', [1, 1], 211)); const stB = M(0x66635a, .93, 0, tex('cobble', [1, 1], 213));
      for (let k = 0; k < 16; k++) { const a = k * Math.PI * 2 / 16; const st = new THREE.Mesh(new THREE.BoxGeometry(.42, .17, .23), k % 2 ? stA : stB); st.position.set(Math.cos(a) * .86, .78, Math.sin(a) * .86); st.rotation.y = -a - Math.PI / 2; st.castShadow = true; st.receiveShadow = true; wellG.add(st); }
      for (let k = 0; k < 7; k++) { const a = k * .83 + .3; const moss = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), M(k % 2 ? 0x3c4a32 : 0x4a5838, .97)); moss.position.set(Math.cos(a) * .88, .845, Math.sin(a) * .88); moss.scale.set(1.25, .25, .8); wellG.add(moss); }
      for (let k = 0; k < 12; k++) { const a = k * Math.PI * 2 / 12 + .14; const slab = new THREE.Mesh(new THREE.BoxGeometry(.72, .055, .44), k % 2 ? stA : stB); slab.position.set(Math.cos(a) * 1.28, .028, Math.sin(a) * 1.28); slab.rotation.y = -a - Math.PI / 2; slab.receiveShadow = true; wellG.add(slab); }
    }
    for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.13, 2.25, .13), darkWood); post.position.set(sx * .72, 1.55, 0); post.castShadow = true; wellG.add(post); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.9, .13, .15), darkWood); beam.position.set(0, 2.66, 0); beam.castShadow = true; wellG.add(beam);
    // 井亭小披檐：两片斜屋面 + 脊木，给井台一个完整轮廓
    {
      const wellRoofM = M(0x352a20, .96, 0, tex('roof', [2, 1], 87));
      for (const sz of [-1, 1]) { const rf = new THREE.Mesh(new THREE.BoxGeometry(2.42, .07, 1.02), wellRoofM); rf.position.set(0, 2.93, sz * .34); rf.rotation.x = sz * .58; rf.castShadow = true; rf.receiveShadow = true; wellG.add(rf); }
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 2.5, 8), darkWood); ridge.rotation.z = Math.PI / 2; ridge.position.set(0, 3.2, 0); ridge.castShadow = true; wellG.add(ridge);
    }
    // 辘轳：横轴、缠绳、摇把
    {
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.34, 12), darkWood); axle.rotation.z = Math.PI / 2; axle.position.set(0, 2.38, 0); axle.castShadow = true; wellG.add(axle);
      for (const ax of [-.2, -.07, .06, .19]) { const coil = new THREE.Mesh(new THREE.TorusGeometry(.1, .022, 7, 20), M(0x7b6547, .97)); coil.rotation.y = Math.PI / 2; coil.position.set(ax, 2.38, 0); wellG.add(coil); }
      const armCrank = new THREE.Mesh(new THREE.BoxGeometry(.045, .32, .045), darkWood); armCrank.position.set(.84, 2.22, 0); armCrank.castShadow = true; wellG.add(armCrank);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .22, 10), ironMat); grip.rotation.z = Math.PI / 2; grip.position.set(.94, 2.06, 0); grip.castShadow = true; wellG.add(grip);
    }
    box(.16, .24, .16, new THREE.MeshBasicMaterial({ color: 0xffc57a, transparent: true, opacity: .88 }), 0, 2.24, -1.15, 0, false, false);
    box(.2, .035, .2, ironMat, 0, 2.38, -1.15, 0, false); box(.2, .035, .2, ironMat, 0, 2.1, -1.15, 0, false);
    warm(0, 2.2, -1.02, 4.5, 7, 0xffb066); glow(0, 2.24, -1.1, 1.5, 0xffb066, .5);
    shadowSpot(0, 2.2, -1.02, 0xffb066, 25, .95);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.08, 6), M(0x6b5a40, .98)); rope.position.set(0, 1.84, 0); wellG.add(rope);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(.2, .16, .3, 14, 1, true), M(0x4a3524, .9, 0, tex('wood', [1, 1], 77))); bucket.position.set(0, 1.15, 0); bucket.castShadow = true; wellG.add(bucket);
    wellG.traverse((o: THREE.Object3D) => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.castShadow = true; mm.receiveShadow = true; } }); scene.add(wellG);
    contact(0, -1.15, 2.7, 2.7, .52);
    // lantern on post
    cyl(.05, .06, 2.3, darkWood, 2.15, 1.15, -.7, 8);
    cyl(.018, .018, .36, darkWood, 2.15, 2.28, -.7, 6);
    const lg = new THREE.Group(); lg.position.set(2.15, 2.05, -.7);
    box(.17, .26, .17, new THREE.MeshBasicMaterial({ color: 0xffc57a, transparent: true, opacity: .85 }), 2.15, 2.05, -.7, 0, false, false);
    box(.22, .04, .22, ironMat, 2.15, 2.2, -.7, 0, false); box(.22, .04, .22, ironMat, 2.15, 1.9, -.7, 0, false);
    warm(2.15, 2.05, -.6, 5, 8, 0xffb066); glow(2.15, 2.05, -.65, 1.7, 0xffb066, .55);
    shadowSpot(2.15, 2.05, -.72, 0xffb066, 28, 1.12);
    // fence along left/back, low stone wall right
    for (let k = 0; k < 9; k++) { const xx = -5.8 + k * .95; box(.09, .9, .09, darkWood, xx, .45, -4.0); }
    for (const yy of [.34, .64]) box(8.3, .06, .05, darkWood, -2.0, yy, -4.0);
    // small gate in the fence
    for (const sx of [-1, 1]) { box(.15, 1.95, .15, darkWood, -2.2 + sx * .72, .98, -4.02); const leaf = new THREE.Mesh(new THREE.BoxGeometry(.58, 1.35, .07), M(0x4a392a, .95, 0, tex('wood', [1, 2], 69))); leaf.position.set(-2.2 + sx * .32, .85, -4.02); leaf.castShadow = true; scene.add(leaf); }
    box(1.8, .12, .18, darkWood, -2.2, 2.02, -4.02);
    box(.55, .75, 4.4, M(0x4b463d, .96, 0, tex('cobble', [2, 3], 79)), 5.3, .37, -1.7);
    // 矮墙压顶石与爬藤
    for (let k = 0; k < 8; k++) box(.68, .075, .5, M(0x393a34, .95, 0, tex('cobble', [1, 1], 81)), 5.3, .79, -3.65 + k * .54, 0, false);
    for (let k = 0; k < 12; k++) { const ivy = new THREE.Mesh(new THREE.SphereGeometry(.16 + R() * .12, 8, 6), M(0x243021, .98)); ivy.position.set(5.02 + R() * .1, .55 + R() * .38, -3.5 + k * .32); ivy.scale.x = .5; scene.add(ivy); }
    // 晾衣绳：两根本桩、旧布衣
    for (const px of [-4.5, -2.28]) { cyl(.045, .055, 2.2, darkWood, px, 1.1, -4.86, 8); box(.12, .08, .12, darkWood, px, 2.2, -4.86, 0, false); }
    { const line = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, 2.28, 6), M(0x7b6a50, .95)); line.rotation.z = Math.PI / 2; line.position.set(-3.39, 2.12, -4.86); line.rotation.x = .04; scene.add(line); }
    for (const [cx, cw, col, ry] of [[-4.02, .46, 0x5b4a3b, .04], [-3.5, .4, 0xb9ae95, -.05], [-2.99, .5, 0x4b5158, .05], [-2.55, .36, 0x6d4b42, -.03]] as [number, number, number, number][]) {
      const cl = new THREE.Mesh(new THREE.BoxGeometry(cw, .6, .035), M(col, .98, 0, tex('cloth', [1, 2], 83))); cl.position.set(cx, 1.8, -4.85); cl.rotation.z = ry; cl.castShadow = true; scene.add(cl);
      box(.035, .11, .04, darkWood, cx - cw * .32, 2.1, -4.84, 0, false); box(.035, .11, .04, darkWood, cx + cw * .32, 2.1, -4.84, 0, false);
    }
    // 井台边的旧木凳与竹篮
    table(-3.55, -2.6, 1.25, .4, .44);
    box(1.25, .42, .06, darkWood, -3.55, .72, -2.84); for (const sx of [-1, 1]) box(.065, .78, .065, darkWood, -3.55 + sx * .58, .39, -2.84);
    cyl(.22, .18, .26, M(0x6f5a38, .96, 0, tex('cloth', [2, 1], 85)), -2.72, .13, -2.55, 18);
    const bh = new THREE.Mesh(new THREE.TorusGeometry(.2, .02, 8, 20, Math.PI), darkWood); bh.position.set(-2.72, .28, -2.55); scene.add(bh);
    for (let k = 0; k < 3; k++) { const bg = new THREE.Mesh(new THREE.SphereGeometry(.085, 10, 8), M(0x4f5d37, .95)); bg.position.set(-2.77 + k * .07, .28, -2.55 + (k % 2) * .04); scene.add(bg); }
    contact(-3.55, -2.6, 1.6, 1.05, .4);
    // 长凳上的马灯、井边的木桶、白漆椅、木箱与两只南瓜
    placeModel('lantern', { x: -3.2, y: .475, z: -2.62, ry: .22, target: [.17, .4, .14] });
    warm(-3.2, .98, -2.52, 4.6, 4.6, 0xffb066); glow(-3.2, .86, -2.58, .8, 0xffb066, .38);
    placeModel('bucket', { x: 1.04, z: -.42, ry: -.5, target: [.56, .34, .56] });
    contact(1.04, -.42, .86, .86, .42);
    placeModel('chair', { x: 1.98, z: -2.68, ry: -.35, target: [.64, 1.22, .66] });
    contact(1.98, -2.68, 1.0, 1.0, .38);
    placeModel('crate', { x: 2.78, z: -3.18, ry: .24, target: [.84, .45, .54] });
    contact(2.78, -3.18, 1.05, .85, .4);
    for (const [px, py, pz, pr] of [[2.58, .14, -2.7, .17], [2.78, .115, -2.58, .13], [2.46, .1, -2.84, .1]] as [number, number, number, number][]) {
      const pk = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 9), M(0xa55f31, .82)); pk.position.set(px, py, pz); pk.scale.y = .78; pk.castShadow = true; scene.add(pk);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.014, .022, .07, 6), M(0x4e4a2c, .9)); stem.position.set(px, py + pr * .72, pz); stem.rotation.z = .25; scene.add(stem);
    }
    // 篱笆边的柴垛
    {
      const logM = M(0x4b3a28, .96, 0, tex('wood', [1, 1], 223));
      const logAt = (lx: number, ly: number, lz: number, len = .56, r = .075) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .9, len, 8), logM); m.rotation.x = Math.PI / 2; m.position.set(lx, ly, lz); m.castShadow = true; scene.add(m); };
      logAt(-4.88, .075, -3.4); logAt(-4.72, .075, -3.42); logAt(-4.56, .075, -3.41);
      logAt(-4.8, .2, -3.41); logAt(-4.64, .2, -3.41); logAt(-4.72, .325, -3.41);
      contact(-4.72, -3.42, 1.05, .8, .38);
    }
    // 石板路上的几块大青石板（被雨水打湿的深色边缘）
    for (const [px, pz, rw, rd, ry] of [[-.25, 3.2, .86, .58, .12], [-.12, 2.25, .9, .6, -.08], [.25, 1.55, .82, .55, .16], [-.22, .72, .85, .58, -.1]] as [number, number, number, number, number][]) {
      box(rw, .045, rd, M(0x716b5b, .94, 0, tex('cobble', [1, 1], 225)), px, .028, pz, ry, false, true);
    }
    // 墙根与篱笆边的灌木、野花
    {
      const RB = rnd(919);
      for (const [bx, bz, bs] of [[4.32, -2.5, 1.0], [4.44, -1.15, .85], [-4.95, -3.15, .9], [3.72, -3.55, .82]] as [number, number, number][]) {
        for (let k = 0; k < 5; k++) {
          const a = RB() * Math.PI * 2, rr = RB() * .34 * bs;
          const leaf = new THREE.Mesh(new THREE.SphereGeometry((.22 + RB() * .14) * bs, 8, 6), M(k % 2 ? 0x253323 : 0x2c3a27, .98));
          leaf.position.set(bx + Math.cos(a) * rr, .2 + RB() * .24 * bs, bz + Math.sin(a) * rr); leaf.scale.set(1.1, .78 + RB() * .25, 1.0); leaf.castShadow = true; scene.add(leaf);
        }
        for (let k = 0; k < 3; k++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(.038, 7, 5), M([0xc4b58c, 0x9c5a46, 0xbba56f][k], .9)); fl.position.set(bx + (RB() - .5) * .55, .34 + RB() * .22, bz + (RB() - .5) * .45); scene.add(fl); }
      }
    }
    // 靠墙的旧自行车
    {
      const bike = new THREE.Group(); bike.position.set(3.85, 0, -4.8); bike.rotation.y = -.24;
      const tube = (a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b); const d = vb.clone().sub(va); const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 7), m); mesh.position.copy(va).add(vb).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); bike.add(mesh); };
      for (const wx of [-.55, .55]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(.31, .024, 8, 24), M(0x1a1917, .8)); wh.position.set(wx, .34, 0); bike.add(wh); const hub = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), brassMat); hub.position.set(wx, .34, 0); bike.add(hub); for (let k = 0; k < 4; k++) { const a = Math.PI * k / 4; const sp = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .58, 4), brassMat); sp.position.set(wx, .34, 0); sp.rotation.z = a; bike.add(sp); } }
      const fm = M(0x5c5f5a, .45, .6); tube([-.55, .34, 0], [-.08, .76, 0], .018, fm); tube([-.08, .76, 0], [.36, .78, 0], .018, fm); tube([.36, .78, 0], [.55, .34, 0], .018, fm); tube([-.08, .76, 0], [.12, .34, 0], .018, fm); tube([.12, .34, 0], [.55, .34, 0], .018, fm); tube([.36, .78, 0], [.12, .34, 0], .018, fm);
      tube([.36, .78, 0], [.4, .96, 0], .018, fm); const hb = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .38, 7), fm); hb.rotation.x = Math.PI / 2; hb.position.set(.4, .98, 0); bike.add(hb);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(.24, .055, .14), M(0x2a2018, .9)); seat.position.set(-.13, .88, 0); bike.add(seat);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(.34, .025, .2), ironMat); rack.position.set(-.5, .72, 0); bike.add(rack);
      scene.add(bike);
    }
    // 水洼：雨后的石板路映着一点天光
    for (const [px, pz, rr] of [[.55, 2.35, .52], [-.5, 1.25, .34], [.38, 3.55, .42], [-1.35, 2.1, .28]] as [number, number, number][]) {
      const pd = new THREE.Mesh(new THREE.CircleGeometry(rr, 26), new THREE.MeshStandardMaterial({ color: 0x17242a, roughness: .06, metalness: .55, transparent: true, opacity: .68 })); pd.rotation.x = -Math.PI / 2; pd.position.set(px, .015, pz); pd.scale.y = .62; scene.add(pd);
      const rim = new THREE.Mesh(new THREE.RingGeometry(rr * .96, rr * 1.05, 26), new THREE.MeshBasicMaterial({ color: 0x8b9aa0, transparent: true, opacity: .16, side: THREE.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.set(px, .017, pz); rim.scale.y = .62; scene.add(rim);
    }
    // 低处薄雾：几片很大的、透明的柔光
    for (const [mx, my, mz, ms, mo] of [[-2.2, .75, -3.2, 7.5, .05], [2.6, .6, -2.5, 6.4, .045], [0, .8, -5.0, 8.5, .07]] as [number, number, number, number, number][]) {
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fb0bd, transparent: true, opacity: mo, depthWrite: false })); mist.position.set(mx, my, mz); mist.scale.set(ms, ms * .32, 1); scene.add(mist);
    }
    // grass tufts
    for (let k = 0; k < 40; k++) { const xx = -6 + R() * 12, zz = -3.5 + R() * 6; if (Math.abs(xx) < 1.3 || (xx < -2 && zz < -3)) continue; const g = new THREE.Mesh(new THREE.ConeGeometry(.06, .3 + R() * .3, 4), M(0x25301f, .98)); g.position.set(xx, .16, zz); g.rotation.y = R() * 3; scene.add(g); }
    dust(80, [-5, 5], [.2, 3.5], [-3.5, 4.0], 0xd9e0d8, .16);
    warm(1.45, 1.75, -2.15, 5.0, 5.6, 0xffc68a);
    warm(-1.05, 1.5, .15, 4.2, 5.4, 0xffc68a);
    startX = 0; startY = 1.66; startZ = 4.25; yaw = 0; pitch = -.04; camMinX = -3.6; camMaxX = 3.6; camMinZ = -0.15; camMaxZ = 5.2;
    // rain-like slow moving fog sheets? keep clean.
    void moon;
  }

  function buildGarage() {
    shell(8.2, 7.0, 3.25, M(0x4d463d, .95, 0, tex('brick', [4, 2], 83)), M(0x3c3832, .9, 0, tex('cobble', [6, 5], 87)), M(0x221d18, .92));
    wainscot(8.2, 7.0, -3.5, 1.12, M(0x3f3d37, .95, 0, tex('plaster', [5, 1], 171)), M(0x555048, .72, .15), false);
    cornice(8.2, 7.0, 3.25);
    ceilingBeams(8.2, 7.0, 3.25, 4);
    // 右墙高处的一扇小窗：让月光/天光落进车库，也打破大片砖墙
    windowAt(4.08, 2.22, -1.45, .95, .58, -Math.PI / 2, 0x9fb8d0);
    // garage door at back
    const gd = new THREE.Group(); gd.position.set(0, 0, -3.48);
    box(3.7, 2.65, .12, M(0x3b3f3c, .6, .35), 0, 1.36, -3.48);
    for (let k = 0; k < 6; k++) box(3.72, .045, .14, M(0x242826, .6, .4), 0, .32 + k * .44, -3.41, 0, false);
    box(3.95, .18, .22, darkWood, 0, 2.78, -3.36); for (const sx of [-1, 1]) box(.18, 2.8, .22, darkWood, sx * 1.95, 1.4, -3.36);
    // 卷帘门的把手、铰链与门缝透进来的光
    box(.42, .07, .08, ironMat, 0, 1.15, -3.36); const gapGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.55, .1), new THREE.MeshBasicMaterial({ color: 0xffc37a, transparent: true, opacity: .18 })); gapGlow.position.set(0, .12, -3.4); scene.add(gapGlow);
    scene.add(gd);
    // covered car
    const car = new THREE.Group(); car.position.set(.35, 0, -1.05); car.rotation.y = .06;
    const bodyM = M(0x24332e, .45, .5); const body = new THREE.Mesh(new THREE.BoxGeometry(2.75, .56, 1.12), bodyM); body.position.y = .63; body.castShadow = true; car.add(body);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(.75, .2, 1.04), bodyM); hood.position.set(-1.48, .47, 0); hood.castShadow = true; car.add(hood);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, .62, .98), bodyM); cab.position.set(.22, 1.08, 0); cab.castShadow = true; car.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.24, .1, 1.0), M(0x141918, .5, .3)); roof.position.set(.22, 1.4, 0); car.add(roof);
    // 车窗、车门缝、把手、后视镜
    const glass = M(0x28363d, .16, .55);
    for (const sz of [-1, 1]) {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(.45, .3, .025), M(0x101312, .55, .35)); fr.position.set(-.04, 1.15, sz * .492); car.add(fr);
      const win = new THREE.Mesh(new THREE.BoxGeometry(.39, .24, .03), glass); win.position.set(-.04, 1.15, sz * .5); car.add(win);
      const fr2 = new THREE.Mesh(new THREE.BoxGeometry(.34, .28, .025), M(0x101312, .55, .35)); fr2.position.set(.55, 1.15, sz * .492); car.add(fr2);
      const win2 = new THREE.Mesh(new THREE.BoxGeometry(.28, .22, .03), glass); win2.position.set(.55, 1.15, sz * .5); car.add(win2);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(.012, .46, .02), M(0x0d0f0e, .6, .3)); seam.position.set(.21, 1.0, sz * .512); car.add(seam);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(.11, .025, .03), brassMat); handle.position.set(.1, 1.01, sz * .52); car.add(handle);
      const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .18, 6), ironMat); mirrorArm.rotation.z = Math.PI / 2; mirrorArm.position.set(-.32, 1.23, sz * .58); car.add(mirrorArm);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(.05, .12, .14), M(0x262c2e, .3, .6)); mirror.position.set(-.42, 1.24, sz * .63); car.add(mirror);
    }
    // 前挡风玻璃、雨刷、引擎盖饰条与车标
    {
      const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(.05, .44, .92), M(0x101312, .55, .35)); wsFrame.position.set(-.445, 1.16, 0); wsFrame.castShadow = true; car.add(wsFrame);
      const ws = new THREE.Mesh(new THREE.BoxGeometry(.026, .34, .8), glass); ws.position.set(-.475, 1.16, 0); car.add(ws);
      for (const sz of [-1, 1]) { const wiper = new THREE.Mesh(new THREE.BoxGeometry(.016, .3, .018), M(0x0c0d0d, .7, .2)); wiper.position.set(-.497, 1.1, sz * .2); wiper.rotation.x = sz * .42; wiper.rotation.z = -.2; car.add(wiper); }
      for (const sz of [-.17, .17]) { const trim = new THREE.Mesh(new THREE.BoxGeometry(.7, .014, .028), M(0x6e6a5f, .38, .72)); trim.position.set(-1.48, .577, sz); car.add(trim); }
      const emblem = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), brassMat); emblem.position.set(-1.72, .6, 0); emblem.scale.set(1, .6, 1); car.add(emblem);
    }
    // 车门上的“城关供销社”白字
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 110; const cx = c.getContext('2d')!; cx.clearRect(0, 0, 512, 110); cx.fillStyle = 'rgba(225,210,175,.82)'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = 'bold 62px KaiTi, STKaiti, serif'; cx.fillText('城关供销社', 256, 58); cx.font = '24px sans-serif'; cx.fillText('CARGO · 04', 256, 100);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const decal = new THREE.Mesh(new THREE.PlaneGeometry(.78, .17), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); decal.position.set(.05, 1.0, .516); car.add(decal);
    }
    // 前格栅、大灯、保险杠
    { const grilleBase = new THREE.Mesh(new THREE.BoxGeometry(.05, .28, .62), M(0x161918, .55, .45)); grilleBase.position.set(-1.885, .68, 0); car.add(grilleBase); }
    for (let k = 0; k < 5; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.03, .26, .035), M(0x6d6a5e, .4, .75)); bar.position.set(-1.915, .68, -.24 + k * .12); car.add(bar); }
    for (const sz of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .07, 20), brassMat); rim.rotation.z = Math.PI / 2; rim.position.set(-1.9, .69, sz * .41); car.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(.082, 20), new THREE.MeshBasicMaterial({ color: 0xffe1a8 })); lens.rotation.y = -Math.PI / 2; lens.position.set(-1.938, .69, sz * .41); car.add(lens);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), M(0x7d211a, .4, .2, undefined, 0x5a120e, .5)); tail.position.set(1.755, .76, sz * .43); tail.scale.x = .4; car.add(tail);
    }
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, 1.22), M(0x3b3d39, .42, .7)); bumper.position.set(-1.96, .42, 0); car.add(bumper);
    const bumperR = new THREE.Mesh(new THREE.BoxGeometry(.08, .1, 1.18), M(0x3b3d39, .42, .7)); bumperR.position.set(1.78, .42, 0); car.add(bumperR);
    // 车身腰线、踏板、轮眉与挡泥板
    for (const sz of [-1, 1]) {
      const trim2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, .04, .022), M(0x737065, .4, .68)); trim2.position.set(.02, .8, sz * .568); car.add(trim2);
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.0, .05, .15), M(0x343734, .55, .55)); step.position.set(.12, .27, sz * .585); step.castShadow = true; car.add(step);
      for (const wx of [-.85, .85]) { const arch = new THREE.Mesh(new THREE.TorusGeometry(.35, .052, 8, 18, Math.PI), bodyM); arch.position.set(wx, .34, sz * .588); arch.castShadow = true; car.add(arch); }
      const flap = new THREE.Mesh(new THREE.BoxGeometry(.055, .26, .2), M(0x11110f, .92)); flap.position.set(1.2, .17, sz * .56); car.add(flap);
    }
    // 油箱与排气管
    {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(.115, .115, .6, 14), M(0x2b2e2a, .5, .5)); tank.rotation.z = Math.PI / 2; tank.position.set(-.06, .25, -.57); tank.castShadow = true; car.add(tank);
      for (const ax of [-.22, .1]) { const belt = new THREE.Mesh(new THREE.TorusGeometry(.117, .012, 6, 16), ironMat); belt.rotation.y = Math.PI / 2; belt.position.set(ax, .25, -.57); car.add(belt); }
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 1.05, 10), M(0x5a554a, .42, .7)); pipe.rotation.z = Math.PI / 2; pipe.position.set(1.28, .19, .38); car.add(pipe);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .12, 10), ironMat); tip.rotation.z = Math.PI / 2; tip.position.set(1.86, .19, .38); car.add(tip);
    }
    // 前后车牌
    {
      const c = document.createElement('canvas'); c.width = 256; c.height = 84; const cx = c.getContext('2d')!;
      cx.fillStyle = '#d6cfb2'; cx.fillRect(0, 0, 256, 84); cx.strokeStyle = '#2a2823'; cx.lineWidth = 7; cx.strokeRect(5, 5, 246, 74);
      cx.fillStyle = '#26241f'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = 'bold 42px KaiTi, STKaiti, serif'; cx.fillText('城关 04', 128, 44);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pm = new THREE.MeshBasicMaterial({ map: t });
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(.34, .11), pm); fp.rotation.y = -Math.PI / 2; fp.position.set(-1.972, .53, .22); car.add(fp);
      const rp = new THREE.Mesh(new THREE.PlaneGeometry(.34, .11), pm); rp.rotation.y = Math.PI / 2; rp.position.set(1.799, .56, .26); car.add(rp);
    }
    // 后车斗木板与尾门
    for (const sz of [-1, 1]) { for (let k = 0; k < 3; k++) { const slat = new THREE.Mesh(new THREE.BoxGeometry(.86, .115, .04), darkWood); slat.position.set(1.29, 1.0 + k * .14, sz * .56); slat.castShadow = true; car.add(slat); } const post = new THREE.Mesh(new THREE.BoxGeometry(.055, .44, .055), darkWood); post.position.set(.86, 1.1, sz * .56); car.add(post); }
    for (let k = 0; k < 3; k++) { const slat = new THREE.Mesh(new THREE.BoxGeometry(.04, .115, 1.1), darkWood); slat.position.set(1.72, 1.0 + k * .14, 0); car.add(slat); }
    const bed = new THREE.Mesh(new THREE.BoxGeometry(.86, .05, 1.06), M(0x3e3526, .92, 0, tex('plank', [2, 1], 91))); bed.position.set(1.29, .93, 0); car.add(bed);
    const truckTyres: THREE.Mesh[] = [];
    for (const [wx, wz] of [[-.85, -.55], [-.85, .55], [.85, -.55], [.85, .55]] as [number, number][]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(.31, .31, .18, 20), M(0x0f0e0c, .9)); wh.rotation.x = Math.PI / 2; wh.position.set(wx, .34, wz); wh.castShadow = true; car.add(wh); truckTyres.push(wh);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .19, 14), brassMat); hub.rotation.x = Math.PI / 2; hub.position.set(wx, .34, wz); car.add(hub);
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; const bolt = new THREE.Mesh(new THREE.SphereGeometry(.017, 7, 5), M(0x8b8474, .45, .65)); bolt.position.set(wx + Math.cos(a) * .085, .34 + Math.sin(a) * .085, wz + Math.sign(wz) * .1); car.add(bolt); }
    }
    // 四只旧轮胎替换程序化黑圆柱；再在车斗里放一只木箱
    for (const [wx, wz] of [[-.85, -.55], [-.85, .55], [.85, -.55], [.85, .55]] as [number, number][]) {
      placeModel('tyre', { x: wx, y: .34, z: wz, target: [.64, .64, .21], parent: car, hide: truckTyres });
    }
    placeModel('crate', { x: 1.24, y: .955, z: .02, ry: .06, target: [.74, .4, .62], parent: car });
    // straw in car bed / rear
    const straw = new THREE.Group(); const RS = rnd(311);
    for (let k = 0; k < 24; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.004, .006, .16 + RS() * .18, 4), M(0x4c3d25, .98)); st.position.set(1.25 + (RS() - .5) * .5, .95 + RS() * .04, (RS() - .5) * .5); st.rotation.set(RS() * 2, RS() * 3, Math.PI / 2 + (RS() - .5) * .5); straw.add(st); }
    scene.add(straw); scene.add(car);
    contact(.35, -1.05, 3.35, 1.95, .56);
    // workbench left + 工具板
    const oldBench = table(-2.85, -1.3, 1.6, .72, .86);
    placeModel('table', { x: -2.85, z: -1.3, target: [1.6, .895, .72], hide: [oldBench] });
    contact(-2.85, -1.3, 2.05, 1.05, .44);
    box(.42, .26, .26, ironMat, -3.1, 1.0, -1.35); box(.16, .16, .38, ironMat, -2.7, .99, -1.25); cyl(.05, .06, .36, darkWood, -3.2, 1.18, -1.2, 8);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, .82, .045), M(0x3c2e22, .95, 0, tex('wood', [2, 1], 93))); board.position.set(-2.78, 1.63, -2.97); board.castShadow = true; scene.add(board);
    box(2.08, .07, .075, darkWood, -2.78, 2.06, -2.96, 0, true); box(2.08, .07, .075, darkWood, -2.78, 1.2, -2.96, 0, true);
    // 锯、锤、扳手、钳子：挂在工具板上
    { const blade = new THREE.Mesh(new THREE.BoxGeometry(.58, .15, .022), M(0x8c8b81, .34, .7)); blade.position.set(-3.06, 1.83, -2.9); blade.rotation.z = .1; blade.castShadow = true; scene.add(blade); const hd = new THREE.Mesh(new THREE.BoxGeometry(.22, .13, .04), darkWood); hd.position.set(-2.72, 1.86, -2.9); hd.rotation.z = .1; scene.add(hd); }
    cyl(.02, .024, .46, darkWood, -2.42, 1.74, -2.9, 8).rotation.z = .06;
    box(.19, .075, .055, ironMat, -2.4, 1.98, -2.9, .06);
    { const wr = new THREE.Mesh(new THREE.BoxGeometry(.055, .4, .028), M(0x8b8a80, .36, .7)); wr.position.set(-2.14, 1.72, -2.9); wr.rotation.z = -.08; wr.castShadow = true; scene.add(wr); const ring = new THREE.Mesh(new THREE.TorusGeometry(.06, .018, 8, 16), M(0x8b8a80, .36, .7)); ring.position.set(-2.13, 1.94, -2.9); scene.add(ring); }
    for (const sx of [-1, 1]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(.03, .3, .02), M(0x3e403d, .4, .7)); pl.position.set(-3.46 + sx * .035, 1.55, -2.9); pl.rotation.z = sx * .16; scene.add(pl); }
    // 工具板右侧新挂的撬棍
    placeModel('crowbar', { x: -1.96, y: 1.62, z: -2.9, rot: [0, 0, .42], target: [.05, .58, .14] });
    // 工作台上的马灯、零件盘与抹布
    placeModel('lantern', { x: -2.68, y: .895, z: -1.55, ry: .25, target: [.17, .4, .14] });
    warm(-2.65, 1.32, -1.45, 4.8, 4.4, 0xffb066); glow(-2.65, 1.22, -1.5, .8, 0xffb066, .4);
    box(.32, .04, .22, M(0x25241f, .55, .35), -2.36, .918, -1.47); box(.29, .012, .19, M(0x181713, .7, .2), -2.36, .943, -1.47, 0, false);
    for (const [bx, bz] of [[-2.45, -1.52], [-2.38, -1.44], [-2.31, -1.5], [-2.42, -1.41], [-2.34, -1.38]] as [number, number][]) { const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .018, 8), M(0x8c8370, .42, .62)); bolt.position.set(bx, .955, bz); scene.add(bolt); }
    const rag = new THREE.Mesh(new THREE.BoxGeometry(.34, .014, .24), M(0x8a7b64, .98, 0, tex('cloth', [2, 1], 177))); rag.position.set(-2.73, .904, -1.08); rag.rotation.y = .24; rag.castShadow = true; scene.add(rag);
    // 油桶、货架、轮胎、木箱
    for (const [dx, dz, col] of [[-1.92, -2.9, 0x445348], [-1.34, -2.96, 0x51402f]] as [number, number, number][]) {
      cyl(.28, .28, .84, M(col, .6, .35), dx, .43, dz, 20); for (const yy of [.16, .5, .76]) { const rr = new THREE.Mesh(new THREE.TorusGeometry(.285, .018, 8, 22), M(0x2c302b, .45, .55)); rr.rotation.x = Math.PI / 2; rr.position.set(dx, yy, dz); scene.add(rr); }
      cyl(.05, .05, .03, brassMat, dx + .13, .86, dz, 10);
    }
    contact(-1.63, -2.93, 1.4, .9, .42);
    for (const yy of [.32, .86, 1.4]) box(1.85, .06, .44, darkWood, 3.3, yy, -2.76);
    for (const sx of [-1, 1]) box(.075, 1.72, .44, darkWood, 3.3 + sx * .93, .86, -2.76);
    for (let k = 0; k < 5; k++) { cyl(.09, .1, .22, M([0x3d4b43, 0x5a4632, 0x824a2f, 0x353a3d, 0x4b4a3e][k], .6, .25), 2.55 + k * .27, .46, -2.76, 16); cyl(.095, .095, .018, brassMat, 2.55 + k * .27, .58, -2.76, 16); }
    box(.46, .3, .42, M(0x5a4630, .9, 0, tex('wood', [1, 1], 95)), 3.36, 1.07, -2.76); box(.5, .04, .46, darkWood, 3.36, 1.23, -2.76);
    for (let k = 0; k < 3; k++) { const can = new THREE.Mesh(new THREE.TorusGeometry(.11, .035, 8, 18), M(0x2a2d2a, .7, .2)); can.position.set(2.65 + k * .22, 1.56, -2.76); can.rotation.x = Math.PI / 2; scene.add(can); }
    contact(3.3, -2.76, 2.15, .95, .38);
    // 旧轮胎堆换成写实轮胎：两只立放，另有一只斜靠在墙边
    const oldTyreStack: THREE.Mesh[] = [];
    for (let k = 0; k < 3; k++) { const ty = new THREE.Mesh(new THREE.TorusGeometry(.34 - k * .02, .12, 10, 24), M(0x12110f, .9)); ty.position.set(2.85, .16 + k * .24, -.15 + k * .1); ty.rotation.x = Math.PI / 2; ty.castShadow = true; scene.add(ty); oldTyreStack.push(ty); }
    placeModel('tyre', { x: 2.72, z: -.13, ry: .42, target: [.64, .64, .2], hide: oldTyreStack });
    placeModel('tyre', { x: 3.06, z: .02, ry: -.18, target: [.64, .64, .2], hide: oldTyreStack });
    placeModel('tyre', { x: 2.08, z: -3.03, rot: [-.16, .24, 0], target: [.63, .63, .2] });
    contact(2.88, -.05, .98, .68, .42); contact(2.08, -3.02, .92, .62, .38);
    // 木箱换成写实木箱；手推车靠在左墙
    const oldCrateA = box(.75, .6, .75, woodMat, 3.05, .3, .75); const oldCrateB = box(.7, .5, .7, woodMat, 2.2, .25, 1.15, .3);
    placeModel('crate', { x: 3.05, z: .72, ry: .08, target: [.86, .46, .58], hide: [oldCrateA] });
    placeModel('crate', { x: 2.18, z: 1.14, ry: .38, target: [.74, .4, .5], hide: [oldCrateB] });
    contact(3.05, .72, 1.1, .9, .42); contact(2.18, 1.14, .95, .85, .4);
    placeModel('truck', { x: -2.36, z: -.38, ry: .42, target: [.62, 1.44, .72] });
    contact(-2.36, -.38, .95, .95, .42);
    // 地面油渍与轮迹（低透明度接触阴影兼作油污）
    contact(-1.12, -1.08, 1.65, 1.0, .52); contact(-2.08, .55, .95, .85, .4); contact(1.85, .76, 1.0, .8, .34);
    // 靠墙的铁锹与麻绳
    cyl(.025, .03, 1.75, darkWood, 3.98, .88, .2, 8).rotation.z = -.06;
    const spade = new THREE.Mesh(new THREE.BoxGeometry(.05, .34, .23), M(0x444641, .5, .55)); spade.position.set(4.02, .08, .18); spade.rotation.x = .12; scene.add(spade);
    for (let k = 0; k < 4; k++) { const coil = new THREE.Mesh(new THREE.TorusGeometry(.14 - k * .018, .024, 8, 20), M(0x6d5b3e, .95)); coil.position.set(-3.95, 1.55, -1.65 + k * .035); coil.rotation.y = Math.PI / 2; scene.add(coil); }
    // 后墙上的红旗/标语与日历
    wallBanner(-2.92, 2.46, -3.445, 1.72, .34, '安全行车');
    frameArt(3.35, 2.28, -3.445, .38, .48, 'calendar', 8);
    warm(-2.95, 1.95, -2.15, 7.0, 4.8, 0xffb066);
    // oil cans + pail
    cyl(.14, .16, .34, M(0x3f4a42, .55, .4), -2.2, .17, .55, 16); cyl(.13, .1, .28, M(0x41382b, .7), -1.75, .14, .72, 16);
    contact(-1.97, .64, 1.0, .85, .38);
    // hanging bulb + shadows
    cyl(.012, .012, 1.1, ironMat, -.55, 2.62, -.3, 6);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffd69a })); bulb.position.set(-.55, 2.06, -.3); scene.add(bulb);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.34, .24, 18, 1, true), M(0x23201b, .7, .2)); shade.position.set(-.55, 2.2, -.3); scene.add(shade);
    warm(-.55, 2.0, -.32, 9.5, 9, 0xffb066); glow(-.55, 2.04, -.3, 1.5, 0xffb066, .55);
    shadowSpot(-.55, 2.04, -.32, 0xffb066, 40, 1.06);
    // 补光：让卡车、右侧货架与左侧工作台都能看清
    warm(1.85, 2.15, -1.35, 8.0, 7.2, 0xffd2a6);
    warm(-.15, 2.2, 1.6, 7.5, 7.2, 0xffd2a6);
    // shafts / dust
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .035, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); shaft.position.set(-.55, 1.05, -.3); scene.add(shaft);
    dust(80, [-3.4, 3.4], [.2, 2.6], [-2.8, 2.2], 0xffd69a, .28);
    startX = -.2; startY = 1.64; startZ = 2.55; yaw = 0; pitch = -.025; camMinX = -3.1; camMaxX = 3.1; camMinZ = -1.5; camMaxZ = 2.9;
  }

  // 选景
  if (env === 'living') buildLiving();
  else if (env === 'study') buildStudy();
  else if (env === 'kitchen') buildKitchen();
  else if (env === 'garden') buildGarden();
  else buildGarage();

  let talkPortrait: THREE.Mesh | null = null;
  if (isTalk && opts.figure) {
    // 问话：书房书桌；人物改为「3D 场景内嵌 2D 立绘」——一张透明 PNG 平面立在桌后，
    // 受 3D 相机的透视/景深与桌面遮挡约束，房间、灯光、桌面道具保持 3D。
    const fid = opts.figure.id ?? '';
    const standing = fid === 'zhou';
    // 立绘槽（1024×1536，2:3，透明底）：坐姿 1.28m 高、站姿 1.44m 高；底部自然藏到 3D 桌面后。
    const layout = standing
      ? { x: -.42, z: -1.66, bottom: .36, height: 1.44 }
      : { x: 0, z: -1.70, bottom: .33, height: 1.42 };
    const portraitMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .03, depthWrite: false, toneMapped: false, color: 0xfff0dc, side: THREE.DoubleSide });
    const portrait = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), portraitMat);
    portrait.name = 'fx-portrait';
    portrait.position.set(layout.x, layout.bottom + layout.height / 2, layout.z);
    portrait.scale.set(layout.height * 2 / 3, layout.height, 1);
    portrait.renderOrder = 2;
    portrait.userData.baseY = portrait.position.y;
    portrait.visible = false;
    scene.add(portrait);
    talkPortrait = portrait;
    const applyPortrait = (tx: THREE.Texture): void => {
      if (disposed) { tx.dispose(); return; }
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.minFilter = THREE.LinearFilter; tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = false;
      const iw = (tx.image as any)?.naturalWidth || (tx.image as any)?.width || 1024;
      const ih = (tx.image as any)?.naturalHeight || (tx.image as any)?.height || 1536;
      portrait.scale.set(layout.height * (iw / ih), layout.height, 1);
      tx.needsUpdate = true;
      portraitMat.map = tx; portraitMat.needsUpdate = true; portrait.visible = true;
    };
    const missingPortrait = (): THREE.Texture => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 768;
      const x = c.getContext('2d')!; x.clearRect(0, 0, 512, 768);
      x.fillStyle = 'rgba(30,23,17,.84)'; x.fillRect(36, 250, 440, 270);
      x.fillStyle = '#ead7b4'; x.textAlign = 'center'; x.font = '600 34px sans-serif'; x.fillText('立绘待补', 256, 346);
      x.font = '24px sans-serif'; x.fillStyle = '#c8b28c'; x.fillText(opts.figure!.name + ' · ' + opts.figure!.role, 256, 398);
      x.font = '20px sans-serif'; x.fillStyle = '#9d8a6f'; x.fillText('assets/portraits/' + (fid || 'id') + '.png', 256, 440);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    let portraitDone = false;
    const tryPortrait = (i: number): void => {
      if (portraitDone) return;
      // 普通浏览器 file:// 下 WebGL 不允许上传 file:// 图片纹理（会 taint）；Electron / http / WebView 正常。
      if (location.protocol === 'file:' && !/Electron/i.test(navigator.userAgent)) {
        portraitDone = true; applyPortrait(missingPortrait()); return;
      }
      const exts = ['png', 'webp', 'jpg'];
      if (!fid || i >= exts.length) { portraitDone = true; applyPortrait(missingPortrait()); return; }
      // 用不带 crossOrigin 的 <img> 载入：file:// 普通浏览器 / Electron / Android WebView 都能读；
      // （THREE.TextureLoader 默认会加 crossOrigin=anonymous，在 file:// 下会被 CORS 拦截。）
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (portraitDone) return;
        portraitDone = true;
        const tx = new THREE.Texture(img);
        tx.needsUpdate = true;
        applyPortrait(tx);
      };
      img.onerror = () => tryPortrait(i + 1);
      img.src = `assets/portraits/${fid}.${exts[i]}`;
    };
    tryPortrait(0);
    // 桌上给问话人留一只茶杯；人物两手搁在桌沿
    cyl(.062, .048, .08, M(0xd9cba9, .55), -.6, .845, -.72, 16); cyl(.1, .1, .012, M(0x2a2018, .6), -.6, .8, -.72, 20);
    cyl(.034, .034, .008, M(0x241b14, .55), -.6, .889, -.72, 16);
    // 每个人的桌面上都摆着一点与他身份有关的东西。
    {
      const py = .83, PX = .24, PZ = -.58, who = opts.figure.id ?? '';
      const sheet = (x: number, z: number, w = .21, d = .29, ry = .06, col = 0xdcd0b6) => { box(w, .007, d, M(col, .95), x, py, z, ry, false, false); };
      const pencil = (x: number, z: number, ry = .3, col = 0x8f3a2c) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .24, 6), M(col, .6)); p.rotation.x = Math.PI / 2; p.rotation.z = ry; p.position.set(x, py + .02, z); scene.add(p); };
      const ledger = (x: number, z: number, w = .27, d = .2, col = 0x4a3a2b, ry = .1) => { box(w, .038, d, M(col, .9, 0, tex('cloth', [2, 1], 101)), x, py + .025, z, ry); box(w * .92, .022, d * .9, paperMat, x, py + .052, z, ry, false, false); pencil(x + .15, z - .03, .6); };
      const cupPen = (x: number, z: number, col = 0x8f3a2c) => pencil(x, z, .25, col);
      if (who === 'lin') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.046, .009, 8, 18), brassMat); ring.rotation.x = Math.PI / 2; ring.position.set(PX, py + .014, PZ); scene.add(ring);
        for (let k = 0; k < 3; k++) { const key = new THREE.Mesh(new THREE.BoxGeometry(.018, .01, .11), brassMat); key.position.set(PX + .02 + k * .035, py + .016, PZ + .055); key.rotation.y = .35 + k * .55; scene.add(key); const tooth = new THREE.Mesh(new THREE.BoxGeometry(.032, .008, .022), brassMat); tooth.position.set(PX + .02 + k * .035 + Math.sin(.35 + k * .55) * .035, py + .016, PZ + .09); tooth.rotation.y = .35 + k * .55; scene.add(tooth); }
        box(.2, .016, .15, M(0x4c3a2c, .98, 0, tex('cloth', [1, 1], 103)), PX - .15, py + .012, PZ - .07, -.22);
        box(.14, .015, .1, M(0x6b5a45, .96, 0, tex('cloth', [1, 1], 105)), PX - .19, py + .018, PZ + .11, .18);
      } else if (who === 'zhou') {
        sheet(PX, PZ, .2, .28, .1, 0xe6dcc8); box(.11, .008, .05, M(0xa3332a, .9), PX - .02, py + .01, PZ + .03, .1, false, false); pencil(PX + .18, PZ - .07, .5);
      } else if (who === 'xu') {
        sheet(PX, PZ, .2, .13, -.12, 0xd6c8aa); sheet(PX + .02, PZ + .02, .2, .13, .14, 0xe0d4b9); pencil(PX + .18, PZ - .1, .7);
      } else if (who === 'shen') {
        ledger(PX, PZ, .24, .18, 0x5c3e32, -.08); pencil(PX + .16, PZ - .13, .2, 0x2b2420);
      } else if (who === 'bai') {
        sheet(PX, PZ, .22, .14, .08, 0xcabf9e); sheet(PX + .02, PZ + .02, .22, .14, -.06, 0xd6c9a7); sheet(PX + .01, PZ + .035, .22, .14, .02, 0xdccfb0); pencil(PX + .18, PZ - .11, .4);
      } else if (who === 'song') {
        cyl(.04, .046, .12, M(0x4d3826, .35, .1), PX, py + .065, PZ, 16); cyl(.031, .031, .03, M(0xc8bca2, .75), PX, py + .14, PZ, 14); box(.15, .045, .09, M(0x35342d, .55, .4), PX + .19, py + .028, PZ - .07, .24); pencil(PX - .17, PZ + .05, .8);
      } else if (who === 'cheng') {
        const reel = new THREE.Mesh(new THREE.TorusGeometry(.085, .02, 8, 22), M(0x2b2c2b, .45, .55)); reel.rotation.x = Math.PI / 2 + .12; reel.position.set(PX, py + .045, PZ); scene.add(reel);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(.083, .083, .045, 22), M(0x252625, .5, .5)); can.position.set(PX, py + .025, PZ); scene.add(can);
        cyl(.027, .027, .012, M(0xc8bca2, .75), PX, py + .062, PZ, 14);
      } else if (who === 'wan') {
        box(.21, .012, .125, M(0xcdbd9a, .95), PX, py + .008, PZ, .08); box(.21, .012, .12, M(0xd7c8a6, .95), PX + .02, py + .022, PZ - .01, -.07); box(.2, .012, .11, M(0xc2b18d, .95), PX - .01, py + .036, PZ + .01, .03);
        box(.23, .008, .012, M(0x6b4a2e, .95), PX, py + .048, PZ, .06, false, false); box(.012, .008, .17, M(0x6b4a2e, .95), PX, py + .049, PZ, .06, false, false); pencil(PX + .19, PZ - .11, .3, 0x2b2420);
      } else if (who === 'luo') {
        ledger(PX, PZ, .27, .2, 0x40372c, .12); pencil(PX + .17, PZ - .13, .65, 0x221c17);
      } else if (who === 'wen') {
        // 小药秤：立柱、横梁、两只铜盘
        cyl(.065, .075, .025, darkWood, PX, py + .015, PZ, 16); cyl(.014, .018, .28, brassMat, PX, py + .16, PZ, 10); box(.32, .016, .016, brassMat, PX, py + .28, PZ, .06);
        for (const sx of [-1, 1]) { cyl(.004, .004, .13, brassMat, PX + sx * .13, py + .215, PZ + .01, 6); const pan = new THREE.Mesh(new THREE.CylinderGeometry(.055, .045, .018, 16), brassMat); pan.position.set(PX + sx * .13, py + .15, PZ + .01); scene.add(pan); }
        sheet(PX + .23, PZ - .03, .16, .12, .3, 0xd6c7a3);
      } else if (who === 'hao') {
        sheet(PX, PZ, .26, .2, .05, 0xd4c6a7); for (let k = 0; k < 4; k++) box(.2, .006, .012, M(0x5d4b36, .9), PX, py + .01, PZ - .06 + k * .04, .05, false, false); pencil(PX + .19, PZ - .11, .35, 0xa3332a);
      } else if (who === 'zhu') {
        box(.19, .028, .13, M(0x7b3a2f, .85), PX, py + .02, PZ, .08); box(.17, .018, .11, paperMat, PX, py + .045, PZ, .08, false, false); cyl(.036, .036, .045, M(0xd8c9a6, .85), PX + .17, py + .03, PZ - .08, 14);
      } else if (who === 'liu') {
        box(.22, .05, .16, M(0x9a9382, .97, 0, tex('cloth', [2, 1], 107)), PX, py + .035, PZ, .18); box(.21, .012, .15, M(0x847b68, .97, 0, tex('cloth', [2, 1], 109)), PX, py + .065, PZ, -.08);
        for (const sx of [-1, 1]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.012, .008, .15), M(0x9aa0a0, .35, .75)); bl.position.set(PX + .2 + sx * .025, py + .018, PZ - .05); bl.rotation.y = sx * .22; scene.add(bl); const rg = new THREE.Mesh(new THREE.TorusGeometry(.026, .007, 6, 14), brassMat); rg.rotation.x = Math.PI / 2; rg.position.set(PX + .2 + sx * .032, py + .018, PZ + .05); scene.add(rg); }
      } else if (who === 'han') {
        ledger(PX, PZ, .24, .18, 0x3f5548, -.06); pencil(PX + .16, PZ - .13, .35, 0x9a2e24);
      } else if (who === 'jia') {
        cyl(.13, .1, .075, M(0xd3c5a4, .82), PX, py + .04, PZ, 20);
        for (let k = 0; k < 4; k++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(.052, 9, 7), M(k % 2 ? 0x566b3d : 0x3f5632, .94)); leaf.position.set(PX - .06 + k * .045, py + .085 + (k % 2) * .015, PZ + (k % 2 ? .025 : -.02)); scene.add(leaf); }
        box(.18, .016, .13, M(0x796751, .97, 0, tex('cloth', [1, 1], 111)), PX - .2, py + .01, PZ + .02, .2);
      } else if (who === 'shao') {
        ledger(PX, PZ, .25, .18, 0x333c44, .08); pencil(PX + .16, PZ - .13, .55);
        for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(.05, .008, .32), M(0xc8bca2, .9)); st.position.set(PX + .18, py + .012 + k * .01, PZ + .02); st.rotation.y = .08; scene.add(st); }
      } else if (who === 'luo2') {
        const cushion = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), M(0x8d3c31, .96)); cushion.position.set(PX, py + .045, PZ); cushion.scale.y = .7; scene.add(cushion);
        const tape = new THREE.Mesh(new THREE.TorusGeometry(.095, .016, 8, 22), M(0xd9c79f, .95)); tape.rotation.x = Math.PI / 2 + .1; tape.position.set(PX + .04, py + .02, PZ + .02); scene.add(tape);
        for (const sx of [-1, 1]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.012, .008, .17), M(0x9aa0a0, .35, .75)); bl.position.set(PX - .21 + sx * .025, py + .018, PZ - .04); bl.rotation.y = sx * .2; scene.add(bl); const rg = new THREE.Mesh(new THREE.TorusGeometry(.027, .007, 6, 14), brassMat); rg.rotation.x = Math.PI / 2; rg.position.set(PX - .21 + sx * .032, py + .018, PZ + .055); scene.add(rg); }
      } else if (who === 'han2') {
        box(.26, .09, .16, M(0x8d6a40, .92, 0, tex('wood', [1, 1], 113)), PX, py + .045, PZ, .16);
        box(.21, .035, .13, M(0x6f5030, .92, 0, tex('wood', [1, 1], 115)), PX + .02, py + .108, PZ + .01, .16);
        cyl(.022, .026, .2, darkWood, PX + .19, py + .04, PZ - .05, 8).rotation.z = 1.2;
        const chisel = new THREE.Mesh(new THREE.BoxGeometry(.02, .012, .19), M(0x9a9a90, .35, .75)); chisel.position.set(PX + .2, py + .014, PZ - .06); chisel.rotation.y = .5; scene.add(chisel);
      } else {
        sheet(PX, PZ, .2, .27, .08); pencil(PX + .17, PZ - .09, .45);
      }
    }
    warm(1.45, 2.05, 0.3, 6.5, 4.8, 0xffc07a);
    glow(1.45, 2.05, 0.3, .8, 0xffb066, .3);
    const rim = new THREE.DirectionalLight(0x92a9c2, .85); rim.position.set(2.5, 3, 3); scene.add(rim);
    const fill = new THREE.PointLight(0xffd2a6, 6.5, 6.5, 2); fill.position.set(-.55, 1.65, .95); scene.add(fill);
    // 桌面端对话面板在右侧，把机位略向右移，让人物落在左侧可见的三维空间里。
    const wide = container.clientWidth > 700;
    startX = wide ? .74 : .3;
    startY = 1.4;
    startZ = wide ? .48 : .62;
    yaw = wide ? .012 : 0;
    pitch = -.005;
  }

  // ---------------------------------------------------------------- Fieldlight 3D 通用渲染核心（vendored v0.7.0）
  // 画布、相机尺寸、rAF 循环、三档画质、Bloom/UE4 调色、曝光门控、整帧统计与 WebGL 上下文丢失/恢复
  // 全部交给本地 FieldlightRenderer；游戏保留自己的五间房场景、2D 立绘、3D 实体与 F 键逻辑。
  let engine: FieldlightRenderer | null = null;
  let removeFrameTask: (() => void) | null = null;
  let contextNotice: HTMLElement | null = null;
  let renderDebug: Record<string, unknown> | null = null;
  const overlayHost = roomEl ?? container.closest<HTMLElement>('.fx-talk') ?? container;

  function syncRenderUi(): void {
    if (!engine) return;
    const cv = engine.domElement;
    if (cv) {
      cv.classList.add('fx-canvas');
      cv.setAttribute('aria-label', isTalk ? '第一人称 3D 问话' : '第一人称 3D 现场');
    }
    // UE4 预设的着色器暗角激活时隐藏 CSS 暗角，避免双重压暗；直渲/fieldlight 预设保留 CSS 暗角。
    overlayHost.classList.toggle('fx-shader-vignette', engine.usesShaderVignette);
  }
  function showContextNotice(show: boolean): void {
    if (!contextNotice) {
      contextNotice = document.createElement('div');
      contextNotice.className = 'fx-render-notice';
      contextNotice.setAttribute('role', 'status');
      contextNotice.setAttribute('aria-live', 'polite');
      contextNotice.textContent = '图形上下文中断，正在恢复…';
      overlayHost.appendChild(contextNotice);
    }
    contextNotice.hidden = !show;
  }
  /** 运行时切换画质档时同步阴影贴图预算（low 512 / medium·high 1024），下一次渲染自动重建阴影图。 */
  function applyShadowBudget(size: number): void {
    for (const light of shadowLights) {
      const sh = (light as THREE.Light & { shadow?: THREE.LightShadow }).shadow;
      if (!sh) continue;
      if (sh.mapSize.x !== size || sh.mapSize.y !== size) {
        sh.mapSize.set(size, size);
        if (sh.map) { try { sh.map.dispose(); } catch { /* ignore */ } sh.map = null; }
      }
    }
  }
  try {
    engine = new FieldlightRenderer({
      container,
      quality: qualityTier,
      visual: visualPreset,
      canvasLabel: isTalk ? '第一人称 3D 问话' : '第一人称 3D 现场',
      canvasFocusable: true,
      callbacks: {
        onResize: () => { syncRenderUi(); if (contextNotice && !engine?.isContextLost) contextNotice.hidden = true; },
        onQualityChange: (change) => {
          if (change.shadowMapSizeChanged) applyShadowBudget(change.profile.shadowMapSize);
          syncRenderUi();
        },
        onVisualChange: () => syncRenderUi(),
        onContextLost: () => {
          locked = false;
          try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
          roomEl?.classList.remove('fx-aim-locked');
          centerAim();
          showContextNotice(true);
        },
        onContextRestored: () => {
          showContextNotice(false);
          centerAim();
          // 引擎随后重建画布；onResize 会补 fx-canvas 类，这里再兜底一次。
          window.setTimeout(() => { if (!disposed) syncRenderUi(); }, 0);
        },
      },
    });
    if (!engine.initialize() || !engine.start()) {
      try { engine.dispose(); } catch { /* ignore */ }
      engine = null;
      throw new Error('FieldlightRenderer: WebGL2 初始化失败');
    }
  } catch (err) {
    engine = null;
    container.innerHTML = '';
    throw err;
  }
  // 引擎画质档的自适应兜底：仅在未显式指定 ?quality= 时启用；真 GPU 上通常保持 high，
  // 软件渲染/低端显卡上按实测帧率 high → medium → low 逐级下降，避免把交互拖到不可用。
  const qualityPinned = renderQuery.has('quality') || renderQuery.has('q');
  let autoQualityDone = qualityPinned;
  let autoQualityNext = performance.now() + 2800;
  let autoQualityDrops = 0;
  function watchAutoQuality(): void {
    if (autoQualityDone || !engine) return;
    const now = performance.now(); if (now < autoQualityNext) return;
    const st = engine.getStats();
    if (!st || st.fps == null) { autoQualityNext = now + 700; return; }
    if (st.quality === 'high' && st.fps < 24) {
      engine.setQuality('medium'); autoQualityDrops++; autoQualityNext = now + 2800;
    } else if (st.quality === 'medium' && st.fps < 20) {
      engine.setQuality('low'); autoQualityDrops++; autoQualityNext = now + 2800;
    } else {
      autoQualityDone = true;
    }
  }
  renderDebug = {
    version: ENGINE_VERSION,
    engineVersion: ENGINE_VERSION,
    quality: () => engine?.quality ?? qualityTier,
    visual: () => engine?.visual ?? visualPreset,
    qualityProfile: () => engine?.qualityProfile ?? QUALITY_PROFILES[qualityTier],
    stats: () => engine?.getStats() ?? null,
    setQuality: (tier: QualityTier) => { autoQualityDone = true; engine?.setQuality(tier); return engine?.quality ?? qualityTier; },
    setVisual: (preset: VisualPresetId) => { engine?.setVisual(preset); return engine?.visual ?? visualPreset; },
    loseContext: () => engine?.loseContext() ?? false,
    restoreContext: () => engine?.restoreContext() ?? false,
    contextLost: () => engine?.isContextLost ?? false,
    usesShaderVignette: () => engine?.usesShaderVignette ?? false,
    autoQuality: () => ({ pinned: qualityPinned, done: autoQualityDone, drops: autoQualityDrops }),
    shadowMaps: () => shadowLights.map((light) => { const sh = (light as any).shadow; return sh ? [sh.mapSize.x, sh.mapSize.y] : null; }),
  };
  (window as any).__v2Render = renderDebug;
  syncRenderUi();

  // ---------------------------------------------------------------- 3D 交互实体（调查模式）
  // 每间房的可交互物都是真正的 3D 实体：不可见碰撞盒用于准心射线命中，金色菱形+圆环立在世界里，
  // 瞄准时出现 3D 括号框与“F”提示；不再使用浮在屏幕上的热点按钮。
  const LOCK_ENABLED = !coarsePointer && !/[?&]test=1(?:&|$)/.test(location.search);
  let crosshairEl: HTMLElement | null = null;
  let interactEl: HTMLButtonElement | null = null;
  let pointerAX = .5, pointerAY = .5, pointerSet = false;
  let lastModalOpen = !!window.__v2FieldModalOpen?.();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function makeBrackets(size: [number, number, number]): { geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial } {
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
    const len = Math.min(.24, Math.min(size[0], size[1], size[2]) * .34);
    const pts: number[] = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * hx, y = sy * hy, z = sz * hz;
      pts.push(x, y, z, x - sx * len, y, z);
      pts.push(x, y, z, x, y - sy * len, z);
      pts.push(x, y, z, x, y, z - sz * len);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffd58e, transparent: true, opacity: .86, depthTest: false, depthWrite: false });
    return { geo, mat };
  }

  function paintInteraction(): void {
    const modal = !!window.__v2FieldModalOpen?.();
    const rt = (!modal && !isTalk) ? focusedEntity : null;
    if (!rt || !interactEl) {
      if (interactEl) interactEl.hidden = true;
      crosshairEl?.classList.remove('on');
      for (const e of entities) e.frame.visible = false;
      return;
    }
    const done = rt.done;
    const word = rt.def.kind === 'look' ? (done ? '再看' : '看') : (done ? '再查' : '查');
    const b = interactEl.querySelector('b'), sm = interactEl.querySelector('small'), kbd = interactEl.querySelector('kbd'), ic = interactEl.querySelector('.fx-int-ic');
    if (b) b.textContent = `${word} · ${rt.def.label}`;
    if (sm) sm.textContent = done ? (rt.def.kind === 'look' ? '已看过' : '已盘查') : (rt.def.kind === 'look' ? '不花时间' : '花 1 小时');
    if (kbd) kbd.textContent = coarsePointer ? '点' : 'F';
    if (ic) ic.textContent = rt.def.icon;
    interactEl.hidden = false; interactEl.dataset.kind = rt.def.kind;
    interactEl.classList.toggle('done', done);
    crosshairEl?.classList.add('on');
    for (const e of entities) e.frame.visible = e === rt;
  }

  function applyEntityState(): void {
    for (const e of entities) {
      const done = e.def.kind === 'look' ? state.looked : state.surveyed;
      e.done = done;
      e.marker.traverse((o: THREE.Object3D) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (m && m.color) m.color.setHex(done ? 0xa8c7b1 : 0xffd08a);
      });
      e.frameMat.color.setHex(done ? 0xa8c7b1 : 0xffd58e);
    }
    paintInteraction();
  }

  function updateFocus(): void {
    if (isTalk || !entities.length) return;
    if (window.__v2FieldModalOpen?.()) { if (focusedEntity) { focusedEntity = null; paintInteraction(); } return; }
    let nx = 0, ny = 0;
    if (!locked && !coarsePointer && pointerSet) {
      const r = container.getBoundingClientRect();
      nx = pointerAX * 2 - 1; ny = -(pointerAY * 2 - 1);
    }
    ndc.set(nx, ny); raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(colliders, false)[0];
    const rt = hit ? (hit.object.userData.rt as EntityRuntime) : null;
    if (rt !== focusedEntity) { focusedEntity = rt; paintInteraction(); }
  }

  function triggerEntity(rt: EntityRuntime | null): void {
    if (!rt || isTalk || window.__v2FieldModalOpen?.()) return;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
    if (rt.def.kind === 'look') opts.onLook?.(); else opts.onSurvey?.();
  }

  if (!isTalk && opts.state) {
    crosshairEl = container.querySelector<HTMLElement>('.fx-crosshair') || roomEl?.querySelector<HTMLElement>('.fx-crosshair') || null;
    interactEl = roomEl?.querySelector<HTMLButtonElement>('.fx-interact') || null;
    if (interactEl) {
      interactEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      interactEl.addEventListener('click', (ev) => { ev.stopPropagation(); triggerEntity(focusedEntity); });
    }
    for (const def of ENTITY_DEFS[env] ?? []) {
      const rt = { def, done: false } as EntityRuntime;
      // 碰撞盒：只参与射线检测，不渲染（真正的 3D 实体体积）
      const collider = new THREE.Mesh(new THREE.BoxGeometry(def.size[0], def.size[1], def.size[2]), new THREE.MeshBasicMaterial({ visible: false }));
      collider.position.set(def.center[0], def.center[1], def.center[2]);
      collider.userData.rt = rt; collider.name = 'fx-entity-hit-' + def.kind;
      scene.add(collider); colliders.push(collider); rt.collider = collider;
      // 3D 金色标记：菱形 + 圆环（会呼吸/旋转；完成后转青绿）
      const marker = new THREE.Group(); marker.position.set(def.mark[0], def.mark[1], def.mark[2]);
      const dm = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .95, depthWrite: false });
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(.05, 0), dm); diamond.scale.set(.78, 1.28, .78); marker.add(diamond);
      const rm = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .6, depthWrite: false });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.095, .006, 6, 30), rm); marker.add(halo);
      marker.renderOrder = 4; marker.userData.rt = rt; marker.name = 'fx-entity-mark-' + def.kind;
      scene.add(marker); rt.marker = marker;
      // 3D 瞄准括号框
      const bk = makeBrackets(def.size);
      const frame = new THREE.LineSegments(bk.geo, bk.mat);
      frame.position.set(def.center[0], def.center[1], def.center[2]); frame.visible = false; frame.renderOrder = 200; frame.frustumCulled = false;
      scene.add(frame); rt.frame = frame; rt.frameMat = bk.mat;
      entities.push(rt);
    }
    applyEntityState();
    // 只读调试/自动化接口：测试脚本用它取得 3D 标记的屏幕坐标与当前准心命中。
    {
      (window as any).__v2Aim = {
        entities: entities.map((e) => ({ kind: e.def.kind, label: e.def.label })),
        screen(kind: string) {
          const rt = entities.find((e) => e.def.kind === kind); if (!rt) return null;
          const v = rt.marker.position.clone().project(camera); const r = container.getBoundingClientRect();
          return { x: r.left + (v.x * .5 + .5) * r.width, y: r.top + (-v.y * .5 + .5) * r.height };
        },
        focused: () => focusedEntity?.def.kind ?? null,
        crosshair: () => { if (!crosshairEl) return null; const r = crosshairEl.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
        state: () => ({ ...state }),
        locked: () => document.pointerLockElement === engine?.domElement,
        renderInfo: () => engine?.getStats() ?? null,
        quality: () => engine?.quality ?? qualityTier,
        visual: () => engine?.visual ?? visualPreset,
      };
    }
  }

  // 相机控制
  let camX = startX, camZ = startZ, camY = startY;
  yaw = startYaw; pitch = startPitch;
  camera.position.set(camX, camY, camZ);
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  function applyCamera() {
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
    camera.position.set(camX, camY + (mv.len > 0 ? Math.sin(performance.now() * .008) * .012 : 0), camZ);
  }

  // 鼠标：点击画面锁定指针 → 鼠标环顾（准心居中）；未锁定时准心跟随鼠标，也可拖拽环顾。
  let dragging = false, lastX = 0, lastY = 0;
  function setAimClient(cx: number, cy: number): void {
    // 用百分比而不是像素：桌面样式里有 zoom（body 1.2），像素会错位；百分比在各种缩放下都跟屏幕一致。
    const r = container.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return;
    pointerAX = Math.max(0, Math.min(1, (cx - r.left) / r.width));
    pointerAY = Math.max(0, Math.min(1, (cy - r.top) / r.height));
    pointerSet = true;
    if (roomEl) { roomEl.style.setProperty('--cx', (pointerAX * 100).toFixed(3) + '%'); roomEl.style.setProperty('--cy', (pointerAY * 100).toFixed(3) + '%'); }
  }
  function centerAim(): void {
    pointerAX = .5; pointerAY = .5; pointerSet = false;
    if (roomEl) { roomEl.style.setProperty('--cx', '50%'); roomEl.style.setProperty('--cy', '50%'); }
  }
  function onAimMove(ev: PointerEvent): void {
    if (isTalk || locked || ev.pointerType === 'touch') return;
    const r = container.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
    setAimClient(ev.clientX, ev.clientY);
  }
  function onLockMove(ev: MouseEvent): void {
    if (!locked || isTalk || window.__v2FieldModalOpen?.()) return;
    yaw -= (ev.movementX || 0) * .0024;
    pitch = Math.max(-.72, Math.min(.62, pitch - (ev.movementY || 0) * .0021));
  }
  function onLockChange(): void {
    locked = document.pointerLockElement === engine?.domElement;
    roomEl?.classList.toggle('fx-aim-locked', locked);
    centerAim();
  }
  function requestLock(): void {
    if (!LOCK_ENABLED || locked || isTalk || window.__v2FieldModalOpen?.()) return;
    const canvas = engine?.domElement; if (!canvas) return;
    try { const p = canvas.requestPointerLock?.(); if (p && typeof (p as any).catch === 'function') (p as any).catch(() => {}); } catch { /* 指针锁定不可用时自动走自由准心 + 拖拽 */ }
  }
  function down(ev: PointerEvent) {
    if (isTalk) return;
    if (ev.button !== 0) return;
    if (ev.target !== engine?.domElement) return;
    if (ev.pointerType !== 'touch') requestLock();
    dragging = true; lastX = ev.clientX; lastY = ev.clientY;
    try { engine?.domElement?.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
  }
  function pmove(ev: PointerEvent) {
    if (!dragging || locked) return;
    const dx = ev.clientX - lastX, dy = ev.clientY - lastY; lastX = ev.clientX; lastY = ev.clientY;
    yaw -= dx * .0042; pitch = Math.max(-.72, Math.min(.62, pitch - dy * .0035));
  }
  function up(ev: PointerEvent) { dragging = false; try { engine?.domElement?.releasePointerCapture(ev.pointerId); } catch { /* ignore */ } }
  // 事件挂在容器上而不是画布实例：WebGL 上下文恢复后 FieldlightRenderer 会重建新 canvas，输入无需重绑。
  container.addEventListener('pointerdown', down); container.addEventListener('pointermove', pmove); container.addEventListener('pointerup', up); container.addEventListener('pointercancel', up);
  window.addEventListener('pointermove', onAimMove);
  document.addEventListener('mousemove', onLockMove);
  document.addEventListener('pointerlockchange', onLockChange);

  // 移动（WASD / 方向键 / 触屏方向键） + F 交互
  const mv = { f: 0, b: 0, l: 0, r: 0, len: 0 };
  const keyMap: Record<string, keyof typeof mv> = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
  function onKey(ev: KeyboardEvent, down: boolean) {
    if (isTalk) return;
    const k = ev.key.toLowerCase();
    if (k === 'f') {
      if (down && !ev.repeat) { ev.preventDefault(); if (!window.__v2FieldModalOpen?.()) triggerEntity(focusedEntity); }
      return;
    }
    if (k === 'escape') {
      if (down && document.pointerLockElement === engine?.domElement) { try { document.exitPointerLock(); } catch { /* ignore */ } }
      return;
    }
    const field = keyMap[k]; if (!field) return;
    if (window.__v2FieldModalOpen?.()) return;
    ev.preventDefault(); (mv as any)[field] = down ? 1 : 0;
  }
  const kd = (ev: KeyboardEvent) => onKey(ev, true); const ku = (ev: KeyboardEvent) => onKey(ev, false);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  function tick(frame: RenderFrameInfo) {
    if (disposed) return;
    // 帧时钟、dt 钳制（≤.05s）、渲染与后期都由 FieldlightRenderer 统一驱动。
    const dt = frame.delta; const t = frame.elapsed;
    if (!isTalk) {
      const speed = 1.65 * dt;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const fwd = (mv.f - mv.b), side = (mv.r - mv.l);
      if (fwd || side) {
        camX += (-sin * fwd + cos * side) * speed; camZ += (-cos * fwd - sin * side) * speed;
        camX = Math.max(camMinX, Math.min(camMaxX, camX)); camZ = Math.max(camMinZ, Math.min(camMaxZ, camZ));
      }
      mv.len = Math.abs(fwd) + Math.abs(side);
    }
    applyCamera();
    if (isTalk && talkPortrait) {
      // 2D 立绘只做极轻微的呼吸起伏与摇摆，避免破坏平面透视；眨眼/口型不再模拟。
      talkPortrait.position.y = (talkPortrait.userData.baseY ?? talkPortrait.position.y) + Math.sin(t * 1.15) * .0028;
      talkPortrait.rotation.z = Math.sin(t * .42) * .0028;
    }
    for (const d of dustClouds) { d.p.rotation.y += dt * .014; d.p.position.y = Math.sin(t * .22 + d.seed) * .03; }
    for (const st of steams) { st.s.position.y = st.baseY + Math.sin(t * .72 + st.seed) * .09 + ((t * .16 + st.seed * .11) % .3) * .12; (st.s.material as THREE.SpriteMaterial).opacity = st.baseO * (.65 + .35 * Math.sin(t * 1.05 + st.seed)); }
    for (const ch of clockHands) ch.m.rotation.z = ch.base - t * ch.speed;
    // lamp flicker
    warmLights.forEach((l, i) => { l.intensity *= 1; l.intensity = (l.userData.base ??= l.intensity) * (1 + Math.sin(t * (2.1 + i * .37) + i) * .025 + Math.sin(t * 9.3 + i * 2) * .012); });
    // 3D 交互实体：金色标记呼吸/旋转；准心射线命中；弹层开关时刷新提示
    if (!isTalk && entities.length) {
      const mo = !!window.__v2FieldModalOpen?.();
      if (mo !== lastModalOpen) { lastModalOpen = mo; paintInteraction(); }
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        e.marker.rotation.y += dt * (e.done ? .28 : .75);
        e.marker.position.y = e.def.mark[1] + Math.sin(t * 1.4 + i * 1.7) * .012;
        e.marker.scale.setScalar(e.done ? .86 : 1 + Math.sin(t * 1.8 + i) * .06);
        if (e.frame.visible) e.frameMat.opacity = .70 + .22 * Math.sin(t * 4.2);
      }
      updateFocus();
    }
    watchAutoQuality();
  }
  // 先给引擎接上视图与帧任务；循环已在 initialize/start 阶段启动（此时尚未 setView 的帧为空转）。
  engine.setView(scene, camera);
  removeFrameTask = engine.addFrameTask(tick);

  return {
    reset() { camX = startX; camZ = startZ; yaw = startYaw; pitch = startPitch; mv.f = mv.b = mv.l = mv.r = 0; mv.len = 0; centerAim(); applyCamera(); },
    dispose() {
      disposed = true;
      try { removeFrameTask?.(); } catch { /* ignore */ }
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('pointermove', onAimMove); document.removeEventListener('mousemove', onLockMove); document.removeEventListener('pointerlockchange', onLockChange);
      try { if (document.pointerLockElement === engine?.domElement) document.exitPointerLock(); } catch { /* ignore */ }
      roomEl?.classList.remove('fx-aim-locked');
      overlayHost.classList.remove('fx-shader-vignette');
      contextNotice?.remove(); contextNotice = null;
      container.removeEventListener('pointerdown', down); container.removeEventListener('pointermove', pmove); container.removeEventListener('pointerup', up); container.removeEventListener('pointercancel', up);
      try { engine?.dispose(); } catch { /* ignore */ }
      engine = null;
      if (renderDebug && (window as any).__v2Render === renderDebug) { try { delete (window as any).__v2Render; } catch { (window as any).__v2Render = undefined; } }
      // 程序化几何、克隆的模型材质与纹理都释放；房间每次进入都会重建。
      const seenMats = new Set<THREE.Material>();
      scene.traverse((o: THREE.Object3D) => {
        const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose();
        const raw = (o as any).material as THREE.Material | THREE.Material[] | undefined;
        for (const mm of raw ? (Array.isArray(raw) ? raw : [raw]) : []) {
          if (!mm || seenMats.has(mm)) continue; seenMats.add(mm);
          const t = mm as any;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'bumpMap', 'specularMap']) { const tx = t[key]; if (tx && typeof tx.dispose === 'function') { try { tx.dispose(); } catch { /* ignore */ } } }
          mm.dispose();
        }
      });
      container.innerHTML = '';
    },
    setState(s) { state = s; applyEntityState(); updateFocus(); },
  };
}

/** 2D 后退兜底：无 WebGL 时用画布上叠按钮，仍能完成调查与问话。 */
export function createFallbackView(container: HTMLElement, opts: RoomOptions): RoomView {
  container.innerHTML = '';
  const wrap = document.createElement('div'); wrap.className = 'fx-fallback';
  wrap.innerHTML = `<div class="fx-fallback-art" style="background-image:url(assets/art3d/case-${opts.env === 'garden' ? 'well' : opts.env === 'garage' ? 'moved' : opts.env === 'study' ? 'two' : opts.env === 'kitchen' ? 'cabinet' : 'lastpage'}.png)"></div>
    <p class="fx-fallback-note">这台设备的图形能力不支持 3D 现场，已切回平面现场。调查与问话仍可继续。</p>
    ${opts.mode === 'talk' ? '' : `<div class="fx-fallback-actions"><button type="button" class="fx-fb-btn" data-fb="look">看门窗</button><button type="button" class="fx-fb-btn" data-fb="survey">开始盘查</button></div>`}`;
  container.appendChild(wrap);
  wrap.querySelector('[data-fb="look"]')?.addEventListener('click', () => opts.onLook?.());
  wrap.querySelector('[data-fb="survey"]')?.addEventListener('click', () => opts.onSurvey?.());
  return { dispose() { container.innerHTML = ''; }, setState() {}, reset() {} };
}

export function webglAvailable(): boolean {
  try { return supportsWebGL2(); } catch { return false; }
}
