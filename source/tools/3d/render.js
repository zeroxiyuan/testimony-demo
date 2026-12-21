import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createProps } from './art-props.js';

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

const ART = createProps({ scene, pbr, woodTexture, darkMetal, getGlowTex });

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
  const geo = new RoundedBoxGeometry(1.0, .84, .9, 6, .26);
  const pos = geo.attributes.position;
  const r = rnd(21 + Math.round((x + 10) * 100));
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const n = Math.sin(px * 13 + pz * 7) * .022 + Math.sin(pz * 17 + py * 3) * .014;
    const sag = py < -.1 ? 1.05 + (-py) * .13 : 1; // wider, heavier base
    const pinch = py > .24 ? 1 - (py - .24) * .42 : 1; // shoulders narrow toward the tied neck
    pos.setXYZ(i, (px * pinch + n) * sag, py, (pz * pinch + n * .5) * sag);
  }
  geo.computeVertexNormals();
  const sack = new THREE.Mesh(geo, BURLAP());
  sack.scale.set(1.18 * s, 1.0 * s, .98 * s);
  sack.position.y = .43 * s;
  sack.castShadow = true; sack.receiveShadow = true; g.add(sack);
  // tied neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.07 * s, .18 * s, .24 * s, 14), BURLAP());
  neck.position.y = .9 * s; neck.castShadow = true; g.add(neck);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(.085 * s, .024 * s, 7, 24), new THREE.MeshStandardMaterial({ color: 0x3b2c1a, roughness: .95 }));
  tie.rotation.x = Math.PI / 2; tie.position.y = .94 * s; g.add(tie);
  for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.065 * s, .19 * s, 8), BURLAP()); ear.position.set(sx * .078 * s, 1.02 * s, 0); ear.rotation.z = sx * .5; g.add(ear); }
  // faded station stamp on the front of the sack
  if (!grainSack.stamp) {
    grainSack.stamp = new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, opacity: .42,
      map: ART.artCanvas(256, 180, (c, w, h) => {
        c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(96,42,24,.85)'; c.lineWidth = 7; c.beginPath(); c.arc(128, 90, 70, 0, 6.3); c.stroke();
        c.fillStyle = 'rgba(96,42,24,.9)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 42px "KaiTi","STKaiti",serif'; c.fillText('城关粮站', 128, 78);
        c.font = '600 26px "KaiTi",serif'; c.fillText('一号仓', 128, 118);
      }),
    });
  }
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(.46 * s, .33 * s), grainSack.stamp); stamp.position.set(0, .46 * s, .445 * s); g.add(stamp);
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

/* --------------------------------------------------- round-3 art upgrades */
async function buildWellV2(menu = false) {
  await envRig('clarens_night_01', { envIntensity: .42, background: menu, blur: .84, bgIntensity: .15 });
  if (!menu) scene.background = new THREE.Color(0x0d151d);
  scene.fog = new THREE.FogExp2(menu ? 0x0b1119 : 0x34414b, menu ? .03 : .023);
  renderer.toneMappingExposure = menu ? .9 : .94;

  // Case 1 is set at six in the morning: a blue-grey dawn, last stars, the lamp still burning.
  if (!menu) {
    const skyTex = ART.artCanvas(1024, 512, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0b1420'); sky.addColorStop(.32, '#182838'); sky.addColorStop(.54, '#33465a');
      sky.addColorStop(.72, '#786b6f'); sky.addColorStop(.86, '#bf8d77'); sky.addColorStop(1, '#edc293');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const r = rnd(115);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(233,222,198,${.2 + r() * .55})`; g.beginPath(); g.arc(r() * w, r() * h * .48, .5 + r() * 1.4, 0, 6.3); g.fill(); }
      const sun = g.createRadialGradient(w * .72, h * .79, 4, w * .72, h * .79, h * .42);
      sun.addColorStop(0, 'rgba(255,228,188,.9)'); sun.addColorStop(.22, 'rgba(255,205,150,.5)'); sun.addColorStop(.6, 'rgba(230,158,118,.16)'); sun.addColorStop(1, 'rgba(230,150,110,0)');
      g.fillStyle = sun; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const x = r() * w, y = h * (.25 + r() * .3), ww = 90 + r() * 210, hh = 8 + r() * 20;
        g.fillStyle = `rgba(${r() > .5 ? '196,168,156' : '74,76,86'},${.06 + r() * .08})`; g.beginPath(); g.ellipse(x, y, ww, hh, 0, 0, 6.3); g.fill();
      }
      // far tree line and roofs
      g.fillStyle = 'rgba(27,36,43,.9)';
      for (let x = -20; x < w + 20; x += 26 + r() * 18) { const hh = 45 + r() * 60; g.beginPath(); g.moveTo(x - 26, h); g.lineTo(x, h - hh); g.lineTo(x + 26, h); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(41,45,46,.94)'; g.fillRect(0, h - 16, w, 18);
    });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(210, 62), new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }));
    sky.name = 'sky-backdrop';
    sky.position.set(-8, 12, -34); scene.add(sky);
    glow(7.8, 2.1, -18, 15, 0xffcb96, .32);
    stars(34);
  } else {
    const moon = new THREE.Mesh(new THREE.SphereGeometry(.68, 32, 20), new THREE.MeshBasicMaterial({ color: 0xe9dfc4 })); moon.position.set(-5.0, 6.25, -13.2); scene.add(moon);
    glow(-5.0, 6.25, -13.2, 5.0, 0xe9dfc4, .48);
    stars(300);
  }
  moonLight(menu ? -4 : -5, menu ? 8 : 6.5, menu ? -5 : -3, menu ? 2.8 : 1.8);
  scene.add(new THREE.HemisphereLight(menu ? 0x8da3b8 : 0x9fb0c2, menu ? 0x30251a : 0x3b2d20, menu ? .5 : .62));
  const fill = new THREE.PointLight(0xa5bdd2, menu ? 12 : 10, 17, 2); fill.position.set(3.8, 3.8, 4.8); scene.add(fill);
  if (!menu) {
    const dawn = new THREE.DirectionalLight(0xffc79a, 1.05); dawn.position.set(8, 3.2, -9); dawn.target.position.set(0, .6, 0); scene.add(dawn); scene.add(dawn.target);
  }

  const soil = pbr('brown_mud_leaves_01', [12, 12], menu ? 0x867a65 : 0x827a6c, 1.25, .35);
  plane(36, 36, soil, 0, 0, 0);
  const path = pbr('cobblestone_floor_08', [2.1, 8.2], menu ? 0xb09d7a : 0xa69a86, 1.35, .55);
  plane(2.5, 15.5, path, 0, .012, 4.4);
  // a second lane turning off to the left houses
  const lane = pbr('cobblestone_floor_08', [1.4, 5.2], 0x998d78, 1.3, .5);
  plane(1.35, 8.8, lane, -2.45, .011, 1.4);

  house(-4.6, -6.8, 3.0, 2.1, 2.6, true, .08);
  house(-1.0, -8.2, 3.6, 2.5, 2.8, true, -.04);
  house(4.4, -7.2, 3.4, 2.3, 2.8, true, -.08);
  house(8.2, -9.0, 3.2, 2.2, 2.4, false, -.1);
  house(-8.8, -11.4, 3.0, 2.1, 2.5, true, .12);
  house(12.2, -13.0, 3.0, 2.1, 2.5, true, -.14);
  tree(-6.5, -1.1, 5.6);
  tree(7.8, -6.8, 4.7);
  tree(-9.7, -8.4, 5.0);
  tree(10.7, -8.6, 4.5);
  // dark conifer tree-line dissolving into the mist
  const farTrees = new THREE.MeshStandardMaterial({ color: 0x101c23, roughness: 1, metalness: 0 });
  for (let i = 0; i < 15; i++) { const x = -18 + i * 2.7 + Math.sin(i * 4.7) * 1.1; const h = 1.9 + (i % 4) * .55; const c = new THREE.Mesh(new THREE.ConeGeometry(.85 + (i % 3) * .22, h, 7), farTrees); c.position.set(x, h / 2 + .1, -19.5 - (i % 3) * 2.2); scene.add(c); }
  fence(-7.2, -3.4, -3.0, 1.15);
  fence(3.4, 7.0, -3.0, 1.15);

  // laundry between the right-hand houses and fence
  {
    const lineMat = new THREE.MeshStandardMaterial({ color: 0x5d4d39, roughness: .95 });
    cyl(.012, .012, 4.0, lineMat, 5.2, 1.72, -2.85, 0, Math.PI / 2, 6);
    const cols = [0x3f3226, 0x283437, 0x4a2f22, 0x3a3427, 0x2f292e];
    [[4.0, 1.12, .58, .7], [4.72, 1.2, .46, .84], [5.43, 1.12, .6, .68], [6.22, 1.18, .42, .76]].forEach(([x, y, w, h], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 5, 7), new THREE.MeshStandardMaterial({ color: cols[i], roughness: .96, side: THREE.DoubleSide }));
      m.position.set(x, y, -2.84); m.rotation.y = (i % 2 ? -.12 : .1); m.castShadow = true; scene.add(m);
      const p = m.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 9) * .05); p.needsUpdate = true; m.geometry.computeVertexNormals();
      for (const px of [-w * .34, w * .34]) { const peg = new THREE.Mesh(new THREE.BoxGeometry(.03, .09, .04), new THREE.MeshStandardMaterial({ color: 0x8b7450, roughness: .9 })); peg.position.set(x + px, y + h / 2 - .01, -2.82); scene.add(peg); }
    });
  }

  // bench, basket and a forgotten scarf under the tree
  {
    const bm = new THREE.MeshStandardMaterial({ map: woodTexture('#3a2b1c', [2, 1]), roughness: .93 });
    const bg = new THREE.Group(); bg.position.set(-2.75, 0, 2.55); bg.rotation.y = .34;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.62, .075, .46), bm); seat.position.y = .5; seat.castShadow = true; bg.add(seat);
    for (const sx of [-.68, .68]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.08, .5, .42), bm); leg.position.set(sx, .25, 0); leg.castShadow = true; bg.add(leg); }
    for (const by of [.78, .96]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.62, .11, .06), bm); sl.position.set(0, by, -.23); sl.castShadow = true; bg.add(sl); }
    for (const sx of [-.72, .72]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.07, .54, .07), bm); post.position.set(sx, .76, -.23); post.castShadow = true; bg.add(post); }
    scene.add(bg);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(.23, .18, .26, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x6f5533, roughness: .95, side: THREE.DoubleSide })); basket.position.set(-2.25, .65, 2.45); basket.castShadow = true; scene.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.23, .025, 8, 22), new THREE.MeshStandardMaterial({ color: 0x4e3a23, roughness: .9 })); rim.rotation.x = Math.PI / 2; rim.position.set(-2.25, .78, 2.45); scene.add(rim);
    const bh = new THREE.Mesh(new THREE.TorusGeometry(.19, .016, 6, 18, Math.PI), new THREE.MeshStandardMaterial({ color: 0x4e3a23, roughness: .9 })); bh.position.set(-2.25, .78, 2.45); scene.add(bh);
    const scarf = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .2, 10, 2), new THREE.MeshStandardMaterial({ color: 0x7d3f36, roughness: .97, side: THREE.DoubleSide })); scarf.rotation.x = -Math.PI / 2; scarf.rotation.z = -.3; scarf.position.set(-2.9, .545, 2.58); scene.add(scarf);
  }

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
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.04, 56), new THREE.MeshPhysicalMaterial({ color: 0x0c1d1c, roughness: .07, metalness: .32, envMapIntensity: 1.3 }));
  water.rotation.x = -Math.PI / 2; water.position.y = .71; scene.add(water);
  for (const [rad, y] of [[.34, .725], [.67, .72]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, .008, 6, 42), new THREE.MeshBasicMaterial({ color: 0xbaa77d, transparent: true, opacity: .32 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = y; scene.add(ring);
  }
  // two worn stone steps at the foot of the well
  for (let i = 0; i < 2; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(1.15 - i * .12, .1, .42), i ? stone : stoneDark); st.position.set(-.05, .05 + i * .1, 1.42 - i * .28); st.castShadow = true; st.receiveShadow = true; scene.add(st); }
  // moss patches creeping up the lowest stones
  const moss = new THREE.MeshStandardMaterial({ color: 0x4a5330, roughness: 1, transparent: true, opacity: .85 });
  for (let i = 0; i < 8; i++) { const a = .5 + i * .72; const m = new THREE.Mesh(new THREE.SphereGeometry(.16 + (i % 3) * .05, 8, 6), moss); m.scale.set(1.2, .28, 1); m.position.set(Math.cos(a) * 1.11, .1 + (i % 2) * .28, Math.sin(a) * 1.11); scene.add(m); }

  // timber roof: two tiled slopes over crossbeams, with a windlass and rope
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#49331f', [2, 2]), roughness: .84 });
  const woodDark = new THREE.MeshStandardMaterial({ map: woodTexture('#2d2117', [2, 2]), roughness: .9 });
  cyl(.085, .105, 2.55, wood, -1.18, 1.95, 0, 0, 0, 12);
  cyl(.085, .105, 2.55, wood, 1.18, 1.95, 0, 0, 0, 12);
  box(2.82, .14, .16, woodDark, 0, 3.17, 0);
  box(2.82, .09, .13, wood, 0, 2.72, 0);
  const roofMat = pbr('clay_roof_tiles_02', [2.0, 1.05], 0x7d6f5c, 1.35, .45);
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.15, .085, 1.2), roofMat);
    slope.position.set(0, 3.46, side * .47); slope.rotation.x = side * .47; slope.castShadow = true; slope.receiveShadow = true; scene.add(slope);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.28, .11, .17), woodDark); ridge.position.set(0, 3.74, 0); ridge.castShadow = true; scene.add(ridge);
  for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, .3, .12), woodDark); fin.position.set(sx * 1.55, 3.64, 0); fin.castShadow = true; scene.add(fin); }
  // windlass
  cyl(.1, .1, 1.92, wood, 0, 2.56, .02, 0, Math.PI / 2, 14);
  for (const sx of [-.72, .72]) { const band = new THREE.Mesh(new THREE.TorusGeometry(.108, .018, 7, 18), new THREE.MeshStandardMaterial({ color: 0x2d2a23, roughness: .5, metalness: .5 })); band.rotation.y = Math.PI / 2; band.position.set(sx, 2.56, .02); scene.add(band); }
  cyl(.022, .022, .4, wood, 1.08, 2.38, .25, 0, 0, 8);
  cyl(.026, .026, .26, wood, 1.08, 2.2, .38, Math.PI / 2, 0, 8);
  // rope and bucket
  cyl(.014, .014, 1.5, new THREE.MeshStandardMaterial({ color: 0x9b8152, roughness: .95 }), 0, 1.82, .12, 0, 0, 8);
  await addModel('wooden_bucket_02', { x: 0, z: .14, y: 1.0, scale: .95, env: .8 });

  // a glazed medicine bowl left on the rim, and a torn paper packet beside it
  {
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: .28, metalness: .02, side: THREE.DoubleSide });
    const pts = [new THREE.Vector2(.02, 0), new THREE.Vector2(.1, .015), new THREE.Vector2(.165, .075), new THREE.Vector2(.185, .125), new THREE.Vector2(.175, .13)];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), bowlMat); bowl.position.set(.88, 1.03, .7); bowl.castShadow = true; scene.add(bowl);
    const tea = new THREE.Mesh(new THREE.CircleGeometry(.16, 24), new THREE.MeshStandardMaterial({ color: 0x3d2715, roughness: .2, metalness: .1 })); tea.rotation.x = -Math.PI / 2; tea.position.set(.88, 1.105, .7); scene.add(tea);
    const packet = new THREE.Mesh(new THREE.PlaneGeometry(.25, .17), new THREE.MeshStandardMaterial({ map: ART.artCanvas(256, 176, (g, w, h) => { ART.paperMottle(g, w, h, 3, '#c9b58c'); g.fillStyle = 'rgba(70,40,22,.8)'; g.font = '600 46px "KaiTi","STKaiti",serif'; g.textAlign = 'center'; g.fillText('安神', w / 2, 76); g.font = '21px "KaiTi",serif'; g.fillText('城关药铺', w / 2, 126); g.strokeStyle = '#8d2d23'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); }), roughness: .94, side: THREE.DoubleSide }));
    packet.rotation.x = -Math.PI / 2; packet.rotation.z = .5; packet.position.set(.32, 1.0, 1.12); scene.add(packet);
  }

  // lantern on post
  const postX = 2.3;
  cyl(.06, .075, 2.25, wood, postX, 1.12, .35);
  cyl(.035, .035, .8, wood, postX - .26, 2.23, .35, 0, Math.PI / 2, 8);
  await addModel('Lantern_01', { x: postX - .55, z: .35, y: 1.92, scale: 2.7, env: .7 });
  warmLight(postX - .55, 2.25, .35, 30, 8.5, 0xffa256);
  glow(postX - .55, 2.25, .36, 1.45, 0xffb066, .64);
  warmLight(-5.9, 1.3, -6.6, 4.5, 4.6, 0xffa25a);
  warmLight(4.9, 1.4, -6.1, 3.5, 4.4, 0xffab62);
  warmLight(-8.4, 1.4, -10.1, 2.2, 4.0, 0xffa45a);
  warmLight(12.1, 1.4, -11.9, 1.8, 4.0, 0xffa45a);

  // chimney smoke
  smokePuff(-3.8, 4.25, -6.7, 1.7, .16); smokePuff(-3.35, 5.05, -6.8, 2.3, .12); smokePuff(-2.9, 5.95, -6.9, 2.9, .08);
  smokePuff(5.28, 4.1, -7.1, 1.5, .14); smokePuff(5.65, 4.85, -7.2, 2.0, .09); smokePuff(6.05, 5.65, -7.2, 2.5, .06);
  smokePuff(-.55, 4.7, -8.0, 1.6, .13); smokePuff(-.15, 5.4, -8.1, 2.2, .09);

  // wet cobbles, low mist, fireflies
  ART.puddle(-.75, 2.0, .82, .32, .58); ART.ripple(-.55, 2.0, .34, .12, .2); ART.ripple(-.98, 2.08, .2, .07, .14);
  ART.puddle(1.0, 4.5, .62, .24, .52); ART.ripple(.88, 4.5, .24, .08, .16);
  ART.puddle(-1.75, 4.9, .54, .22, .46);
  ART.puddle(3.3, 1.5, .7, .32, .42);
  glow(.9, .05, 2.8, 1.3, 0xffb066, .2);
  ART.mist(-2.8, .55, -3.6, 9, menu ? .12 : .17, menu ? 0x9eacba : 0xd1c3b5);
  ART.mist(2.8, .65, -5.2, 11, menu ? .11 : .15, menu ? 0x9eacba : 0xdcc7b2);
  ART.mist(.2, .45, 1.2, 8, .07, 0xc6c7bb);
  ART.mist(-5.2, .8, -8.0, 14, menu ? .1 : .13, 0xb7bcc0);
  ART.grassTufts([[-6.8, -1.55, .8, 5.8], [1.38, 6.8, 1.1, 5.8], [-6.8, -3.5, -3.4, -1], [1.4, 6.5, -2.9, .2]], 150, 77);
  ART.fireflies(22, [-4.8, 4.8], [.35, 1.8], [.2, 4.6], 0xffd08a, 101);
  dustMotes(46, [-5, 5], [.7, 3.3], [-3.5, 3.2], 0xffd7a6, .24, .02);

  if (menu) { camera.position.set(2.9, 2.45, 9.4); camera.lookAt(0, 1.28, 0); camera.fov = 40; }
  else { camera.position.set(2.3, 2.0, 7.55); camera.lookAt(0, 1.25, 0); camera.fov = 41; }
  camera.updateProjectionMatrix();
}

async function buildMovedV2() {
  await envRig('garage', { envIntensity: .85, background: false, bgColor: 0x0a0e13 });
  renderer.toneMappingExposure = 1.12;
  scene.fog = new THREE.FogExp2(0x0c1015, 0.022);
  moonLight(-4, 7, 2, 2.4);
  scene.add(new THREE.HemisphereLight(0x8094aa, 0x2b2018, .75));
  const fill = new THREE.PointLight(0x9fb7d0, 36, 17, 2); fill.position.set(3.5, 4.0, 4.8); scene.add(fill);
  const asphalt = new THREE.MeshStandardMaterial({ map: noiseTexture(0x2d2e2d, 25, 256, [14, 14]), roughness: .7, metalness: .12 });
  plane(36, 36, asphalt, 0, 0, 0);
  // shallow puddles that catch the lamp; kept small so the wet floor still reads as concrete
  ART.puddle(1.45, 3.55, 1.3, .42, .4); ART.ripple(1.8, 3.6, .42, .13, .2); ART.ripple(.62, 3.5, .26, .08, .14);
  ART.puddle(-2.35, 3.15, .95, .36, .36); ART.ripple(-2.05, 3.2, .3, .1, .16);
  ART.puddle(-.35, 5.15, .78, .27, .3);
  // a few oil spills with a dull rainbow sheen
  const oil = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0d, roughness: .18, metalness: .35, transparent: true, opacity: .55, clearcoat: .6 });
  for (const [x, z, sx, sz, ry] of [[-3.3, 1.8, .9, .4, .3], [2.9, 2.2, .6, .35, -.4], [.4, 4.2, .7, .28, .1]]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 26), oil); m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.scale.set(sx, sz, 1); m.position.set(x, .018, z); scene.add(m);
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
  // hanging sign above the door
  ART.woodenSign(.05, 3.64, -1.76, '城关供销社', '车　库', 2.3, .56);
  // inside warm light
  warmLight(0, 3.0, -.8, 24, 8, 0xffb16b);
  glow(0, 3.0, -.6, 2.6, 0xffb46c, .3);
  // sliding plank door at the back, left ajar: a warm slice of the storeroom glows through the gap
  {
    const dm = pbr('brown_planks_07', [1, 2], 0x7b6245, 1.2, .45);
    const dm2 = pbr('brown_planks_07', [1, 2], 0x66533d, 1.2, .45);
    for (const [x, w, mat] of [[-1.68, .5, dm], [-1.14, .44, dm2], [-.62, .52, dm], [.62, .46, dm2], [1.14, .5, dm], [1.68, .48, dm2]]) {
      box(w, 3.1, .085, mat, x, 1.62, -1.93, 0);
    }
    for (const yy of [.42, 2.72]) { box(1.62, .11, .11, wood, -1.2, yy, -1.87); box(1.62, .11, .11, wood, 1.22, yy, -1.87); }
    box(.11, 3.1, .12, wood, -2.05, 1.62, -1.87); box(.11, 3.1, .12, wood, 2.05, 1.62, -1.87);
    for (const sx of [-1.34, 1.34]) { const handle = new THREE.Mesh(new THREE.TorusGeometry(.09, .018, 7, 16), darkMetal()); handle.position.set(sx * .22, 1.42, -1.86); scene.add(handle); }
    const gapTex = ART.artCanvas(128, 384, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a180d'); gr.addColorStop(.45, '#9f5b2d'); gr.addColorStop(.7, '#e4a05c'); gr.addColorStop(1, '#5e341c');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(30,15,8,.65)'; g.lineWidth = 9; g.beginPath(); g.moveTo(w * .5, 0); g.lineTo(w * .5, h); g.stroke();
    });
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(.68, 3.08), new THREE.MeshBasicMaterial({ map: gapTex })); gap.position.set(0, 1.62, -2.06); scene.add(gap);
    warmLight(0, 1.8, -1.3, 10, 4.6, 0xffb16b);
    glow(0, 1.55, -1.7, 2.1, 0xffb46c, .26);
  }
  // a bare bulb under a tin shade over the car
  cyl(.012, .012, .68, darkMetal(), .95, 3.78, .55, 0, 0, 6);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.3, .2, 22, 1, true), new THREE.MeshStandardMaterial({ color: 0x2c2b27, roughness: .55, metalness: .55, side: THREE.DoubleSide })); shade.position.set(.95, 3.42, .55); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffddb0 })); bulb.position.set(.95, 3.33, .55); scene.add(bulb);
  const spot2 = new THREE.SpotLight(0xffc487, 24, 8.5, .72, .65, 2); spot2.position.set(.95, 3.32, .55); spot2.target.position.set(.3, .5, -.2); spot2.castShadow = true; spot2.shadow.mapSize.set(1024, 1024); scene.add(spot2); scene.add(spot2.target);
  glow(.95, 3.32, .55, 1.1, 0xffc98c, .55);
  // car
  await addModel('covered_car', { x: .15, z: -.35, y: 0, ry: Math.PI / 2, scale: 1.02, env: .8 });
  // props
  await addModel('old_tyre', { x: -3.05, z: .7, y: .3, ry: .2, scale: 1.0, env: .8 });
  await addModel('wooden_crate_01', { x: 3.45, z: -1.0, y: 0, ry: -.22, scale: 1.45, env: .8 });
  await addModel('crowbar_01', { x: 2.8, z: 1.2, y: 0, ry: 1.35, scale: 1.0, env: .8 });
  await addModel('Lantern_01', { x: -2.6, z: -.7, y: 1.25, scale: 2.7, env: .7 });
  warmLight(-2.6, 1.58, -.7, 18, 5.8, 0xffa256);
  glow(-2.6, 1.58, -.68, 1.5, 0xffb066, .7);
  glow(-2.4, .04, .8, 1.7, 0xffa85e, .18);

  // shelves on the back-left wall with cans, jars and a coiled rope
  const shelfMat = pbr('brown_planks_07', [2, 1], 0x6e5a40, 1.2, .45);
  for (const sy of [1.42, 2.08]) { box(1.95, .075, .34, shelfMat, -3.75, sy, -2.12); for (const sx of [-4.55, -2.95]) box(.06, .24, .28, wood, sx, sy - .15, -2.12); }
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x30322f, roughness: .55, metalness: .55 });
  for (let i = 0; i < 3; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(.1, .105, .24 + i * .04, 14), i === 1 ? metalMat : new THREE.MeshStandardMaterial({ color: 0x5d4b33, roughness: .5, metalness: .25 })); j.position.set(-4.38 + i * .3, 1.6 + i * .02, -2.06); j.castShadow = true; scene.add(j); }
  box(.55, .22, .25, new THREE.MeshStandardMaterial({ color: 0x4d402f, roughness: .8 }), -3.25, 1.57, -2.06, .05);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(.17, .035, 8, 28), new THREE.MeshStandardMaterial({ color: 0x7f6e4d, roughness: .96 })); coil.position.set(-3.85, 2.26, -2.02); scene.add(coil);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .26, 14), new THREE.MeshStandardMaterial({ color: 0x4b4a3f, roughness: .5, metalness: .45 })); can.position.set(-4.32, 2.26, -2.04); scene.add(can);
  const can2 = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .2, 14), new THREE.MeshStandardMaterial({ color: 0x5e3425, roughness: .56, metalness: .38 })); can2.position.set(-3.32, 2.25, -2.04); scene.add(can2);
  // hanging chain and hook
  for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(.05, .014, 6, 12), metalMat); l.position.set(-3.55, 3.94 - i * .14, .45 + (i % 2) * .02); l.rotation.y = i % 2 ? Math.PI / 2 : 0; scene.add(l); }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 8, 16, Math.PI * 1.2), metalMat); hook.position.set(-3.55, 3.0, .47); hook.rotation.x = .3; scene.add(hook);
  // an oil can and a jerry can by the left wall
  const oilcan = new THREE.Mesh(new THREE.CylinderGeometry(.11, .13, .3, 14), new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: .5, metalness: .42 })); oilcan.position.set(-4.52, .16, .85); scene.add(oilcan);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, .36, 8), metalMat); spout.position.set(-4.43, .38, .86); spout.rotation.z = -.6; scene.add(spout);
  const jerry = new THREE.Mesh(new THREE.BoxGeometry(.32, .46, .2), new THREE.MeshStandardMaterial({ color: 0x3e4a3f, roughness: .58, metalness: .35 })); jerry.position.set(-4.62, .23, .32); jerry.castShadow = true; scene.add(jerry);
  // ladder leaning into the shadows on the right
  {
    const lm = pbr('dark_wooden_planks', [1, 3], 0x665235, 1.1, .45);
    const lad = new THREE.Group(); lad.position.set(-4.5, 0, -1.45); lad.rotation.z = -.13; lad.rotation.x = -.1;
    for (const sx of [-.2, .2]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(.06, 2.9, .07), lm); rail.position.set(sx, 1.45, 0); rail.castShadow = true; lad.add(rail); }
    for (let i = 0; i < 8; i++) { const rung = new THREE.Mesh(new THREE.BoxGeometry(.42, .05, .055), lm); rung.position.set(0, .55 + i * .3, 0); lad.add(rung); }
    scene.add(lad);
  }
  // rain water drum by the right wall
  {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .82, 20), new THREE.MeshStandardMaterial({ color: 0x3c443d, roughness: .62, metalness: .42 }));
    drum.position.set(4.45, .41, .25); drum.castShadow = true; scene.add(drum);
    for (const yy of [.18, .62]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.345, .024, 7, 26), metalMat); ring.rotation.x = Math.PI / 2; ring.position.set(4.45, yy, .25); scene.add(ring); }
  }
  // street lamp outside
  const metal = darkMetal();
  cyl(.07, .1, 4.7, metal, 5.8, 2.35, 2.6, 0, 0, 12);
  cyl(.06, .06, 1.1, metal, 5.3, 4.66, 2.6, 0, Math.PI / 2, 10);
  const lampHead = new THREE.Mesh(new THREE.SphereGeometry(.17, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffd18a })); lampHead.position.set(4.72, 4.68, 2.6); scene.add(lampHead);
  const spot = new THREE.SpotLight(0xffc680, 55, 12, .7, .6, 2); spot.position.set(4.72, 4.6, 2.6); spot.target.position.set(3.2, 0, 2.6); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); scene.add(spot); scene.add(spot.target);
  glow(4.72, 4.68, 2.6, 2.2, 0xffcb83, .85);
  // cool cone under the street lamp
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc680, transparent: true, opacity: .028, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  cone.position.set(4.72, 2.4, 2.6); scene.add(cone);
  // fence + reeds
  fence(6.3, 9.5, 1.8, 1.0);
  for (const [x, z] of [[-7.2, 1.2], [7.4, 2.5], [-6.0, 2.8]]) tree(x, z, 3.6);
  // drag marks leading in through the front and across the wet floor
  const drag = new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 1, transparent: true, opacity: .62 });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.085 + (i % 2) * .035, 5.6 - i * .35), drag);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -.26 + i * .02; m.position.set(-.42 + i * .18, .018, 1.5 - i * .12); scene.add(m);
  }
  // wet straw / mud by the door
  for (let i = 0; i < 14; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(.03 + (i % 3) * .02, .34 + (i % 4) * .06), drag); s.rotation.x = -Math.PI / 2; s.rotation.z = i * .7; s.position.set(-1.9 + (i % 7) * .22, .02, 2.7 + (i % 3) * .28); scene.add(s); }

  rain(360); rainFront(330);
  ART.mist(.5, .42, 2.4, 9, .08, 0xb9c3c8); ART.mist(-2.9, .45, .4, 6, .07, 0xb9c3c8);
  dustMotes(48, [-4, 4], [.4, 2.8], [-1, 4], 0xb9c6d0, .2, .018);
  camera.position.set(-1.55, 2.18, 8.2); camera.lookAt(.15, 1.32, -.15); camera.fov = 43;
  camera.updateProjectionMatrix();
}

function ledgerTexture(kind = 'ledger') {
  return ART.artCanvas(640, 460, (g, w, h) => {
    ART.paperMottle(g, w, h, 47, '#d2c093');
    g.strokeStyle = 'rgba(75,78,70,.42)'; g.lineWidth = 1.5;
    for (let y = 66; y < h - 24; y += 30) { g.beginPath(); g.moveTo(28, y); g.lineTo(w - 28, y); g.stroke(); }
    g.strokeStyle = 'rgba(120,60,40,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(155, 28); g.lineTo(155, h - 24); g.stroke(); g.beginPath(); g.moveTo(360, 28); g.lineTo(360, h - 24); g.stroke();
    g.fillStyle = 'rgba(40,32,24,.82)'; g.font = '600 28px "KaiTi","STKaiti",serif'; g.textAlign = 'center';
    ['日期', '事由', '经手'].forEach((t, i) => g.fillText(t, [88, 255, 478][i], 46));
    g.font = '24px "KaiTi","STKaiti",serif'; g.fillStyle = 'rgba(40,32,24,.72)';
    const rows = kind === 'grain'
      ? [['十二月三日', '补写第七名', '万'], ['十二月四日', '救济粮核销', '郝'], ['十二月五日', '善后款入账', '邵'], ['十二月六日', '祝小满查表', '']]
      : [['十一月廿八', '井台案卷宗', '林'], ['十一月廿九', '车库案证物', '郝'], ['十一月三十', '书房自首状', '闻'], ['十二月一日', '第七个名字', '万']];
    rows.forEach((row, i) => row.forEach((t, k) => g.fillText(t, [88, 255, 478][k], 96 + i * 62)));
    g.strokeStyle = 'rgba(155,45,35,.8)'; g.lineWidth = 3;
    g.beginPath(); g.arc(568, 344, 42, 0, 6.3); g.stroke(); g.fillStyle = 'rgba(155,45,35,.7)'; g.font = '600 24px "KaiTi",serif'; g.fillText('核', 568, 352);
  });
}

function familyPhotoTexture() {
  return ART.artCanvas(420, 520, (g, w, h) => {
    g.fillStyle = '#c8b58d'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 40, 0, 440); gr.addColorStop(0, '#75624c'); gr.addColorStop(.45, '#a58d6c'); gr.addColorStop(1, '#6a5842'); g.fillStyle = gr; g.fillRect(34, 34, w - 68, 400);
    const r = rnd(83);
    // softly lit backdrop of the old courthouse yard
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(228,214,185,${.07 + r() * .08})`; g.fillRect(34, 70 + i * 21, w - 68, 9 + r() * 10); }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,240,210' : '40,28,18'},${.025 + r() * .05})`; g.beginPath(); g.arc(34 + r() * (w - 68), 34 + r() * 400, 2 + r() * 12, 0, 6.3); g.fill(); }
    // a father in a cap, a mother with short hair, and a small child in front
    const person = (x, y, sw, sh, head, cap) => {
      g.fillStyle = 'rgba(34,27,21,.92)';
      g.beginPath(); g.moveTo(x - sw, y + sh * .48); g.quadraticCurveTo(x - sw * .92, y + head * 1.5, x - head * .78, y + head * .88); g.lineTo(x + head * .78, y + head * .88); g.quadraticCurveTo(x + sw * .92, y + head * 1.5, x + sw, y + sh * .48); g.lineTo(x + sw * 1.1, y + sh); g.lineTo(x - sw * 1.1, y + sh); g.closePath(); g.fill();
      g.beginPath(); g.arc(x, y, head, 0, 6.3); g.fill();
      if (cap) { g.fillRect(x - head * 1.42, y - head * .92, head * 2.84, head * .38); g.beginPath(); g.ellipse(x, y - head * .92, head * 1.45, head * .38, 0, 0, 6.3); g.fill(); }
    };
    person(130, 226, 50, 196, 36, true); person(288, 232, 47, 188, 34, false); person(208, 326, 32, 115, 26, false);
    g.fillStyle = 'rgba(210,190,153,.14)'; g.fillRect(34, 34, w - 68, 400);
    // faded white border and a handwritten date
    g.strokeStyle = 'rgba(236,221,190,.92)'; g.lineWidth = 13; g.strokeRect(34, 34, w - 68, 400);
    g.strokeStyle = 'rgba(65,45,28,.35)'; g.lineWidth = 1.5; g.strokeRect(42, 42, w - 84, 384);
    for (let i = 0; i < 28; i++) { g.strokeStyle = `rgba(245,230,205,${.03 + r() * .08})`; g.lineWidth = 1; g.beginPath(); g.moveTo(34, 34 + r() * 400); g.lineTo(w - 34, 34 + r() * 400); g.stroke(); }
    g.fillStyle = 'rgba(52,35,20,.82)'; g.font = '600 27px "KaiTi","STKaiti",serif'; g.textAlign = 'center'; g.fillText('一九七六年 · 城关', w / 2, 482);
    g.font = '21px "KaiTi",serif'; g.fillStyle = 'rgba(52,35,20,.62)'; g.fillText('素梅 留', w / 2, 512);
  });
}

function childDrawingTexture() {
  return ART.artCanvas(520, 620, (g, w, h) => {
    ART.paperMottle(g, w, h, 67, '#d7c8a4');
    g.strokeStyle = '#c2542f'; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.arc(410, 112, 52, 0, 6.3); g.stroke();
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.3; g.beginPath(); g.moveTo(410 + Math.cos(a) * 72, 112 + Math.sin(a) * 72); g.lineTo(410 + Math.cos(a) * 98, 112 + Math.sin(a) * 98); g.stroke(); }
    g.strokeStyle = '#4c6a4a'; g.lineWidth = 10; g.strokeRect(110, 300, 220, 170); g.beginPath(); g.moveTo(82, 305); g.lineTo(220, 205); g.lineTo(360, 305); g.stroke(); g.strokeRect(195, 380, 58, 90);
    const kid = (x, y, c) => { g.strokeStyle = c; g.lineWidth = 10; g.beginPath(); g.arc(x, y, 28, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(x, y + 28); g.lineTo(x, y + 108); g.moveTo(x - 50, y + 62); g.lineTo(x + 50, y + 62); g.moveTo(x, y + 108); g.lineTo(x - 34, y + 158); g.moveTo(x, y + 108); g.lineTo(x + 34, y + 158); g.stroke(); };
    kid(105, 500, '#3f5470'); kid(242, 500, '#8f3a32'); kid(378, 500, '#4a7154');
    g.strokeStyle = '#5d7b45'; g.lineWidth = 7; for (const fx of [70, 450]) { g.beginPath(); g.moveTo(fx, 596); g.lineTo(fx, 545); g.stroke(); g.fillStyle = '#cc6c4a'; g.beginPath(); g.arc(fx, 536, 17, 0, 6.3); g.fill(); }
    g.fillStyle = '#4b3a2b'; g.font = '600 44px "KaiTi","STKaiti",serif'; g.fillText('妈妈和我', 92, 74);
    g.fillStyle = 'rgba(75,58,43,.7)'; g.font = '25px "KaiTi",serif'; g.fillText('小满 画', 392, 592);
  });
}

function buildInteriorV2(which) {
  const isCab = which === 'cabinet';
  const isLast = which === 'lastpage';
  const isTwo = which === 'two';
  return (async () => {
    await envRig(isCab ? 'abandoned_workshop' : 'industrial_wooden_attic', { envIntensity: .36, background: false, bgColor: isLast ? 0x120f0c : 0x080808 });
    renderer.toneMappingExposure = isLast ? .98 : isCab ? .84 : .82;
    scene.fog = new THREE.FogExp2(isLast ? 0x1a1612 : 0x0a0b0c, .016);
    scene.add(new THREE.HemisphereLight(isLast ? 0xa79b8e : 0x728295, isLast ? 0x4b3524 : 0x322215, isLast ? .58 : .42));
    const fill = new THREE.PointLight(isLast ? 0xb3b6bd : 0x8fa9c2, isLast ? 15 : 13, 16, 2); fill.position.set(4.0, 3.6, 4.4); scene.add(fill);
    const wood = pbr('wood_floor_worn', [4.2, 3.2], isLast ? 0x927b5b : 0x8d7858, 1.2, .45);
    const woodDark = pbr('dark_wooden_planks', [4, 2], isLast ? 0x735e42 : 0x6e5b40, 1.2, .45);
    const wall = pbr('plastered_wall', [3, 2], isLast ? 0x71644f : isCab ? 0x5c5345 : 0x655c4e, 1.15, .4);
    plane(15, 11, wood, 0, 0, .4);
    box(13, 4.6, .3, wall, 0, 2.3, -2.6);
    box(.3, 4.6, 8, wall, -5.5, 2.3, .4);
    box(.3, 4.6, 8, wall, 5.5, 2.3, .4);
    box(13, .25, 7, woodDark, 0, 4.45, .6);
    for (const z of [-2.2, -1.0, .2, 1.4, 2.6]) box(13, .16, .18, woodDark, 0, 4.28, z);
    // dado panelling and baseboard
    box(13, 1.04, .11, woodDark, 0, .52, -2.43);
    box(13, .12, .17, woodDark, 0, 1.08, -2.42);
    box(13, .14, .18, woodDark, 0, .07, -2.41);
    for (let i = -5; i <= 5; i++) box(.085, 1.0, .13, wood, i * 1.2, .53, -2.40);
    // window on the back wall
    const winW = 3.25, winH = 2.05, winX = isCab ? -2.85 : 2.45, winY = 2.05;
    const mood = isLast ? 'morning' : isCab ? 'predawn' : 'night';
    const view = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: ART.windowTexture(mood), color: isLast ? 0xffffff : 0xc5c0b0 }));
    view.position.set(winX, winY, -2.43); scene.add(view);
    const frameMat = new THREE.MeshStandardMaterial({ map: woodTexture('#2a1e13', [2, 1]), roughness: .84 });
    for (const x of [winX - winW / 2, winX + winW / 2]) box(.16, winH + .34, .24, frameMat, x, winY, -2.38);
    for (const y of [winY - winH / 2, winY + winH / 2]) box(winW + .34, .17, .24, frameMat, winX, y, -2.38);
    box(.075, winH, .1, frameMat, winX, winY, -2.34);
    box(winW, .075, .1, frameMat, winX, winY, -2.34);
    // window sill with a few small things
    box(winW + .26, .075, .28, frameMat, winX, winY - winH / 2 - .12, -2.27);
    // curtains with folds and tie-backs
    const curtCol = isLast ? 0x4a3121 : isCab ? 0x3a2319 : 0x3b2920;
    const cw = isLast ? .55 : .62;
    for (const x of [winX - winW / 2 - .22, winX + winW / 2 + .22]) {
      const cg = new THREE.PlaneGeometry(cw, winH + .42, 10, 12);
      const cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 19 + cp.getY(i) * 2) * .055);
      cp.needsUpdate = true; cg.computeVertexNormals();
      const m = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: curtCol, roughness: .96, side: THREE.DoubleSide }));
      m.position.set(x, winY, -2.12); m.castShadow = true; scene.add(m);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(cw, .07, .13), new THREE.MeshStandardMaterial({ color: 0x8d6f43, roughness: .7 })); tie.position.set(x, winY - .22, -2.11); scene.add(tie);
    }
    const shaftCol = isLast ? 0xffcf9d : isCab ? 0xd7b58f : 0x9fb9d4;
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(2.4, 6.4, 32, 1, true), new THREE.MeshBasicMaterial({ color: shaftCol, transparent: true, opacity: isLast ? .045 : isCab ? .026 : .034, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    shaft.position.set(winX - .8, 2.0, -.5); shaft.rotation.z = -.45; shaft.rotation.x = .55; scene.add(shaft);
    const cool = new THREE.SpotLight(shaftCol, isLast ? 46 : isCab ? 26 : 34, 13, .64, .58, 2);
    cool.position.set(winX, winY + .8, -2.1); cool.target.position.set(winX - .7, 0, .95); cool.castShadow = true; cool.shadow.mapSize.set(1024, 1024); scene.add(cool); scene.add(cool.target);

    // warm pendant lamp over the room
    {
      const px = isTwo ? -.38 : isLast ? .15 : -.1, pz = isTwo ? -.25 : isLast ? -.35 : .15;
      cyl(.012, .012, .85, darkMetal(), px, 3.95, pz, 0, 0, 6);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(.34, .25, 24, 1, true), new THREE.MeshStandardMaterial({ color: isLast ? 0x6d5a3f : 0x2f3a33, roughness: .62, metalness: .28, side: THREE.DoubleSide })); shade.position.set(px, 3.52, pz); scene.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe2b0 })); bulb.position.set(px, 3.42, pz); scene.add(bulb);
      warmLight(px, 3.36, pz, isLast ? 18 : isTwo ? 9 : 12, 7.5, 0xffbf83);
      glow(px, 3.42, pz, 1.05, 0xffc98c, .5);
    }

    // rug, wall art, clock and small framed keepsakes
    if (isLast) {
      ART.rug(.25, .55, 5.7, 3.6, 'red');
      ART.wallFrame(-3.2, 2.92, -2.42, .84, .6, ART.certificateTexture('优秀教师', '韩素梅同志在教学工作中成绩显著，特发此状。', { issuer: '城关镇中心小学', date: '一九七五年九月' }));
      ART.wallFrame(-2.33, 2.88, -2.42, .46, .58, familyPhotoTexture(), { frame: '#4a3420', fw: .055 });
      ART.wallPoster(-1.32, 2.97, -2.42, 1.26, .74, 'study');
      ART.wallFrame(-.36, 2.88, -2.42, .5, .62, childDrawingTexture(), { frame: '#6b4b2b', fw: .04 });
      ART.wallClock(5.05, 3.08, -2.42, 7, 10);
    } else if (isCab) {
      ART.rug(.25, .55, 5.6, 3.5, 'green');
      ART.wallFrame(.35, 2.98, -2.42, .88, .62, ART.certificateTexture('先进工作者', '在一九七六年度档案整理工作中表现突出。', { issuer: '城关镇人民政府', date: '一九七六年十一月' }));
      ART.wallCalligraphy(1.42, 2.83, -2.42, .58, 1.46, '清正廉明');
      ART.wallClock(2.36, 3.1, -2.42, 6, 5);
    } else {
      ART.rug(.25, .55, 5.7, 3.6, 'red');
      ART.wallCalligraphy(-1.38, 2.9, -2.42, .62, 1.56, '明察秋毫');
      ART.wallFrame(-.48, 2.86, -2.42, .82, .58, ART.certificateTexture('先进工作者', '在一九七六年度审判工作中表现突出。', { issuer: '城关镇人民法院', date: '一九七六年十一月' }));
      ART.wallClock(-2.32, 3.08, -2.42, 11, 5);
    }

    if (isTwo) {
      // desk, two chairs and two cups: the case about two confessions
      await addModel('wooden_table_02', { x: -.15, z: -.75, y: 0, ry: .03, scale: 1.65, env: .75 });
      await addModel('vintage_oil_lamp', { x: -.64, z: -.9, y: .8, scale: 1.32, env: .8 });
      await addModel('binder_notebook', { x: -.05, z: -.7, y: .81, ry: -.3, scale: 1.05, env: .7 });
      await addModel('book_encyclopedia_set_01', { x: -.78, z: -1.12, y: .8, ry: -.14, scale: 1.05, env: .8 });
      await addModel('painted_wooden_chair_02', { x: 1.62, z: 1.05, y: 0, ry: -.72, scale: 1.05, env: .8 });
      await addModel('painted_wooden_chair_02', { x: -1.72, z: 1.12, y: 0, ry: .62, scale: 1.02, env: .8 });
      // bookshelf on the left: statute volumes and case records
      box(.5, 2.4, 2.4, woodDark, -4.55, 1.25, -1.1);
      for (const y of [.55, 1.15, 1.75, 2.3]) box(.08, .07, 2.35, wood, -4.27, y, -1.1);
      {
        const rr = rnd(12);
        for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
          if (row === 3 && i > 5) continue;
          const h = .34 + rr() * .22;
          box(.22 + rr() * .08, h, .12, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.055 + rr() * .055, .3, .15 + rr() * .13), roughness: .9 }), -4.25, .62 + row * .59 + h / 2, -2.03 + i * .25);
        }
        for (let i = 0; i < 3; i++) box(.55, .06, .4, new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: .88 }), -2.0 + i * .04, .04 + i * .06, -1.7 + i * .03, .2 + i * .07);
      }
      // open ledger with columns, red seal and a fountain pen
      {
        const b = new THREE.Mesh(new THREE.BoxGeometry(.86, .035, .58), new THREE.MeshStandardMaterial({ color: 0x3f2b1b, roughness: .8 })); b.position.set(.28, .808, -.2); b.rotation.y = -.16; b.castShadow = true; scene.add(b);
        const page = new THREE.Mesh(new THREE.PlaneGeometry(.8, .53), new THREE.MeshStandardMaterial({ map: ledgerTexture('court'), roughness: .94 })); page.rotation.x = -Math.PI / 2; page.rotation.z = -.16; page.position.set(.28, .83, -.2); scene.add(page);
        cyl(.012, .012, .2, new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: .3, metalness: .5 }), .67, .85, .08, 0, Math.PI / 2, 8);
        const pen = new THREE.Mesh(new THREE.CylinderGeometry(.015, .012, .2, 9), new THREE.MeshStandardMaterial({ color: 0x7e2020, roughness: .3, metalness: .2 })); pen.position.set(.74, .846, -.1); pen.rotation.z = Math.PI / 2; pen.rotation.y = .35; scene.add(pen);
      }
      // two porcelain cups, positioned on the two sides of the desk
      const porcelain = new THREE.MeshStandardMaterial({ color: 0xd9ceb6, roughness: .32, metalness: .02 });
      const tea = new THREE.MeshStandardMaterial({ color: 0x4c2d16, roughness: .28 });
      for (const [cx, cz, full] of [[-.44, -.4, true], [.72, -.6, false]]) {
        cyl(.072, .056, .085, porcelain, cx, .845, cz, 0, 0, 22);
        cyl(.058, .053, .012, full ? tea : new THREE.MeshStandardMaterial({ color: 0x2c2017, roughness: .5 }), cx, .89, cz, 0, 0, 22);
        cyl(.105, .105, .012, porcelain, cx, .805, cz, 0, 0, 22);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(.052, .01, 8, 18), porcelain); handle.position.set(cx + .083, .85, cz); handle.rotation.y = Math.PI / 2; scene.add(handle);
      }
      // papers on the floor, a small stack of case files, and an ink-stained blot
      const paper = new THREE.MeshStandardMaterial({ color: 0xcab891, roughness: .95, side: THREE.DoubleSide });
      [[-1.15, .36, .95, -.5], [.22, .28, 1.58, -.42], [1.05, .32, 1.78, .2], [-.52, .34, 1.32, -.1], [1.62, .26, 1.35, .55]].forEach(([x, w, z, ry]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.1, w * .72), paper); p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, .022, z); p.receiveShadow = true; scene.add(p); });
      for (let i = 0; i < 3; i++) box(.56, .07, .42, new THREE.MeshStandardMaterial({ color: i === 1 ? 0x4c3b2a : 0x5b4530, roughness: .88 }), -2.32 + i * .04, .04 + i * .065, -1.05 + i * .03, .12 + i * .08);
      // the noose: heavier rope, a proper knot and an angled shaft of cold window light
      const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8f744a, roughness: .98 });
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(2.18, 4.28, -1.12), new THREE.Vector3(2.08, 3.25, -1.0), new THREE.Vector3(2.04, 2.55, -.94)]);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .036, 9), ropeMat));
      const loop = new THREE.Mesh(new THREE.TorusGeometry(.22, .036, 10, 36), ropeMat); loop.position.set(2.04, 2.34, -.94); loop.rotation.y = .55; loop.rotation.x = .08; loop.castShadow = true; scene.add(loop);
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(.034, .028, .38, 8), ropeMat); tail.position.set(2.14, 2.06, -.91); tail.rotation.z = .14; scene.add(tail);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(.085, 10, 8), ropeMat); knot.position.set(2.07, 2.56, -.94); scene.add(knot);
      // a tiny evidence envelope and magnifier on the floor by the left chair
      const env = new THREE.Mesh(new THREE.PlaneGeometry(.34, .24), new THREE.MeshStandardMaterial({ color: 0xbfa77e, roughness: .95 })); env.rotation.x = -Math.PI / 2; env.rotation.z = .5; env.position.set(-1.12, .025, 1.82); scene.add(env);
      warmLight(-.64, 1.3, -.9, 16, 5.5, 0xffb066);
      glow(-.64, 1.32, -.88, 1.05, 0xffb066, .55);
      dustMotes(62, [-2.6, 2.8], [.9, 2.9], [-1.6, 2.2], 0xe3c08c, .28, .014);
      camera.position.set(.12, 1.6, 5.2); camera.lookAt(.02, 1.14, -.55); camera.fov = 42;
    } else if (!isCab) {
      // -- lastpage: 韩素梅's living room at seven in the morning, grey-blue dawn outside, lamp still lit
      await addModel('wooden_table_02', { x: -.15, z: -.75, y: 0, ry: .03, scale: 1.65, env: .75 });
      await addModel('vintage_oil_lamp', { x: -.64, z: -.9, y: .8, scale: 1.32, env: .8 });
      await addModel('binder_notebook', { x: .0, z: -.74, y: .81, ry: -.4, scale: 1.0, env: .7 });
      await addModel('book_encyclopedia_set_01', { x: .72, z: -1.12, y: .8, ry: -.24, scale: 1.08, env: .8 });
      await addModel('painted_wooden_chair_02', { x: 1.42, z: 1.2, y: 0, ry: -.62, scale: 1.05, env: .8 });
      // a child's open exercise book, red pen and an apple on the teacher's desk
      {
        const page = new THREE.Mesh(new THREE.PlaneGeometry(.62, .405), new THREE.MeshStandardMaterial({ map: ART.openExerciseTexture(), roughness: .94, side: THREE.DoubleSide }));
        page.rotation.x = -Math.PI / 2; page.rotation.z = .07; page.position.set(-.12, .827, -.16); scene.add(page);
        const pen = new THREE.Mesh(new THREE.CylinderGeometry(.013, .011, .21, 9), new THREE.MeshStandardMaterial({ color: 0xa02b24, roughness: .32, metalness: .2 })); pen.position.set(.2, .85, .08); pen.rotation.z = Math.PI / 2; pen.rotation.y = .45; scene.add(pen);
        const apple = new THREE.Mesh(new THREE.SphereGeometry(.09, 18, 14), new THREE.MeshStandardMaterial({ color: 0x8f2e25, roughness: .38 })); apple.scale.y = .9; apple.position.set(-.97, .9, -.28); apple.castShadow = true; scene.add(apple);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(.007, .009, .06, 6), new THREE.MeshStandardMaterial({ color: 0x4d3b22, roughness: .9 })); stem.position.set(-.97, 1.0, -.28); scene.add(stem);
      }
      // two tea cups with steam, the green thermos, torn half-page and tin box
      {
        const porcelain = new THREE.MeshStandardMaterial({ color: 0xd9ceb6, roughness: .34, metalness: .02 });
        const teaMat = new THREE.MeshStandardMaterial({ color: 0x4c2d16, roughness: .28 });
        const cup = (x, z, full) => {
          cyl(.075, .058, .085, porcelain, x, .845, z, 0, 0, 24);
          cyl(.06, .055, .012, full ? teaMat : new THREE.MeshStandardMaterial({ color: 0x2c2017, roughness: .5 }), x, .89, z, 0, 0, 24);
          cyl(.11, .11, .012, porcelain, x, .805, z, 0, 0, 24);
          const handle = new THREE.Mesh(new THREE.TorusGeometry(.055, .01, 8, 18), porcelain); handle.position.set(x + .085, .85, z); handle.rotation.y = Math.PI / 2; scene.add(handle);
        };
        cup(.4, -.34, true); cup(-.34, -.42, false);
        smokePuff(.4, 1.06, -.34, .42, .1); smokePuff(.45, 1.26, -.34, .6, .06);
        const flaskBody = new THREE.MeshStandardMaterial({ color: 0x34493d, roughness: .4, metalness: .25 });
        const flaskCap = new THREE.MeshStandardMaterial({ color: 0xb9ad8d, roughness: .5, metalness: .15 });
        cyl(.105, .12, .42, flaskBody, .85, .86, -.62, 0, 0, 24);
        cyl(.075, .085, .09, flaskCap, .85, 1.12, -.62, 0, 0, 24);
        const flaskHandle = new THREE.Mesh(new THREE.TorusGeometry(.11, .018, 8, 22, Math.PI), flaskBody); flaskHandle.position.set(.85, .98, -.62); flaskHandle.rotation.y = Math.PI / 2; flaskHandle.rotation.z = Math.PI / 2; scene.add(flaskHandle);
        const torn = new THREE.Mesh(new THREE.PlaneGeometry(.42, .55), paperMat()); torn.rotation.x = -Math.PI / 2; torn.rotation.z = .22; torn.position.set(.34, .845, -.13); scene.add(torn);
        const tornEdge = new THREE.Mesh(new THREE.PlaneGeometry(.12, .55), new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: .95 })); tornEdge.rotation.x = -Math.PI / 2; tornEdge.rotation.z = .22; tornEdge.position.set(.565, .847, -.19); scene.add(tornEdge);
        for (const [x, z, ry] of [[.8, .92, .4], [1.15, 1.42, -.25], [-.35, 1.1, .15], [.38, 1.2, -.5]]) { const scrap = new THREE.Mesh(new THREE.PlaneGeometry(.3, .21), paperMat()); scrap.rotation.x = -Math.PI / 2; scrap.rotation.z = ry; scrap.position.set(x, .025, z); scene.add(scrap); }
        box(.34, .12, .24, new THREE.MeshStandardMaterial({ color: 0x594a36, roughness: .48, metalness: .35 }), -.95, .9, -.45, .25);
      }
      // a sewing basket by the chair, yarn, folded cloth, and the child's old satchel
      {
        const wicker = new THREE.MeshStandardMaterial({ color: 0x74562f, roughness: .95, side: THREE.DoubleSide });
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(.24, .18, .28, 20, 1, true), wicker); basket.position.set(1.92, .15, 1.78); basket.castShadow = true; scene.add(basket);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(.24, .025, 8, 24), new THREE.MeshStandardMaterial({ color: 0x4b371f, roughness: .9 })); rim.rotation.x = Math.PI / 2; rim.position.set(1.92, .29, 1.78); scene.add(rim);
        const yarn = new THREE.Mesh(new THREE.SphereGeometry(.105, 14, 12), new THREE.MeshStandardMaterial({ color: 0x8c4a36, roughness: .97 })); yarn.position.set(1.86, .335, 1.74); scene.add(yarn);
        const yarn2 = new THREE.Mesh(new THREE.SphereGeometry(.08, 14, 12), new THREE.MeshStandardMaterial({ color: 0x4a6054, roughness: .97 })); yarn2.position.set(2.02, .32, 1.86); scene.add(yarn2);
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(.62, .48), new THREE.MeshStandardMaterial({ color: 0x6f4f3c, roughness: .98, side: THREE.DoubleSide })); cloth.rotation.x = -Math.PI / 2; cloth.rotation.z = -.25; cloth.position.set(.9, .022, 1.92); scene.add(cloth);
        // old school satchel leaning against the bookshelf
        const leather = new THREE.MeshStandardMaterial({ color: 0x4d3824, roughness: .76 });
        const satchel = new THREE.Mesh(new THREE.BoxGeometry(.52, .36, .19), leather); satchel.position.set(-2.15, .22, -1.98); satchel.rotation.x = -.23; satchel.castShadow = true; scene.add(satchel);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(.54, .15, .05), new THREE.MeshStandardMaterial({ color: 0x5d452d, roughness: .74 })); flap.position.set(-2.15, .36, -2.06); flap.rotation.x = -.23; scene.add(flap);
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(.07, .08, .025), new THREE.MeshStandardMaterial({ color: 0x9f8350, roughness: .35, metalness: .65 })); buckle.position.set(-2.15, .27, -2.11); scene.add(buckle);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(.2, .018, 6, 22, Math.PI * 1.15), leather); strap.position.set(-2.15, .3, -2.0); strap.rotation.z = .2; scene.add(strap);
      }
      // a small stack of the child's exercise books on the desk
      ART.book(-.94, .826, -.12, .34, .04, .25, 0x4a6b52, .12); ART.book(-.93, .866, -.11, .33, .036, .24, 0x7a4a34, -.06); ART.book(-.92, .902, -.12, .32, .034, .23, 0x455a70, .2);
      // bookshelf left, fuller and with a small basket and framed photo on it
      box(.5, 2.4, 2.4, woodDark, -4.55, 1.25, -1.1);
      for (const y of [.55, 1.15, 1.75, 2.3]) box(.08, .07, 2.35, wood, -4.27, y, -1.1);
      const r = rnd(3);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 8; i++) {
        if (row === 3 && i > 5) continue;
        const h = .34 + r() * .22;
        box(.22 + r() * .08, h, .12, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(.06 + r() * .05, .32, .16 + r() * .12), roughness: .9 }), -4.25, .62 + row * .59 + h / 2, -2.03 + i * .25);
      }
      const globe = new THREE.Mesh(new THREE.SphereGeometry(.16, 18, 14), new THREE.MeshStandardMaterial({ color: 0x5e7a78, roughness: .55, metalness: .15 })); globe.position.set(-4.29, 2.25, -.72); scene.add(globe);
      const globeStand = new THREE.Mesh(new THREE.TorusGeometry(.17, .018, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8f7549, roughness: .45, metalness: .5 })); globeStand.position.set(-4.29, 2.25, -.72); globeStand.rotation.y = Math.PI / 2; globeStand.rotation.z = Math.PI; scene.add(globeStand);
      dustMotes(70, [-2.4, 2.8], [.9, 2.8], [-1.5, 2.3], 0xffdfae, .3, .014);
      warmLight(-.64, 1.3, -.9, 15, 5.8, 0xffb066);
      glow(-.64, 1.32, -.88, 1.05, 0xffb066, .58);
      camera.position.set(.42, 1.55, 5.15); camera.lookAt(.08, 1.06, -.6); camera.fov = 42;
    } else {
      // -- cabinet: 法院后院存放旧卷宗的房间；第三层抽屉开着，左边火盆里烧着纸
      const cab = await addModel('vintage_wooden_drawer_01', { x: .55, z: -.9, y: 0, ry: -.08, scale: 1.35, env: .8 });
      const d3 = cab.getObjectByName('vintage_wooden_drawer_01_drawer03');
      if (d3) d3.position.z += .62;
      await addModel('vintage_cabinet_01', { x: -2.2, z: -1.7, y: 0, ry: .18, scale: 1.05, env: .7 });
      await addModel('painted_wooden_chair_02', { x: 2.35, z: 1.3, y: 0, ry: -.55, scale: 1.05, env: .8 });
      await addModel('vintage_oil_lamp', { x: 3.2, z: -.7, y: .86, scale: 1.0, env: .8 });
      await addModel('wooden_table_02', { x: 3.15, z: -.95, y: 0, ry: .2, scale: .9, env: .8 });
      // folders and papers spilling out of the third drawer and across the floor
      for (const [x, y, z, ry] of [[.94, .82, -.35, .16], [1.08, .86, -.28, -.12], [.62, .8, -.24, .34]]) {
        const folder = new THREE.Mesh(new THREE.BoxGeometry(.36, .04, .28), new THREE.MeshStandardMaterial({ color: 0x8b6e46, roughness: .93 })); folder.position.set(x, y, z); folder.rotation.y = ry; folder.rotation.x = .1; folder.castShadow = true; scene.add(folder);
      }
      // scorched papers on the floor
      for (const [x, z, ry, w] of [[-.55, 1.25, .25, .62], [.5, 1.55, -.2, .62], [.15, 1.02, .55, .42], [-1.35, 1.62, -.4, .38]]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .68), new THREE.MeshStandardMaterial({ color: 0xad946b, roughness: .96, side: THREE.DoubleSide })); p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, .022, z); p.receiveShadow = true; scene.add(p);
        const burn = new THREE.Mesh(new THREE.CircleGeometry(w * .24, 16), new THREE.MeshBasicMaterial({ color: 0x2a1c11, transparent: true, opacity: .8 })); burn.rotation.x = -Math.PI / 2; burn.position.set(x + w * .24, .024, z + w * .1); scene.add(burn);
      }
      // iron brazier with glowing coals, charred folder remnants and a thin column of smoke
      {
        const iron = new THREE.MeshStandardMaterial({ color: 0x1d1c19, roughness: .55, metalness: .55 });
        const bx = -3.86, bz = .38;
        const bowlPts = [new THREE.Vector2(.05, 0), new THREE.Vector2(.42, .02), new THREE.Vector2(.58, .22), new THREE.Vector2(.64, .34), new THREE.Vector2(.62, .36)].map(p => p);
        const bzMesh = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 30), iron); bzMesh.position.set(bx, .34, bz); bzMesh.castShadow = true; scene.add(bzMesh);
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .5; const leg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .38, 8), iron); leg.position.set(bx + Math.cos(a) * .42, .19, bz + Math.sin(a) * .42); leg.rotation.z = Math.cos(a) * .15; leg.rotation.x = -Math.sin(a) * .15; scene.add(leg); }
        const coals = new THREE.MeshStandardMaterial({ color: 0x3a1c0d, roughness: .9, emissive: new THREE.Color(0xff5a18), emissiveIntensity: 1.5 });
        for (let i = 0; i < 18; i++) { const a = i * 1.9; const m = new THREE.Mesh(new THREE.SphereGeometry(.045 + (i % 3) * .016, 7, 6), coals); m.scale.y = .7; m.position.set(bx + Math.cos(a) * (.1 + (i % 5) * .055), .66 + (i % 4) * .022, bz + Math.sin(a) * (.12 + (i % 3) * .05)); scene.add(m); }
        // curled, half-burnt sheets sticking out of the brazier
        for (let i = 0; i < 4; i++) { const a = -.4 + i * .55; const p = new THREE.Mesh(new THREE.PlaneGeometry(.34, .46, 4, 6), new THREE.MeshStandardMaterial({ color: i === 1 ? 0x8f5d32 : 0x2a2119, roughness: .97, side: THREE.DoubleSide, emissive: new THREE.Color(0x5a2408), emissiveIntensity: .3 })); p.position.set(bx + Math.cos(a) * .3, .75, bz + Math.sin(a) * .28); p.rotation.x = -.85; p.rotation.z = a + .2; const pp = p.geometry.attributes.position; for (let k = 0; k < pp.count; k++) pp.setZ(k, Math.sin(pp.getX(k) * 11) * .035); pp.needsUpdate = true; p.geometry.computeVertexNormals(); scene.add(p); }
        const ash = new THREE.Mesh(new THREE.SphereGeometry(.55, 22, 12), new THREE.MeshStandardMaterial({ color: 0x191612, roughness: 1, transparent: true, opacity: .9 })); ash.scale.set(1.2, .12, .9); ash.position.set(bx + .15, .07, bz + .2); scene.add(ash);
        smokePuff(bx, 1.22, bz, 1.1, .22); smokePuff(bx - .12, 1.9, bz - .1, 1.6, .15); smokePuff(bx - .05, 2.75, bz - .15, 2.2, .1); smokePuff(bx + .08, 3.55, bz - .2, 2.9, .06);
        sparks(bx, .58, bz, 46);
        warmLight(bx, .72, bz, 20, 6.8, 0xff7c3d);
        glow(bx, .55, bz, 1.85, 0xff8a45, .6);
        glow(bx, .38, bz, .95, 0xffc07a, .65);
      }
      // a few archive boxes and a broken lock on the floor
      for (let i = 0; i < 3; i++) {
        const bx = -1.05 - (i % 2) * .62, bz = -.9 - i * .38;
        box(.62, .38, .46, new THREE.MeshStandardMaterial({ color: i === 1 ? 0x6f5b3e : 0x5d4a34, roughness: .92 }), bx, .2 + (i === 2 ? .38 : 0), bz, .15 + i * .14);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(.24, .12), new THREE.MeshStandardMaterial({ color: 0xc3ab80, roughness: .95 })); label.position.set(bx, .24 + (i === 2 ? .38 : 0), bz + .235); label.rotation.y = .15 + i * .14; scene.add(label);
      }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(.16, .2, .06), new THREE.MeshStandardMaterial({ color: 0x8a7443, roughness: .35, metalness: .7 })); lock.position.set(.42, .05, 1.02); lock.rotation.y = .5; lock.rotation.x = -1.1; lock.castShadow = true; scene.add(lock);
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(.065, .017, 7, 16, Math.PI), lock.material); shackle.position.set(.42, .12, 1.01); shackle.rotation.y = .5; scene.add(shackle);
      // a wooden bucket and a wash cloth by the cabinet
      await addModel('wooden_bucket_02', { x: -2.88, z: 1.62, y: 0, scale: .95, env: .8 });
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(.52, .36), new THREE.MeshStandardMaterial({ color: 0x7d6e55, roughness: .98, side: THREE.DoubleSide })); wash.rotation.x = -Math.PI / 2; wash.rotation.z = .4; wash.position.set(-2.32, .025, 1.8); scene.add(wash);
      dustMotes(40, [-2.5, 2.8], [.4, 2.4], [-1.2, 2.4], 0xe3c08c, .23, .013);
      warmLight(3.15, 1.35, -.95, 10, 5.4, 0xffb066);
      glow(3.15, 1.35, -.93, 1.0, 0xffb066, .6);
      camera.position.set(-.28, 1.92, 5.66); camera.lookAt(.22, 1.05, -.62); camera.fov = 43;
    }
    camera.updateProjectionMatrix();
  })();
}

async function buildSeventhV2() {
  await envRig('moonless_golf', { envIntensity: .55, background: false, bgColor: 0x0a1016 });
  renderer.toneMappingExposure = .92;
  scene.fog = new THREE.FogExp2(0x0d1217, 0.023);
  moonLight(-4, 8, -5, 2.5);
  scene.add(new THREE.HemisphereLight(0x7f93a6, 0x342518, .46));
  const fill = new THREE.PointLight(0x9fb7d0, 12, 16, 2); fill.position.set(4.0, 3.8, 4.8); scene.add(fill);
  const floor = pbr('cobblestone_floor_08', [8, 8], 0x766b59, 1.3, .35);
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
  for (let z = -2.6; z <= 2.4; z += 1.25) box(11.5, .15, .18, wood, 0, 4.12, z);
  // low stone plinth and a few wall posts
  box(11.4, .42, .16, pbr('plastered_wall', [4, 1], 0x6c6251, 1.2, .35), 0, .21, -2.81);

  // high dusty window on the left wall, with a cold shaft across the floor
  {
    const wx = -4.05, wy = 2.88, ww = 1.5, wh = 1.08;
    const view = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: ART.windowTexture('predawn'), color: 0xb9b8aa })); view.position.set(wx, wy, -2.83); scene.add(view);
    const fm = new THREE.MeshStandardMaterial({ map: woodTexture('#302216', [2, 1]), roughness: .86 });
    for (const dx of [-ww / 2, ww / 2]) box(.12, wh + .2, .2, fm, wx + dx, wy, -2.78);
    for (const dy of [-wh / 2, wh / 2]) box(ww + .24, .12, .2, fm, wx, wy + dy, -2.78);
    for (const dx of [-.38, 0, .38]) box(.045, wh, .08, wood, wx + dx, wy, -2.76);
    box(ww, .05, .08, wood, wx, wy, -2.76);
    // glazing bars in perspective
    const sp = new THREE.SpotLight(0x9fb8d0, 22, 11, .55, .6, 2); sp.position.set(wx + .2, wy + .2, -2.5); sp.target.position.set(wx + 1.4, 0, .9); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); scene.add(sp); scene.add(sp.target);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5.0, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fb8d0, transparent: true, opacity: .03, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); sh.position.set(wx + .9, 1.8, -1.2); sh.rotation.z = -.55; sh.rotation.x = .45; scene.add(sh);
  }

  // warm doorway at back and a period sign
  box(2.35, 2.5, .18, Object.assign(pbr('brown_planks_07', [1.4, 1.4], 0x9a7448, 1.2, .4), { emissive: new THREE.Color(0x2a160a), emissiveIntensity: .3 }), -1.0, 1.25, -2.82);
  const doorFrameMat = pbr('dark_wooden_planks', [1.5, 1], 0x6b563d, 1.2, .4);
  for (const x of [-2.27, .27]) box(.17, 2.75, .24, doorFrameMat, x, 1.37, -2.66);
  box(2.8, .17, .24, doorFrameMat, -1.0, 2.72, -2.66);
  box(.1, 2.5, .12, doorFrameMat, -1.0, 1.25, -2.65);
  ART.woodenSign(-1.0, 3.02, -2.62, '城关粮站', '一号仓', 1.95, .48);
  warmLight(-1.0, 1.8, -2.2, 8, 6, 0xffa45a);
  glow(-1.0, 1.6, -2.5, 2.2, 0xffa45a, .16);
  // red slogan banner and a pinned duty notice
  ART.wallBanner(4.36, 3.08, -2.8, 2.16, .53, 'grain');
  ART.wallPoster(.92, 2.05, -2.83, .56, .75, 'grain-notice');

  // hanging lantern and warm falloff on the sacks
  cyl(.015, .015, 1.3, darkMetal(), 2.6, 3.5, -.2, 0, 0, 6);
  await addModel('Lantern_01', { x: 2.6, z: -.2, y: 2.55, scale: 2.9, env: .7 });
  warmLight(2.6, 2.88, -.2, 22, 7.5, 0xffa256);
  glow(2.6, 2.88, -.18, 1.5, 0xffb066, .62);

  // ledger desk on the left
  await addModel('wooden_table_02', { x: -.3, z: -1.35, y: 0, ry: .02, scale: 1.55, env: .75 });
  {
    const ledger = new THREE.Mesh(new THREE.PlaneGeometry(.95, .66), new THREE.MeshStandardMaterial({ map: ledgerTexture('grain'), roughness: .94 })); ledger.rotation.x = -Math.PI / 2; ledger.rotation.z = -.04; ledger.position.set(-.2, .827, -1.22); ledger.castShadow = true; ledger.receiveShadow = true; scene.add(ledger);
    await addModel('binder_notebook', { x: -1.37, z: -1.32, y: .8, ry: .25, scale: .95, env: .7 });
    await addModel('vintage_oil_lamp', { x: -.92, z: -1.5, y: .8, scale: 1.0, env: .8 });
    warmLight(-.92, 1.25, -1.5, 12, 5.2, 0xffb066);
    glow(-.92, 1.25, -1.48, .9, 0xffb066, .55);
    ART.abacus(.48, .805, -1.04, .16, .36);
    // red stamp pad, seal and a couple of sample jars
    cyl(.075, .08, .035, new THREE.MeshStandardMaterial({ color: 0x7b2b24, roughness: .7 }), -.62, .845, -.9, 0, 0, 18);
    box(.11, .15, .11, wood, -.76, .87, -.93, .3);
    for (let i = 0; i < 2; i++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(.07, .075, .16, 16, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x9da99c, roughness: .15, metalness: .05, transparent: true, opacity: .5, side: THREE.DoubleSide })); jar.position.set(.22 + i * .17, .88, -1.44); scene.add(jar);
      cyl(.065, .065, .1, new THREE.MeshStandardMaterial({ color: i ? 0xa88a4d : 0x8d703f, roughness: .9 }), .22 + i * .17, .85, -1.44, 0, 0, 16);
    }
  }
  // a tired coat on the chair and boots left by the door
  await addModel('painted_wooden_chair_02', { x: -2.16, z: .78, y: 0, ry: 1.15, scale: 1.0, env: .8 });
  {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .025, 20), new THREE.MeshStandardMaterial({ color: 0x24211b, roughness: .95 })); hat.position.set(-2.1, .58, .64); scene.add(hat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.115, .14, .12, 18), new THREE.MeshStandardMaterial({ color: 0x24211b, roughness: .95 })); crown.position.set(-2.1, .65, .64); scene.add(crown);
    for (const dx of [-.13, .1]) { const boot = new THREE.Mesh(new THREE.CylinderGeometry(.07, .085, .24, 12), new THREE.MeshStandardMaterial({ color: 0x26201a, roughness: .85 })); boot.position.set(-1.75 + dx, .13, .3); boot.castShadow = true; scene.add(boot); const toe = new THREE.Mesh(new THREE.SphereGeometry(.085, 12, 8), boot.material); toe.scale.set(1, .6, 1.6); toe.position.set(-1.75 + dx, .05, .39); scene.add(toe); }
  }

  // pallet and a more believable stack of burlap grain sacks
  {
    for (let i = 0; i < 6; i++) box(3.7, .055, .2, wood, 2.28, .065, -1.38 + i * .2);
    for (const sx of [.85, 2.28, 3.7]) box(.16, .12, 1.32, wood, sx, .13, -.88);
    grainSack(1.25, -.86, .16, 1.12, .03);
    grainSack(2.27, -.9, .16, 1.16, -.04);
    grainSack(3.29, -.85, .16, 1.1, .05);
    grainSack(1.74, -.88, .94, 1.1, .08);
    grainSack(2.8, -.86, .94, 1.08, -.07);
    grainSack(2.25, -.87, 1.74, 1.06, .1);
    // one sack slumped at the front corner, torn open
    grainSack(3.62, .48, .16, .98, .5);
    grainSack(.62, -1.9, .16, .96, -.2);
  }
  // spilled grain and a heavy metal scoop
  {
    const grainMat = new THREE.MeshStandardMaterial({ color: 0x51411f, roughness: .98 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(.44, 18, 10), grainMat); mound.scale.set(1.2, .14, .75); mound.position.set(3.32, .065, .95); mound.receiveShadow = true; scene.add(mound);
    const rr = rnd(15);
    for (let i = 0; i < 150; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.018 + rr() * .012, 5, 4), grainMat); const a = rr() * 6.3, d = rr() * rr() * 1.35; m.position.set(3.42 + Math.cos(a) * d * 1.25, .035 + (1 - d) * .04, .92 + Math.sin(a) * d * .8); m.castShadow = true; scene.add(m); }
    for (let i = 0; i < 70; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.018 + rr() * .012, 5, 4), grainMat); m.position.set(1.4 + rr() * 2.8, .035, -.45 + rr() * 2.2); scene.add(m); }
    const scoop = new THREE.Mesh(new THREE.CylinderGeometry(.15, .1, .2, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x4a4b46, roughness: .42, metalness: .55, side: THREE.DoubleSide })); scoop.position.set(3.2, .13, 1.05); scoop.rotation.z = 1.25; scoop.rotation.y = .5; scene.add(scoop);
  }
  await addModel('hand_truck', { x: 4.34, z: -1.55, y: 0, ry: -.3, scale: 1.25, env: .8 });
  await addModel('wooden_crate_01', { x: -3.55, z: -.75, y: 0, ry: .3, scale: 1.6, env: .8 });
  await addModel('wooden_crate_01', { x: 4.85, z: .72, y: 0, ry: -.18, scale: 1.05, env: .8 });
  const sc = scaleProp(4.78, .32); sc.scale.setScalar(1.08);
  // a few more empty sacks folded by the crates
  grainSack(-2.98, -.62, .02, .7, .25);
  // dust, mist and a little warm haze around the lantern
  ART.mist(.4, .38, 2.6, 9, .08, 0xb6b8ac); ART.mist(-3.5, .5, -1.2, 7, .08, 0xaebac3);
  dustMotes(76, [0, 4.2], [.3, 2.5], [-1.3, 2.2], 0xffd69a, .32, .017);
  camera.position.set(.35, 2.0, 7.0); camera.lookAt(.22, 1.15, -.55); camera.fov = 43;
  camera.updateProjectionMatrix();
}

/* --------------------------------------------------------------- build */
await loadPBR();

const builders = { well: () => buildWellV2(false), menu: () => buildWellV2(true), moved: buildMovedV2, two: () => buildInteriorV2('two'), seventh: buildSeventhV2, cabinet: () => buildInteriorV2('cabinet'), lastpage: () => buildInteriorV2('lastpage') };
try {
  await builders[sceneId]();
  post();
  renderer.render(scene, camera);
  window.__ready = true;
} catch (e) {
  console.error('BUILD ERROR', e);
  window.__error = String(e && e.stack || e);
}
