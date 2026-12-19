import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const W = 1600, H = 600;
const SS = 2;
const RW = W * SS, RH = H * SS;
const params = new URLSearchParams(location.search);
const sceneId = params.get('scene') || 'well';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0d10, sceneId === 'well' || sceneId === 'menu' ? 0.035 : 0.022);
const camera = new THREE.PerspectiveCamera(42, W / H, 0.05, 90);
camera.position.set(2.2, 2.15, 7.4);
camera.lookAt(0, 1.2, 0);

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

function rnd(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

function noiseTexture(base, spread, size = 256, repeat = [4, 4], grain = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const r = rnd(71 + Math.round(base.length * 13));
  const bc = new THREE.Color(base);
  for (let i = 0; i < size * size; i++) {
    const n = (r() - 0.5) * spread;
    img.data[i * 4] = Math.max(0, Math.min(255, (bc.r * 255 + n) * grain));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, (bc.g * 255 + n) * grain));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, (bc.b * 255 + n) * grain));
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function woodTexture(base = '#4a3522', repeat = [2, 2]) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  const r = rnd(33);
  for (let i = 0; i < 220; i++) {
    ctx.strokeStyle = `rgba(${20 + r() * 30},${11 + r() * 20},${6 + r() * 12},${0.05 + r() * 0.19})`;
    ctx.lineWidth = 0.6 + r() * 2.2;
    ctx.beginPath();
    const y = r() * 512;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + (r() - 0.5) * 16, 330, y + (r() - 0.5) * 16, 512, y + (r() - 0.5) * 12);
    ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = 'rgba(10,6,3,.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(r() * 512, r() * 512, 10 + r() * 22, 3 + r() * 8, 0, 0, 6.28); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function stoneMat(hex = 0x71614b, noise = 26) {
  return new THREE.MeshStandardMaterial({ map: noiseTexture(hex, noise, 256, [2, 2]), roughness: 0.93, metalness: 0.02, color: 0xffffff });
}
function concreteMat(hex = 0x4b4a45) {
  return new THREE.MeshStandardMaterial({ map: noiseTexture(hex, 30, 256, [7, 7]), roughness: 0.9, metalness: 0.05 });
}
function darkMetal() { return new THREE.MeshStandardMaterial({ color: 0x1c1d1c, roughness: 0.48, metalness: 0.7 }); }
function paperMat() { return new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }); }

const PBR = {};
const PBR_IDS = ['cobblestone_floor_08', 'brown_mud_leaves_01', 'plastered_wall', 'wood_floor_worn', 'brown_planks_07', 'clay_roof_tiles_02', 'dark_wooden_planks', 'bark_willow'];
async function loadPBR() {
  const RES = { cobblestone_floor_08: '2k', brown_mud_leaves_01: '2k', plastered_wall: '2k', wood_floor_worn: '2k', brown_planks_07: '2k', clay_roof_tiles_02: '2k' };
  for (const id of PBR_IDS) {
    const r = RES[id] || '1k';
    const base = `/external/textures/${id}/${id}_`;
    try {
      const [map, nor, rough] = await Promise.all([
        texLoader.loadAsync(base + 'diff_' + r + '.jpg'),
        texLoader.loadAsync(base + 'nor_gl_' + r + '.jpg'),
        texLoader.loadAsync(base + 'rough_' + r + '.jpg'),
      ]);
      map.colorSpace = THREE.SRGBColorSpace;
      for (const t of [map, nor, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; }
      PBR[id] = { map, nor, rough };
    } catch (e) { console.warn('texture failed', id); }
  }
}
function cloneTex(src, repeat) {
  const t = src.clone(); t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function pbr(id, repeat = [2, 2], tint = 0xffffff, normalScale = 1, env = 0.8) {
  const src = PBR[id];
  if (!src) return new THREE.MeshStandardMaterial({ color: tint, roughness: .9, metalness: 0 });
  return new THREE.MeshStandardMaterial({
    map: cloneTex(src.map, repeat), normalMap: cloneTex(src.nor, repeat), roughnessMap: cloneTex(src.rough, repeat),
    normalScale: new THREE.Vector2(normalScale, normalScale), color: tint, roughness: 1, metalness: 0, envMapIntensity: env,
  });
}

function addMesh(mesh, cast = true, receive = true) {
  mesh.castShadow = cast; mesh.receiveShadow = receive; scene.add(mesh); return mesh;
}
function box(w, h, d, material, x, y, z, ry = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.rotation.y = ry;
  return addMesh(m, cast, true);
}
function cyl(rt, rb, h, material, x, y, z, rx = 0, rz = 0, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz;
  return addMesh(m);
}
function plane(w, d, material, x, y, z, rx = -Math.PI / 2, ry = 0, receive = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.y = ry;
  return addMesh(m, false, receive);
}

async function addModel(id, o = {}) {
  const gltf = await loader.loadAsync(`/external/models/${id}/${id}_1k.gltf`);
  const group = new THREE.Group();
  group.add(gltf.scene);
  group.rotation.y = o.ry || 0;
  group.rotation.x = o.rx || 0;
  group.rotation.z = o.rz || 0;
  group.scale.setScalar(o.scale ?? 1);
  group.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(group);
  const mid = bb.getCenter(new THREE.Vector3());
  group.position.x += (o.x ?? 0) - mid.x;
  group.position.z += (o.z ?? 0) - mid.z;
  group.position.y += (o.y ?? 0) - bb.min.y;
  scene.add(group);
  gltf.scene.traverse(m => {
    if (m.isMesh) {
      m.castShadow = true; m.receiveShadow = true;
      if (m.material) {
        m.material.envMapIntensity = o.env ?? 0.85;
        if ('roughness' in m.material && o.rough !== undefined) m.material.roughness = o.rough;
      }
    }
  });
  return group;
}

let glowTex;
function getGlowTex() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,235,190,1)');
  gr.addColorStop(.22, 'rgba(255,190,110,.8)');
  gr.addColorStop(.55, 'rgba(255,140,60,.25)');
  gr.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
function glow(x, y, z, size, color = 0xffb060, opacity = 0.75) {
  const mat = new THREE.SpriteMaterial({ map: getGlowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(mat); s.position.set(x, y, z); s.scale.set(size, size, 1); scene.add(s); return s;
}
function warmLight(x, y, z, intensity = 22, distance = 8, color = 0xffa35c) {
  const l = new THREE.PointLight(color, intensity, distance, 2);
  l.position.set(x, y, z); l.castShadow = false; scene.add(l); return l;
}
function moonLight(x = -4, y = 7, z = -5, intensity = 2.1) {
  const l = new THREE.DirectionalLight(0xbcd2ea, intensity);
  l.position.set(x, y, z); l.castShadow = true;
  l.shadow.mapSize.set(4096, 4096);
  l.shadow.camera.left = -8; l.shadow.camera.right = 8; l.shadow.camera.top = 8; l.shadow.camera.bottom = -6;
  l.shadow.camera.near = 0.5; l.shadow.camera.far = 26;
  l.shadow.bias = -0.0005; l.shadow.normalBias = 0.025;
  scene.add(l); l.target.position.set(0, 1, 0); scene.add(l.target);
  return l;
}

function nightWindowTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#101b25'); sky.addColorStop(.55, '#26333a'); sky.addColorStop(1, '#5b4934');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#e3d2a8'; g.beginPath(); g.arc(350, 84, 34, 0, 6.3); g.fill();
  const r = rnd(9);
  for (let i = 0; i < 48; i++) {
    const x = i < 24 ? r() * 250 : 250 + r() * 262;
    const h = 90 + r() * 180;
    g.fillStyle = `rgb(${17 + r() * 15},${19 + r() * 14},${18 + r() * 13})`;
    g.fillRect(x, 384 - h, 35 + r() * 70, h);
    for (let k = 0; k < 5; k++) {
      if (r() > 0.35) { g.fillStyle = r() > 0.5 ? 'rgba(224,156,76,.8)' : 'rgba(90,110,110,.55)'; g.fillRect(x + 8 + r() * 60, 384 - h + 16 + r() * (h - 40), 7 + r() * 6, 9 + r() * 8); }
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function stars(count = 260) {
  const r = rnd(42); const pos = [];
  for (let i = 0; i < count; i++) pos.push((r() - .5) * 28, 1.8 + r() * 10, -8 - r() * 13);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xe2d8bd, size: .085, transparent: true, opacity: .85, depthWrite: false, fog: false });
  scene.add(new THREE.Points(geo, mat));
}

function house(x, z, w, h, d, lit = true, rot = 0) {
  const wall = pbr('brown_planks_07', [2.5, 2.2], 0x9b8868, 1.25, .45);
  const plaster = pbr('plastered_wall', [2.5, 1.8], 0x9b8f78, 1.1, .4);
  const roof = pbr('clay_roof_tiles_02', [3.2, 2.4], 0x81735f, 1.4, .45);
  const beam = pbr('dark_wooden_planks', [2, 1], 0x6f5a40, 1.2, .5);
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rot;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  // lower stone plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + .16, .42, d + .16), plaster);
  plinth.position.y = .21; plinth.castShadow = true; plinth.receiveShadow = true; g.add(plinth);
  // eaves / lintel
  const eave = new THREE.Mesh(new THREE.BoxGeometry(w + .58, .14, d + .58), beam);
  eave.position.y = h + .02; eave.castShadow = true; g.add(eave);
  // hipped tile roof
  const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .93, 1.12, 4), roof);
  rf.position.y = h + .58; rf.rotation.y = Math.PI / 4; rf.scale.z = d / w; rf.castShadow = true; rf.receiveShadow = true; g.add(rf);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(.12, .14, d * .58), beam);
  ridge.position.y = h + 1.12; ridge.castShadow = true; g.add(ridge);
  // small chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(.34, .85, .34), plaster);
  chim.position.set(w * .26, h + .9, -d * .18); chim.castShadow = true; g.add(chim);
  // timber corner posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.14, h, .14), beam);
    post.position.set(sx * (w / 2 - .02), h / 2, sz * (d / 2 - .02)); post.castShadow = true; g.add(post);
  }
  // door
  const door = new THREE.Mesh(new THREE.BoxGeometry(.58, 1.32, .08), beam);
  door.position.set(w * .26, .68, d / 2 + .03); g.add(door);
  // windows
  const winMat = new THREE.MeshBasicMaterial({ color: 0xe6b36d });
  const winPositions = [[-w * .23, h * .58], [w * .04, h * .58]];
  for (const [wx, wy] of winPositions) {
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(.46, .58), lit ? winMat : new THREE.MeshBasicMaterial({ color: 0x1c2228 }));
    wm.position.set(wx, wy, d / 2 + .045); g.add(wm);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(.58, .7, .07), beam); fr.position.set(wx, wy, d / 2 + .005); g.add(fr);
    for (const dx of [-.1, .1]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.035, .58, .035), beam); bar.position.set(wx + dx, wy, d / 2 + .075); g.add(bar); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(.46, .035, .035), beam); bar.position.set(wx, wy, d / 2 + .075); g.add(bar);
  }
  if (lit) {
    const glowL = new THREE.PointLight(0xffb166, 2.0, 4.2, 2); glowL.position.set(-w * .23, h * .58, d / 2 + .32); g.add(glowL);
  }
  scene.add(g); return g;
}

function tree(x, z, h = 4.2) {
  const bark = pbr('bark_willow', [1, 3], 0x6d5d45, 1.3, .35);
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const r = rnd(19 + Math.round(Math.abs(x) * 10));
  function seg(a, b, r1, r2) {
    const dir = b.clone().sub(a); const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 7), bark);
    m.position.copy(a).add(b).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  function grow(a, dir, len, rad, depth) {
    const b = a.clone().add(dir.clone().multiplyScalar(len));
    seg(a, b, rad, rad * .66);
    if (depth <= 0) return;
    const n = depth > 2 ? 2 : 2;
    for (let i = 0; i < n; i++) {
      const nd = dir.clone().add(new THREE.Vector3((r() - .5) * 1.5, .08 + r() * .28, (r() - .5) * 1.5)).normalize();
      grow(b, nd, len * (.58 + r() * .14), rad * .62, depth - 1);
    }
  }
  const top = new THREE.Vector3((r() - .5) * .5, h * .44, (r() - .5) * .4);
  seg(new THREE.Vector3(0, 0, 0), top, h * .045, h * .028);
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Vector3((r() - .5) * 1.1, .8 + r() * .3, (r() - .5) * 1.1).normalize();
    grow(top, d, h * .3, h * .022, 2);
  }
  scene.add(g); return g;
}

function fence(x0, x1, z, h = 1.1) {
  const m = new THREE.MeshStandardMaterial({ map: woodTexture('#3a2c1c', [3, 1]), roughness: .95 });
  for (let x = x0; x <= x1; x += .68) {
    const p = box(.09, h, .09, m, x, h / 2, z, 0); p.castShadow = true;
  }
  box(x1 - x0 + .2, .08, .06, m, (x0 + x1) / 2, h * .35, z);
  box(x1 - x0 + .2, .08, .06, m, (x0 + x1) / 2, h * .72, z);
}

function cloth(x, y, z, w = .5, h = .8, color = 0x4d3c28) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 8), new THREE.MeshStandardMaterial({ color, roughness: .96, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.castShadow = true; scene.add(m);
  const pos = m.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 8) * .04);
  pos.needsUpdate = true; m.geometry.computeVertexNormals();
  return m;
}

async function envRig(envId, o = {}) {
  const hdr = await new RGBELoader().loadAsync(`/external/hdris/${envId}.hdr`);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr;
  scene.environmentIntensity = o.envIntensity ?? 0.45;
  if (o.background !== false) {
    scene.background = hdr;
    scene.backgroundBlurriness = o.blur ?? 0.85;
    scene.backgroundIntensity = o.bgIntensity ?? 0.6;
  } else {
    scene.background = new THREE.Color(o.bgColor ?? 0x07090b);
  }
}

function post() {
  const composer = new EffectComposer(renderer);
  composer.setSize(RW, RH);
  composer.addPass(new RenderPass(scene, camera));
  try {
    const gtao = new GTAOPass(scene, camera, RW, RH, undefined, { radius: .42, distanceExponent: 1.2, thickness: 1.6, samples: 16 }, { lumaPhi: 10, depthPhi: 10, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 16 });
    gtao.blendIntensity = .78;
    composer.addPass(gtao);
  } catch (e) { console.warn('GTAO skipped', e); }
  const bloom = new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.32, 0.72, 0.84);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.render();
}


function smokePuff(x, y, z, size, opacity) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(190,185,172,.65)'); gr.addColorStop(.45, 'rgba(120,120,115,.35)'); gr.addColorStop(1, 'rgba(80,80,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.SpriteMaterial({ map: tex, color: 0xa5a7a5, transparent: true, opacity, depthWrite: false, blending: THREE.NormalBlending });
  const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.set(size, size * .8, 1); scene.add(sp); return sp;
}

function dustMotes(count, xr, yr, zr, color = 0xd8bd90, opacity = .26, size = .022) {
  const r = rnd(91); const pos = [];
  for (let i = 0; i < count; i++) pos.push(xr[0] + r() * (xr[1] - xr[0]), yr[0] + r() * (yr[1] - yr[0]), zr[0] + r() * (zr[1] - zr[0]));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  scene.add(new THREE.Points(geo, mat));
}

function sparks(x, y, z, count = 36) {
  const r = rnd(93); const pos = [];
  for (let i = 0; i < count; i++) pos.push(x + (r() - .5) * 1.5, y + r() * 1.2, z + (r() - .5) * 1.5);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffa149, size: .026, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(geo, mat));
}

/* ---------------------------------------------------------------- well */
async function buildWell(menu = false) {
  await envRig('clarens_night_01', { envIntensity: 0.46, background: true, blur: 0.84, bgIntensity: 0.14 });
  scene.fog = new THREE.FogExp2(0x0c1319, 0.032);
  renderer.toneMappingExposure = 0.82;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(.62, 32, 20), new THREE.MeshBasicMaterial({ color: 0xe9dfc4 })); moon.position.set(-3.1, 4.75, -9.5); scene.add(moon);
  glow(-3.1, 4.75, -9.5, 4.6, 0xe9dfc4, .5);
  moonLight(-4, 8, -5, 2.9);
  scene.add(new THREE.HemisphereLight(0x8da3b8, 0x30251a, 0.5));
  const fill = new THREE.PointLight(0x9fb7d0, 12, 16, 2); fill.position.set(3.5, 3.6, 4.5); scene.add(fill);
  const soil = pbr('brown_mud_leaves_01', [12, 12], 0x8d7f67, 1.25, .35);
  plane(34, 34, soil, 0, 0, 0);
  // stone path
  const path = pbr('cobblestone_floor_08', [1.6, 6.2], 0xb09d7a, 1.35, .55);
  plane(2.1, 12, path, 0, .012, 3.8);
  // houses / tree / fence
  house(-4.6, -6.8, 3.0, 2.1, 2.6, true, .08);
  house(-1.0, -8.2, 3.6, 2.5, 2.8, false, -.04);
  house(4.4, -7.2, 3.4, 2.3, 2.8, true, -.08);
  house(8.2, -9.0, 3.2, 2.2, 2.4, false, -.1);
  tree(-6.2, -1.2, 5.4);
  tree(7.6, -6.8, 4.6);
  fence(-7.2, -3.4, -3.0, 1.15);
  fence(3.4, 7.0, -3.0, 1.15);
  // stone well
  const stone = pbr('plastered_wall', [.7, .7], 0x9a8970, 1.5, .45);
  const stoneDark = pbr('plastered_wall', [.7, .7], 0x6f6252, 1.5, .4);
  const r = rnd(7);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (row % 2) * .16;
      const rad = 1.14 + row * .035;
      const b = new THREE.Mesh(new THREE.BoxGeometry(.36 + r() * .05, .27, .26), r() > .4 ? stone : stoneDark);
      b.position.set(Math.cos(a) * rad, .16 + row * .275, Math.sin(a) * rad);
      b.rotation.y = -a + Math.PI / 2; b.rotation.z = (r() - .5) * .08; b.castShadow = true; b.receiveShadow = true; scene.add(b);
    }
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, .085, 12, 56), stone);
  rim.rotation.x = Math.PI / 2; rim.position.y = .96; rim.castShadow = true; scene.add(rim);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.04, 56), new THREE.MeshPhysicalMaterial({ color: 0x0c1d1c, roughness: .08, metalness: .3, envMapIntensity: 1.2 }));
  water.rotation.x = -Math.PI / 2; water.position.y = .71; scene.add(water);
  for (const [rad, y] of [[.34, .725], [.67, .72]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, .008, 6, 42), new THREE.MeshBasicMaterial({ color: 0xbaa77d, transparent: true, opacity: .32 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = y; scene.add(ring);
  }
  // timber frame
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#49331f', [2, 2]), roughness: .84 });
  const woodDark = new THREE.MeshStandardMaterial({ map: woodTexture('#2d2117', [2, 2]), roughness: .9 });
  cyl(.085, .105, 2.55, wood, -1.18, 1.95, 0, 0, 0, 12);
  cyl(.085, .105, 2.55, wood, 1.18, 1.95, 0, 0, 0, 12);
  cyl(.07, .07, 2.7, wood, 0, 3.17, 0, 0, Math.PI / 2, 12);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, .55, 4), pbr('clay_roof_tiles_02', [2.2, 1], 0x776b59, 1.3, .45));
  roof.position.set(0, 3.63, 0); roof.rotation.y = Math.PI / 4; roof.scale.z = .68; roof.castShadow = true; scene.add(roof);
  const roofRidge = new THREE.Mesh(new THREE.BoxGeometry(2.9, .11, .14), woodDark); roofRidge.position.set(0, 3.86, 0); roofRidge.castShadow = true; scene.add(roofRidge);
  // rope and bucket
  cyl(.014, .014, 1.65, new THREE.MeshStandardMaterial({ color: 0x9b8152, roughness: .95 }), 0, 2.12, .12, 0, 0, 8);
  await addModel('wooden_bucket_02', { x: 0, z: .14, y: 1.0, scale: 0.95, env: .8 });
  // lantern on post
  const postX = 2.3;
  cyl(.06, .075, 2.25, wood, postX, 1.12, .35);
  cyl(.035, .035, .8, wood, postX - .26, 2.23, .35, 0, Math.PI / 2, 8);
  await addModel('Lantern_01', { x: postX - .55, z: .35, y: 1.92, scale: 2.7, env: .7 });
  warmLight(postX - .55, 2.25, .35, 22, 7.5, 0xffa256);
  glow(postX - .55, 2.25, .36, 1.35, 0xffb066, .6);
  warmLight(-5.9, 1.3, -6.6, 3.5, 4.2, 0xffa25a);
  stars(180);
  if (menu) {
    camera.position.set(2.6, 2.35, 8.8); camera.lookAt(0, 1.25, 0); camera.fov = 40;
  } else {
    silhouette(-2.15, 1.1, 1.72, 0x0c0b09);
  smokePuff(-3.8, 4.25, -6.7, 1.7, .15); smokePuff(-3.35, 5.05, -6.8, 2.3, .11); smokePuff(-2.9, 5.95, -6.9, 2.9, .075);
  smokePuff(5.28, 4.1, -7.1, 1.5, .13); smokePuff(5.65, 4.85, -7.2, 2.0, .09); smokePuff(6.05, 5.65, -7.2, 2.5, .06);
  dustMotes(48, [-5, 5], [.7, 3.3], [-3.5, 3.2], 0xffd19a, .23, .02);
  camera.position.set(2.1, 2.05, 7.1); camera.lookAt(0, 1.15, 0); camera.fov = 41;
  }
  camera.updateProjectionMatrix();
}

/* -------------------------------------------------------------- moved */
function rain(count = 520) {
  const r = rnd(55); const pos = [];
  for (let i = 0; i < count; i++) {
    const x = (r() - .5) * 15, z = (r() - .5) * 12 - 1, y = r() * 7;
    pos.push(x, y, z, x - .06, y - .32, z + .02);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: 0xaab5b7, transparent: true, opacity: .22 });
  scene.add(new THREE.LineSegments(g, m));
}

function rainFront(count = 220) {
  const r = rnd(58); const pos = [];
  for (let i = 0; i < count; i++) {
    const x = (r() - .5) * 15, z = 3.2 + r() * 4.4, y = r() * 7;
    pos.push(x, y, z, x - .05, y - .3, z + .01);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: 0xb9c3c4, transparent: true, opacity: .2 });
  scene.add(new THREE.LineSegments(g, m));
}

async function buildMoved() {
  await envRig('garage', { envIntensity: .85, background: false, bgColor: 0x0a0e13 });
  renderer.toneMappingExposure = 1.1;
  scene.fog = new THREE.FogExp2(0x0c1015, 0.022);
  moonLight(-4, 7, 2, 2.6);
  scene.add(new THREE.HemisphereLight(0x8094aa, 0x2b2018, .75));
  const fill = new THREE.PointLight(0x9fb7d0, 38, 17, 2); fill.position.set(3.5, 4.0, 4.8); scene.add(fill);
  const asphalt = new THREE.MeshStandardMaterial({ map: noiseTexture(0x2d2e2d, 25, 256, [14, 14]), roughness: .72, metalness: .1 });
  plane(36, 36, asphalt, 0, 0, 0);
  // wet patches
  for (const [x, z, w, d] of [[-2.6, 2.8, 2.6, 1.2], [1.9, 3.7, 3.4, 1.3], [-.5, 4.8, 2.2, .8]]) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(.5, 28), new THREE.MeshPhysicalMaterial({ color: 0x1f2628, roughness: .06, metalness: .35, transparent: true, opacity: .65 }));
    p.rotation.x = -Math.PI / 2; p.scale.set(w, d, 1); p.position.set(x, .015, z); scene.add(p);
  }
  // garage shell
  const wall = pbr('plastered_wall', [3.2, 2.2], 0x8f816b, 1.2, .45);
  const wallDark = pbr('brown_planks_07', [3, 2], 0x756550, 1.2, .4);
  const wood = pbr('dark_wooden_planks', [3, 2], 0x7d6444, 1.2, .4);
  box(10.4, 4.2, .3, wall, 0, 2.1, -2.35);
  box(.3, 4.2, 6.0, wallDark, -5.05, 2.1, .45);
  box(.3, 4.2, 6.0, wallDark, 5.05, 2.1, .45);
  // roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.2, .22, 7.2), wood); roof.position.set(0, 4.28, .2); roof.rotation.x = .055; roof.castShadow = true; scene.add(roof);
  for (let i = -5; i <= 5; i++) box(.16, .22, 7.2, wood, i * 1.0, 4.05, .2);
  // door frame / opening
  box(.22, 3.3, .28, wood, -2.15, 1.65, -2.05);
  box(.22, 3.3, .28, wood, 2.15, 1.65, -2.05);
  box(4.5, .24, .28, wood, 0, 3.26, -2.05);
  // inside back light and warm spill
  const warm = warmLight(0, 3.0, -.8, 26, 8, 0xffb16b);
  glow(0, 3.0, -.6, 2.6, 0xffb46c, .32);
  // car
  await addModel('covered_car', { x: .15, z: -.35, y: 0, ry: Math.PI / 2, scale: 1.02, env: .8 });
  // props
  await addModel('old_tyre', { x: -3.05, z: .7, y: .3, ry: .2, scale: 1.0, env: .8 });
  await addModel('wooden_crate_01', { x: 3.45, z: -1.0, y: 0, ry: -.22, scale: 1.45, env: .8 });
  await addModel('crowbar_01', { x: 2.8, z: 1.2, y: 0, ry: 1.35, scale: 1.0, env: .8 });
  await addModel('Lantern_01', { x: -2.6, z: -.7, y: 1.25, scale: 2.7, env: .7 });
  warmLight(-2.6, 1.58, -.7, 16, 5.5, 0xffa256);
  glow(-2.6, 1.58, -.68, 1.5, 0xffb066, .7);
  // street lamp outside
  const metal = darkMetal();
  cyl(.07, .1, 4.7, metal, 5.8, 2.35, 2.6, 0, 0, 12);
  cyl(.06, .06, 1.1, metal, 5.3, 4.66, 2.6, 0, Math.PI / 2, 10);
  const lampHead = new THREE.Mesh(new THREE.SphereGeometry(.17, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffd18a }));
  lampHead.position.set(4.72, 4.68, 2.6); scene.add(lampHead);
  const spot = new THREE.SpotLight(0xffc680, 55, 12, .7, .6, 2);
  spot.position.set(4.72, 4.6, 2.6); spot.target.position.set(3.2, 0, 2.6); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); scene.add(spot); scene.add(spot.target);
  glow(4.72, 4.68, 2.6, 2.2, 0xffcb83, .85);
  // fence + reeds
  fence(6.3, 9.5, 1.8, 1.0);
  for (const [x, z] of [[-7.2, 1.2], [7.4, 2.5], [-6.0, 2.8]]) tree(x, z, 3.6);
  // drag marks
  const drag = new THREE.MeshStandardMaterial({ color: 0x100e0b, roughness: 1, transparent: true, opacity: .55 });
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.07, 4.6), drag);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -.28; m.position.set(-.2 + i * .19, .018, 1.6); scene.add(m);
  }
  rainFront(240);
  dustMotes(42, [-4, 4], [.4, 2.8], [-1, 4], 0xb9c6d0, .2, .018);
  camera.position.set(-1.3, 2.3, 8.0); camera.lookAt(0, 1.32, 0); camera.fov = 42;
  camera.updateProjectionMatrix();
}

/* --------------------------------------------------------------- two */
async function buildInterior(which) {
  const isCab = which === 'cabinet';
  const isLast = which === 'lastpage';
  await envRig(isCab ? 'abandoned_workshop' : 'industrial_wooden_attic', { envIntensity: .36, background: false, bgColor: 0x080808 });
  renderer.toneMappingExposure = isLast ? .82 : isCab ? .74 : .76;
  scene.fog = new THREE.FogExp2(0x0a0b0c, 0.018);
  scene.add(new THREE.HemisphereLight(0x728295, 0x322215, .38));
  const fill = new THREE.PointLight(0x8fa9c2, isCab ? 11 : 13, 15, 2); fill.position.set(4.0, 3.6, 4.4); scene.add(fill);
  const wood = pbr('wood_floor_worn', [4.2, 3.2], 0x8d7858, 1.2, .45);
  const woodDark = pbr('dark_wooden_planks', [4, 2], 0x6e5b40, 1.2, .45);
  const wall = pbr('plastered_wall', [3, 2], 0x655c4e, 1.15, .4);
  plane(15, 11, wood, 0, 0, .4);
  box(13, 4.6, .3, wall, 0, 2.3, -2.6);
  box(.3, 4.6, 8, wall, -5.5, 2.3, .4);
  box(.3, 4.6, 8, wall, 5.5, 2.3, .4);
  box(13, .25, 7, woodDark, 0, 4.45, .6);
  for (const z of [-2.2, -1.0, .2, 1.4, 2.6]) box(13, .16, .18, woodDark, 0, 4.28, z);
  // window on back wall
  const winW = 3.25, winH = 2.05, winX = isCab ? -2.85 : 2.45, winY = 2.05;
  const view = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: nightWindowTexture(), color: 0xb9b7a5 }));
  view.position.set(winX, winY, -2.43); scene.add(view);
  const frameMat = new THREE.MeshStandardMaterial({ map: woodTexture('#2a1e13', [2, 1]), roughness: .84 });
  for (const x of [winX - winW / 2, winX + winW / 2]) box(.16, winH + .34, .24, frameMat, x, winY, -2.38);
  for (const y of [winY - winH / 2, winY + winH / 2]) box(winW + .34, .17, .24, frameMat, winX, y, -2.38);
  box(.075, winH, .1, frameMat, winX, winY, -2.34);
  box(winW, .075, .1, frameMat, winX, winY, -2.34);
  // window curtains
  const curt = new THREE.MeshStandardMaterial({ color: 0x3a2319, roughness: .96, side: THREE.DoubleSide });
  for (const x of [winX - winW / 2 - .22, winX + winW / 2 + .22]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.62, winH + .35, 8, 10), curt); m.position.set(x, winY, -2.12); scene.add(m); }
  const cool = new THREE.SpotLight(0x9fb9d4, 34, 12, .62, .55, 2);
  cool.position.set(winX, winY + .8, -2.1); cool.target.position.set(winX - .5, 0, .9); cool.castShadow = true; cool.shadow.mapSize.set(1024, 1024); scene.add(cool); scene.add(cool.target);
  // window light shaft
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.4, 6.4, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fb9d4, transparent: true, opacity: .028, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  shaft.position.set(winX - .8, 2.0, -.5); shaft.rotation.z = -.45; shaft.rotation.x = .55; scene.add(shaft);

  if (!isCab) {
    // desk
    await addModel('wooden_table_02', { x: -.15, z: -.75, y: 0, ry: .03, scale: 1.65, env: .75 });
    await addModel('vintage_oil_lamp', { x: -.62, z: -.88, y: .8, scale: 1.32, env: .8 });
    await addModel('binder_notebook', { x: .02, z: -.68, y: .81, ry: -.35, scale: 1.15, env: .7 });
    await addModel('book_encyclopedia_set_01', { x: .55, z: -1.1, y: .8, ry: -.2, scale: 1.25, env: .8 });
    await addModel('painted_wooden_chair_02', { x: 1.35, z: 1.2, y: 0, ry: -.55, scale: 1.05, env: .8 });
    // two letters on desk
    for (const [x, z, ry] of [[-.12, -.2, .14], [.52, -.25, -.18]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(.6, .4), paperMat()); p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, .84, z); p.castShadow = true; p.receiveShadow = true; scene.add(p);
    }
    // ink pot
    cyl(.09, .11, .16, new THREE.MeshStandardMaterial({ color: 0x161413, roughness: .25, metalness: .4 }), -.95, .88, -.55);
    warmLight(-.62, 1.3, -.88, 15, 5.5, 0xffb066);
    glow(-.62, 1.32, -.86, 1.05, 0xffb066, .55);
    if (!isLast) {
      // rope
      const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8f744a, roughness: .98 });
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(2.65, 4.3, -1.1), new THREE.Vector3(2.55, 3.2, -1.0), new THREE.Vector3(2.52, 2.55, -.95)]);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, .028, 8), ropeMat));
      const loop = new THREE.Mesh(new THREE.TorusGeometry(.2, .032, 10, 32), ropeMat); loop.position.set(2.52, 2.36, -.95); loop.rotation.y = .6; scene.add(loop);
    } else {
      // Teacher's last night: two tea cups, a thermos flask, torn ledger pages.
      const porcelain = new THREE.MeshStandardMaterial({ color: 0xd9ceb6, roughness: .34, metalness: .02 });
      const teaMat = new THREE.MeshStandardMaterial({ color: 0x4c2d16, roughness: .28 });
      const cup = (x, z, full) => {
        cyl(.075, .058, .085, porcelain, x, .845, z, 0, 0, 24);
        cyl(.06, .055, .012, full ? teaMat : new THREE.MeshStandardMaterial({ color: 0x2c2017, roughness: .5 }), x, .89, z, 0, 0, 24);
        cyl(.11, .11, .012, porcelain, x, .805, z, 0, 0, 24);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(.055, .01, 8, 18), porcelain);
        handle.position.set(x + .085, .85, z); handle.rotation.y = Math.PI / 2; scene.add(handle);
      };
      cup(.42, -.34, true);
      cup(-.32, -.42, false);
      // thermos flask
      const flaskBody = new THREE.MeshStandardMaterial({ color: 0x3a4f42, roughness: .42, metalness: .25 });
      const flaskCap = new THREE.MeshStandardMaterial({ color: 0xb9ad8d, roughness: .5, metalness: .15 });
      cyl(.105, .12, .42, flaskBody, .86, .86, -.62, 0, 0, 24);
      cyl(.075, .085, .09, flaskCap, .86, 1.12, -.62, 0, 0, 24);
      const flaskHandle = new THREE.Mesh(new THREE.TorusGeometry(.11, .018, 8, 22, Math.PI), flaskBody);
      flaskHandle.position.set(.86, .98, -.62); flaskHandle.rotation.y = Math.PI / 2; flaskHandle.rotation.z = Math.PI / 2; scene.add(flaskHandle);
      // torn half-page on the desk and a few scraps on the floor
      const torn = new THREE.Mesh(new THREE.PlaneGeometry(.42, .55), paperMat()); torn.rotation.x = -Math.PI / 2; torn.rotation.z = .22; torn.position.set(.18, .845, -.18); scene.add(torn);
      const tornEdge = new THREE.Mesh(new THREE.PlaneGeometry(.12, .55), new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: .95 })); tornEdge.rotation.x = -Math.PI / 2; tornEdge.rotation.z = .22; tornEdge.position.set(.405, .847, -.24); scene.add(tornEdge);
      for (const [x, z, ry] of [[.85, .9, .4], [1.15, 1.4, -.25], [-.35, 1.1, .15]]) {
        const scrap = new THREE.Mesh(new THREE.PlaneGeometry(.3, .21), paperMat()); scrap.rotation.x = -Math.PI / 2; scrap.rotation.z = ry; scrap.position.set(x, .025, z); scene.add(scrap);
      }
      // unopened empty tin box
      box(.34, .12, .24, new THREE.MeshStandardMaterial({ color: 0x594a36, roughness: .48, metalness: .35 }), -.95, .9, -.45, .25);
    }
    // bookshelf left
    box(.5, 2.4, 2.4, woodDark, -4.55, 1.25, -1.1);
    for (const y of [.55, 1.15, 1.75, 2.3]) box(.08, .07, 2.35, wood, -4.27, y, -1.1);
    const r = rnd(3);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
      const h = .35 + r() * .2;
      box(.22 + r() * .08, h, .12, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.06 + r() * .05, .32, .16 + r() * .12), roughness: .9 }), -4.25, .62 + row * .59 + h / 2, -2.03 + i * .25);
    }
    dustMotes(55, [-2.2, 2.2], [1.0, 2.6], [-1.5, 2.0], 0xe3c08c, .28, .014);
    if (isLast) { camera.position.set(.42, 1.62, 5.2); camera.lookAt(.14, 1.05, -.5); camera.fov = 42; }
    else { camera.position.set(.2, 1.7, 5.7); camera.lookAt(0, 1.22, -.5); camera.fov = 43; }
  } else {
    // cabinet with open third drawer
    const cab = await addModel('vintage_wooden_drawer_01', { x: .55, z: -.9, y: 0, ry: -.08, scale: 1.35, env: .8 });
    const d3 = cab.getObjectByName('vintage_wooden_drawer_01_drawer03');
    if (d3) { d3.position.z += .62; }
    await addModel('vintage_cabinet_01', { x: -2.2, z: -1.7, y: 0, ry: .18, scale: 1.05, env: .7 });
    await addModel('painted_wooden_chair_02', { x: 2.35, z: 1.3, y: 0, ry: -.55, scale: 1.05, env: .8 });
    await addModel('vintage_oil_lamp', { x: 3.2, z: -.7, y: .86, scale: 1.0, env: .8 });
    // side table for lamp
    await addModel('wooden_table_02', { x: 3.15, z: -.95, y: 0, ry: .2, scale: .9, env: .8 });
    // scorched papers
    for (const [x, z, ry] of [[-.55, 1.25, .25], [.5, 1.55, -.2]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(.62, .44), new THREE.MeshStandardMaterial({ color: 0xbca57d, roughness: .95, side: THREE.DoubleSide })); p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, .02, z); p.castShadow = true; p.receiveShadow = true; scene.add(p);
    }
    // embers / fireplace glow left
    const logs = new THREE.MeshStandardMaterial({ map: woodTexture('#2e2117', [1, 2]), roughness: .96 });
    const hearth = pbr('plastered_wall', [.8, .8], 0x857661, 1.6, .35);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.BoxGeometry(.3 + (i % 3) * .04, .18, .26), hearth);
      stone.position.set(-4.02 + Math.cos(a) * .82, .09, .34 + Math.sin(a) * .82);
      stone.rotation.y = -a + Math.PI / 2; stone.castShadow = true; stone.receiveShadow = true; scene.add(stone);
    }
    for (const [x, z, ry] of [[-4.1, .1, .3], [-3.8, .4, -.5], [-4.35, .5, 1.1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.11, .13, 1.3, 9), logs); l.rotation.z = Math.PI / 2; l.rotation.y = ry; l.position.set(x, .17, z); l.castShadow = true; scene.add(l); }
    sparks(-4.0, .35, .35, 42);
    dustMotes(34, [-2.5, 2.5], [.4, 2.3], [-1, 2.5], 0xe3c08c, .22, .013);
    warmLight(-4.0, .55, .25, 15, 6.5, 0xff7c3d);
    glow(-4.0, .42, .34, 1.6, 0xff8a45, .55);
    glow(-3.95, .3, .36, .8, 0xffc07a, .6);
    warmLight(3.15, 1.35, -.95, 9, 5, 0xffb066);
    glow(3.15, 1.35, -.93, 1.0, 0xffb066, .6);
    camera.position.set(-.2, 1.85, 5.5); camera.lookAt(.4, 1.05, -.7); camera.fov = 43;
  }
  camera.updateProjectionMatrix();
}


function burlapTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8b7048'; g.fillRect(0, 0, 256, 256);
  const r = rnd(61);
  for (let i = 0; i < 180; i++) {
    g.strokeStyle = `rgba(${40 + r() * 30},${28 + r() * 25},${14 + r() * 18},${.08 + r() * .2})`;
    g.lineWidth = .6 + r() * 1.2;
    g.beginPath(); g.moveTo(0, r() * 256); g.lineTo(256, r() * 256); g.stroke();
    g.beginPath(); g.moveTo(r() * 256, 0); g.lineTo(r() * 256, 256); g.stroke();
  }
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = r() > .55 ? 'rgba(45,32,16,.22)' : 'rgba(230,210,160,.16)';
    g.fillRect(r() * 256, r() * 256, 1 + r() * 1.4, 1 + r() * 1.4);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 1.1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const BURLAP = () => new THREE.MeshStandardMaterial({ map: burlapTexture(), color: 0xc9b58d, roughness: .98, metalness: 0 });

function grainSack(x, z, baseY = 0, s = 1.35, ry = 0) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(.5, 32, 22);
  const pos = geo.attributes.position;
  const r = rnd(21 + Math.round((x + 10) * 100));
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const n = Math.sin(px * 13 + pz * 7) * .022 + Math.sin(pz * 17) * .015;
    pos.setXYZ(i, px + n, py, pz + n * .5);
  }
  geo.computeVertexNormals();
  const sack = new THREE.Mesh(geo, BURLAP());
  sack.scale.set(1.26 * s, .6 * s, .92 * s);
  sack.position.y = .3 * s;
  sack.castShadow = true; sack.receiveShadow = true; g.add(sack);
  // tied neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.075 * s, .17 * s, .28 * s, 12), BURLAP());
  neck.position.y = .57 * s; neck.castShadow = true; g.add(neck);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(.1 * s, .024 * s, 7, 24), new THREE.MeshStandardMaterial({ color: 0x3b2c1a, roughness: .95 }));
  tie.rotation.x = Math.PI / 2; tie.position.y = .63 * s; g.add(tie);
  g.position.set(x, baseY, z); g.rotation.y = ry;
  scene.add(g); return g;
}


function silhouette(x, z, h = 1.72, coat = 0x070605) {
  const m = new THREE.MeshBasicMaterial({ color: coat });
  const g = new THREE.Group();
  // legs
  for (const dx of [-.105, .105]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.065, .09, h * .46, 10), m);
    leg.position.set(dx, h * .23, 0); g.add(leg);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(.1, 12, 8), m);
    shoe.scale.set(1.4, .55, 1.8); shoe.position.set(dx, .045, .05); g.add(shoe);
  }
  // long coat
  const coatMesh = new THREE.Mesh(new THREE.CylinderGeometry(.235, .335, h * .52, 16), m);
  coatMesh.position.y = h * .56; g.add(coatMesh);
  // shoulders
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(.33, 18, 12), m);
  shoulders.scale.set(1.1, .62, .7); shoulders.position.y = h * .8; g.add(shoulders);
  // arms
  for (const dx of [-.32, .32]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.06, .075, h * .42, 10), m);
    arm.position.set(dx, h * .61, .015); arm.rotation.z = dx > 0 ? -.1 : .1; g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.065, 12, 8), m);
    hand.position.set(dx + (dx > 0 ? .02 : -.02), h * .4, .04); g.add(hand);
  }
  // head and soft felt hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), m);
  head.position.y = h * .89; g.add(head);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.235, .245, .025, 20), m);
  brim.position.y = h * .945; g.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(.145, .175, .12, 16), m);
  crown.position.y = h * .99; g.add(crown);
  g.position.set(x, 0, z); scene.add(g); return g;
}

function scaleProp(x, z) {
  const wood = pbr('brown_planks_07', [1.2, 1.2], 0x8b6f48, 1.2, .5);
  const metal = new THREE.MeshStandardMaterial({ color: 0x262724, roughness: .46, metalness: .75 });
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.72, .1, .5), wood); base.position.y = .05; base.castShadow = true; g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, 1.9, 10), wood); post.position.y = .95; post.castShadow = true; g.add(post);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.032, .04, 1.3, 10), wood); arm.rotation.z = Math.PI / 2; arm.position.y = 1.88; arm.castShadow = true; g.add(arm);
  for (const sx of [-.55, .55]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .52, 6), metal); rod.position.set(sx, 1.6, 0); g.add(rod);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(.26, .21, .07, 24), metal); pan.position.set(sx, 1.31, 0); pan.castShadow = true; g.add(pan);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .38, 5), new THREE.MeshStandardMaterial({ color: 0x8d754e, roughness: .95 })); rope.position.set(sx, 1.66, 0); g.add(rope);
  }
  // brass weights on the left pan
  for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(.09 - i * .015, .1 - i * .015, .16, 16), new THREE.MeshStandardMaterial({ color: 0x8a6f3d, roughness: .35, metalness: .75 }));
    w.position.set(-.55 + i * .04, 1.42 + i * .16, i * .03); w.castShadow = true; g.add(w);
  }
  scene.add(g); return g;
}

/* ------------------------------------------------------------ seventh */
async function buildSeventh() {
  await envRig('moonless_golf', { envIntensity: .55, background: false, bgColor: 0x0a1016 });
  renderer.toneMappingExposure = .82;
  scene.fog = new THREE.FogExp2(0x0d1217, 0.025);
  moonLight(-4, 8, -5, 2.6);
  scene.add(new THREE.HemisphereLight(0x7f93a6, 0x342518, .4));
  const fill = new THREE.PointLight(0x9fb7d0, 12, 16, 2); fill.position.set(4.0, 3.8, 4.8); scene.add(fill);
  const floor = pbr('cobblestone_floor_08', [8, 8], 0x706555, 1.3, .35);
  plane(34, 34, floor, 0, 0, 0);
  const wall = pbr('plastered_wall', [3, 2], 0x716451, 1.2, .35);
  const dark = pbr('dark_wooden_planks', [3, 2], 0x5d4f3b, 1.15, .35);
  const wood = pbr('brown_planks_07', [2.5, 2], 0x7d6547, 1.2, .45);
  // warehouse shell
  box(11.5, 4.0, .3, wall, 0, 2.0, -3.0);
  box(.3, 4.0, 7, dark, -5.7, 2.0, .2);
  box(.3, 4.0, 7, dark, 5.7, 2.0, .2);
  for (const x of [-5.2, -2.5, .4, 3.3, 5.2]) box(.24, 4.2, .24, wood, x, 2.1, -2.75);
  box(11.5, .3, .28, wood, 0, 4.1, -2.75);
  // roof beams
  for (let z = -2.6; z <= 2.4; z += 1.25) box(11.5, .15, .18, wood, 0, 4.12, z);
  // warm doorway at back
  box(2.35, 2.5, .18, Object.assign(pbr('brown_planks_07', [1.4, 1.4], 0x9a7448, 1.2, .4), { emissive: new THREE.Color(0x2a160a), emissiveIntensity: .3 }), -1.0, 1.25, -2.82);
  const doorFrameMat = pbr('dark_wooden_planks', [1.5, 1], 0x6b563d, 1.2, .4);
  for (const x of [-2.27, .27]) box(.17, 2.75, .24, doorFrameMat, x, 1.37, -2.66);
  box(2.8, .17, .24, doorFrameMat, -1.0, 2.72, -2.66);
  box(.1, 2.5, .12, doorFrameMat, -1.0, 1.25, -2.65);
  warmLight(-1.0, 1.8, -2.2, 7, 6, 0xffa45a);
  glow(-1.0, 1.6, -2.5, 2.2, 0xffa45a, .16);
  // hanging lantern
  cyl(.015, .015, 1.3, darkMetal(), 2.6, 3.5, -.2, 0, 0, 6);
  await addModel('Lantern_01', { x: 2.6, z: -.2, y: 2.55, scale: 2.9, env: .7 });
  warmLight(2.6, 2.88, -.2, 17, 7, 0xffa256);
  glow(2.6, 2.88, -.18, 1.5, 0xffb066, .62);
  // table and ledger
  await addModel('wooden_table_02', { x: -.3, z: -1.35, y: 0, ry: .02, scale: 1.55, env: .75 });
  // paper ledger
  const ledger = new THREE.Mesh(new THREE.PlaneGeometry(.95, .62), paperMat()); ledger.rotation.x = -Math.PI / 2; ledger.rotation.z = -.04; ledger.position.set(-.25, .82, -1.25); ledger.castShadow = true; ledger.receiveShadow = true; scene.add(ledger);
  await addModel('binder_notebook', { x: -1.15, z: -1.35, y: .8, ry: .25, scale: 1.0, env: .7 });
  await addModel('vintage_oil_lamp', { x: -.9, z: -1.5, y: .8, scale: 1.0, env: .8 });
  warmLight(-.9, 1.25, -1.5, 10, 5, 0xffb066);
  glow(-.9, 1.25, -1.48, .9, 0xffb066, .55);
  // burlap grain sacks
  grainSack(.55, -.95, 0, 1.36, .05);
  grainSack(1.72, -.98, 0, 1.42, -.04);
  grainSack(2.92, -.92, 0, 1.38, .08);
  grainSack(1.16, -.92, .78, 1.36, .1);
  grainSack(2.36, -.9, .78, 1.34, -.08);
  grainSack(1.76, -.9, 1.55, 1.3, .16);
  // grain spill
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xa3874e, roughness: .85 });
  const rr = rnd(15);
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(.022 + rr() * .012, 5, 4), grainMat);
    m.position.set(1.2 + rr() * 2.8, .04, -.5 + rr() * 2.4); m.castShadow = true; scene.add(m);
  }
  await addModel('hand_truck', { x: 4.3, z: -1.5, y: 0, ry: -.3, scale: 1.25, env: .8 });
  await addModel('wooden_crate_01', { x: -3.4, z: -.7, y: 0, ry: .3, scale: 1.5, env: .8 });
  await addModel('painted_wooden_chair_02', { x: -2.1, z: .65, y: 0, ry: 1.2, scale: 1.0, env: .8 });
  scaleProp(4.15, .15);
  silhouette(3.3, .65, 1.7, 0x0c0b09);
  dustMotes(70, [0, 4.1], [.3, 2.5], [-1.3, 2.2], 0xe2bd80, .3, .017);
  camera.position.set(.4, 2.15, 7.0); camera.lookAt(.2, 1.18, -.6); camera.fov = 42;
  camera.updateProjectionMatrix();
}

/* --------------------------------------------------------------- build */
await loadPBR();

const builders = { well: () => buildWell(false), menu: () => buildWell(true), moved: buildMoved, two: () => buildInterior('two'), seventh: buildSeventh, cabinet: () => buildInterior('cabinet'), lastpage: () => buildInterior('lastpage') };
try {
  await builders[sceneId]();
  post();
  renderer.render(scene, camera);
  window.__ready = true;
} catch (e) {
  console.error('BUILD ERROR', e);
  window.__error = String(e && e.stack || e);
}
