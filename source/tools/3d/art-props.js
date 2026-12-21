// Illustration dressing helpers for the seven story stills.
// Period props, paper textures, rugs, mist/grass/puddles, wall clocks, abacus, schoolbooks.
// Kept separate from render.js so the scene builders stay readable.
import * as THREE from 'three';

export function createProps(ctx) {
  const { scene, pbr, woodTexture, darkMetal, getGlowTex } = ctx;

  function rnd(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

  function artCanvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  function paperMottle(g, w, h, seed = 5, base = '#c8b58d') {
    const r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(255,246,218,.22)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(40,24,10,.22)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      g.strokeStyle = `rgba(70,48,24,${.02 + r() * .04})`; g.lineWidth = .5 + r() * 1.1;
      g.beginPath(); g.moveTo(r() * w, 0); g.bezierCurveTo(r() * w, h * .3, r() * w, h * .7, r() * w, h); g.stroke();
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = r() > .5 ? 'rgba(255,240,205,.10)' : 'rgba(64,44,20,.08)';
      g.beginPath(); g.arc(r() * w, r() * h, .5 + r() * 2.2, 0, 6.3); g.fill();
    }
  }

  function sealStamp(g, x, y, s, text = '城关') {
    g.save();
    g.fillStyle = '#9c2c21'; g.fillRect(x, y, s, s);
    g.strokeStyle = 'rgba(249,225,190,.75)'; g.lineWidth = Math.max(1.5, s * .045); g.strokeRect(x + s * .09, y + s * .09, s * .82, s * .82);
    g.fillStyle = '#f2ddbb'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(s * .4)}px "KaiTi","STKaiti","SimSun",serif`;
    const chars = [...text];
    if (chars.length >= 2) { g.fillText(chars[0], x + s * .5, y + s * .30); g.fillText(chars[1], x + s * .5, y + s * .70); }
    else g.fillText(text, x + s * .5, y + s * .5);
    g.restore();
  }

  function calligraphyTexture(text, o = {}) {
    const w = 300, h = Math.max(360, [...text].length * 150 + 120);
    return artCanvas(w, h, (g) => {
      paperMottle(g, w, h, 13 + [...text].join('').length, o.paper || '#c6b188');
      g.fillStyle = o.ink || '#211912'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const chars = [...text]; const step = (h - 120) / Math.max(1, chars.length);
      g.font = `600 ${Math.round(Math.min(88, step * .86))}px "KaiTi","STKaiti","SimSun",serif`;
      chars.forEach((ch, i) => g.fillText(ch, w * .5, 72 + step * (i + .5)));
      if (o.seal !== false) sealStamp(g, w - 76, h - 82, 48, o.sealText || '城关');
      if (o.note) {
        g.fillStyle = 'rgba(45,32,18,.62)'; g.font = '18px "KaiTi","STKaiti","SimSun",serif';
        g.fillText(o.note, w - 48, 60);
      }
    });
  }

  function wallCalligraphy(x, y, z, w, h, text, o = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); if (o.ry) g.rotation.y = o.ry;
    const fm = new THREE.MeshStandardMaterial({ map: woodTexture(o.frame || '#3d2a19', [1, 3]), roughness: .78 });
    const fw = .085;
    for (const [bw, bh, bx, by] of [[w + .26, fw, 0, h / 2 + .06], [w + .26, fw, 0, -h / 2 - .06], [fw, h + .2, -w / 2 - .06, 0], [fw, h + .2, w / 2 + .06, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, .09), fm); b.position.set(bx, by, -.025); b.castShadow = true; g.add(b);
    }
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + .2, h + .2), new THREE.MeshStandardMaterial({ color: o.mat || 0x3a2c1d, roughness: .9 }));
    mat.position.z = .018; g.add(mat);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: calligraphyTexture(text, o), roughness: .93 }));
    art.position.z = .035; g.add(art);
    scene.add(g); return g;
  }

  function certificateTexture(title, sub, o = {}) {
    const w = 560, h = 400;
    return artCanvas(w, h, (g) => {
      paperMottle(g, w, h, 31 + title.length, o.paper || '#d2bd91');
      g.strokeStyle = '#9b2f23'; g.lineWidth = 12; g.strokeRect(16, 16, w - 32, h - 32);
      g.strokeStyle = 'rgba(155,47,35,.55)'; g.lineWidth = 2; g.strokeRect(29, 29, w - 58, h - 58);
      g.fillStyle = '#9b2f23'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '600 62px "KaiTi","STKaiti","SimSun",serif'; g.fillText('奖  状', w / 2, 78);
      g.fillStyle = '#2b2117'; g.font = '600 39px "KaiTi","STKaiti","SimSun",serif'; g.fillText(title, w / 2, 164);
      g.font = '25px "KaiTi","STKaiti","SimSun",serif'; g.fillStyle = 'rgba(43,33,23,.85)';
      g.fillText(sub || '在全年工作中表现突出，特发此状，以资鼓励。', w / 2, 226);
      g.font = '21px "KaiTi","STKaiti","SimSun",serif'; g.textAlign = 'right';
      g.fillText(o.issuer || '城关镇人民政府', w - 76, 320); g.fillText(o.date || '一九七六年十二月', w - 76, 352);
      sealStamp(g, 86, 292, 58, '城关');
    });
  }

  function wallFrame(x, y, z, w, h, map, o = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); if (o.ry) g.rotation.y = o.ry;
    const fm = new THREE.MeshStandardMaterial({ map: woodTexture(o.frame || '#3b2918', [1, 3]), roughness: .78 });
    const fw = o.fw || .07;
    for (const [bw, bh, bx, by] of [[w + fw * 2, fw, 0, h / 2 + fw / 2], [w + fw * 2, fw, 0, -h / 2 - fw / 2], [fw, h, -w / 2 - fw / 2, 0], [fw, h, w / 2 + fw / 2, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, .065), fm); b.position.set(bx, by, 0); b.castShadow = true; g.add(b);
    }
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: .82, ...(o.mat || {}) }));
    pic.position.z = .038; g.add(pic); scene.add(g); return g;
  }

  function wallClock(x, y, z, hour = 11, minute = 5) {
    const tex = artCanvas(256, 256, (g) => {
      g.fillStyle = '#c8b58d'; g.beginPath(); g.arc(128, 128, 122, 0, 6.3); g.fill();
      g.strokeStyle = '#4a3520'; g.lineWidth = 9; g.stroke();
      g.fillStyle = '#261b12'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 23px Georgia,serif';
      for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.fillText(String(i), 128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94); }
      for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; g.strokeStyle = 'rgba(38,27,18,.6)'; g.lineWidth = i % 5 ? 1 : 2.5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); g.stroke(); }
      const hand = (ang, len, wide, col) => { g.strokeStyle = col; g.lineWidth = wide; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(ang) * len, 128 + Math.sin(ang) * len); g.stroke(); };
      hand((hour % 12 + minute / 60) / 12 * Math.PI * 2 - Math.PI / 2, 58, 9, '#1f1711');
      hand(minute / 60 * Math.PI * 2 - Math.PI / 2, 88, 5, '#1f1711');
      g.fillStyle = '#8d2c22'; g.beginPath(); g.arc(128, 128, 8, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(45,32,18,.6)'; g.font = '17px "KaiTi","STKaiti",serif'; g.fillText('城关', 128, 189);
    });
    return wallFrame(x, y, z, .56, .56, tex, { frame: '#332315', fw: .06 });
  }

  function posterTexture(kind) {
    if (kind === 'grain') {
      return artCanvas(1024, 190, (g) => {
        const r = rnd(19); g.fillStyle = '#7e2119'; g.fillRect(0, 0, 1024, 190);
        for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(${r() > .5 ? '255,210,150' : '40,10,8'},${.02 + r() * .05})`; g.fillRect(r() * 1024, r() * 190, 8 + r() * 80, 1 + r() * 60); }
        g.fillStyle = '#f0d7a1'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 112px "KaiTi","STKaiti","SimSun",serif';
        g.fillText('颗粒归仓', 512, 98);
        g.strokeStyle = 'rgba(240,215,161,.55)'; g.lineWidth = 3; g.strokeRect(14, 14, 996, 162);
      });
    }
    if (kind === 'study') {
      return artCanvas(640, 380, (g) => {
        const r = rnd(43); g.fillStyle = '#e0d2b0'; g.fillRect(0, 0, 640, 380);
        for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(120,85,40,${.02 + r() * .05})`; g.fillRect(r() * 640, r() * 380, 20 + r() * 90, 1 + r() * 3); }
        g.strokeStyle = '#9a3327'; g.lineWidth = 12; g.strokeRect(18, 18, 604, 344);
        g.fillStyle = '#a02e23'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 62px "KaiTi","STKaiti","SimSun",serif'; g.fillText('好好学习  天天向上', 320, 86);
        g.fillStyle = '#b8452f'; g.beginPath(); g.arc(105, 185, 38, 0, 6.3); g.fill();
        g.strokeStyle = '#c0723d'; g.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.3; g.beginPath(); g.moveTo(105 + Math.cos(a) * 52, 185 + Math.sin(a) * 52); g.lineTo(105 + Math.cos(a) * 72, 185 + Math.sin(a) * 72); g.stroke(); }
        g.fillStyle = '#2d5b3d'; g.beginPath(); g.moveTo(180, 300); g.quadraticCurveTo(260, 265, 320, 300); g.quadraticCurveTo(380, 265, 465, 300); g.lineTo(465, 240); g.quadraticCurveTo(380, 210, 320, 245); g.quadraticCurveTo(260, 210, 180, 240); g.closePath(); g.fill();
        g.fillStyle = '#ecdca9'; g.beginPath(); g.moveTo(190, 284); g.quadraticCurveTo(255, 250, 320, 283); g.lineTo(320, 225); g.quadraticCurveTo(255, 195, 190, 225); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(450, 284); g.quadraticCurveTo(385, 250, 320, 283); g.lineTo(320, 225); g.quadraticCurveTo(385, 195, 450, 225); g.closePath(); g.fill();
        g.fillStyle = '#314c37'; g.font = '600 26px "KaiTi","STKaiti","SimSun",serif'; g.textAlign = 'center'; g.fillText('为人民服务', 517, 205);
        g.fillStyle = 'rgba(70,50,30,.6)'; g.font = '20px "KaiTi",serif'; g.fillText('城关镇中心小学', 500, 340);
      });
    }
    if (kind === 'grain-notice') {
      return artCanvas(420, 560, (g) => {
        paperMottle(g, 420, 560, 29, '#c7b286');
        g.fillStyle = '#2b2117'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '600 64px "KaiTi","STKaiti","SimSun",serif'; g.fillText('通  知', 210, 78);
        g.font = '30px "KaiTi","STKaiti","SimSun",serif';
        ['全站职工：', '今晚加班盘库', '任何人不得擅离', '岗位，违者严究。', '', '城关粮站', '一九七六年十二月'].forEach((l, i) => g.fillText(l, 210, 160 + i * 48));
        sealStamp(g, 300, 456, 56, '粮站');
      });
    }
    return artCanvas(256, 192, (g) => paperMottle(g, 256, 192, 5, '#c8b58d'));
  }

  function wallBanner(x, y, z, w, h, kind) {
    const mat = new THREE.MeshStandardMaterial({ map: posterTexture(kind), roughness: .92, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(w, h, 16, 2); const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) / w * 14) * .025);
    pos.needsUpdate = true; geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; scene.add(m); return m;
  }

  function wallPoster(x, y, z, w, h, kind) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: posterTexture(kind), roughness: .93 }));
    m.position.set(x, y, z); m.castShadow = true; scene.add(m); return m;
  }

  function rugTexture(palette = 'red') {
    return artCanvas(768, 512, (g) => {
      const r = rnd(57);
      const base = palette === 'green' ? '#26382f' : palette === 'blue' ? '#1f2d3b' : '#4b211b';
      const border = palette === 'green' ? '#6d4a2b' : '#86643c';
      const light = palette === 'green' ? '#9c8c61' : '#b08b57';
      g.fillStyle = base; g.fillRect(0, 0, 768, 512);
      g.strokeStyle = border; g.lineWidth = 24; g.strokeRect(22, 22, 724, 468);
      g.strokeStyle = light; g.lineWidth = 5; g.strokeRect(42, 42, 684, 428);
      g.strokeStyle = border; g.lineWidth = 5; g.strokeRect(56, 56, 656, 400);
      for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${r() > .5 ? '210,180,130' : '15,12,10'},${.025 + r() * .04})`; g.fillRect(r() * 768, r() * 512, 2 + r() * 28, 1 + r() * 3); }
      const diamond = (cx, cy, s, col) => { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillStyle = col; g.fillRect(-s, -s, s * 2, s * 2); g.restore(); };
      diamond(384, 256, 112, border); diamond(384, 256, 88, base); diamond(384, 256, 62, light); diamond(384, 256, 38, '#7e2b22'); diamond(384, 256, 18, '#d4b680');
      for (const [cx, cy, s] of [[128, 256, 44], [640, 256, 44], [384, 104, 34], [384, 408, 34]]) { diamond(cx, cy, s, light); diamond(cx, cy, s * .58, base); diamond(cx, cy, s * .25, '#b6874c'); }
      for (const x of [170, 220, 548, 598]) for (const y of [106, 406]) { diamond(x, y, 16, light); diamond(x, y, 8, base); }
      for (const x of [92, 676]) for (let y = 126; y <= 386; y += 52) { g.fillStyle = light; g.beginPath(); g.moveTo(x, y - 16); g.lineTo(x + 15, y); g.lineTo(x, y + 16); g.lineTo(x - 15, y); g.closePath(); g.fill(); }
    });
  }

  function rug(x, z, w, d, palette = 'red', ry = 0) {
    const mat = new THREE.MeshStandardMaterial({ map: rugTexture(palette), roughness: .96, color: 0xaa9d87 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.position.set(x, .016, z); m.receiveShadow = true; scene.add(m);
    for (const sz of [-1, 1]) for (let i = 0; i < 18; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(.018, .14), new THREE.MeshBasicMaterial({ color: 0xa0875e, side: THREE.DoubleSide }));
      f.rotation.x = -Math.PI / 2; f.position.set(x - w / 2 + .14 + i * (w - .28) / 17, .018, z + sz * (d / 2 + .05)); scene.add(f);
    }
    return m;
  }

  let mistTex;
  function mist(x, y, z, size, opacity = .12, color = 0xa9b9c4) {
    if (!mistTex) {
      mistTex = artCanvas(256, 256, (g) => {
        const gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
        gr.addColorStop(0, 'rgba(255,255,255,.62)'); gr.addColorStop(.45, 'rgba(230,238,245,.28)'); gr.addColorStop(1, 'rgba(220,230,240,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      });
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.NormalBlending }));
    s.position.set(x, y, z); s.scale.set(size, size * .44, 1); scene.add(s); return s;
  }

  function grassTufts(regions, count = 160, seed = 77) {
    const r = rnd(seed);
    const geo = new THREE.ConeGeometry(.023, .2, 3); geo.translate(0, .1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x343c29, roughness: 1, metalness: 0 });
    const inst = new THREE.InstancedMesh(geo, mat, count); const d = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const reg = regions[Math.floor(r() * regions.length)];
      const x = reg[0] + r() * (reg[1] - reg[0]), z = reg[2] + r() * (reg[3] - reg[2]);
      d.position.set(x, 0, z); d.rotation.set((r() - .5) * .22, r() * 6.3, (r() - .5) * .3); const s = .5 + r() * .8; d.scale.set(s, s * (.5 + r() * .8), s);
      d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true; inst.receiveShadow = true; scene.add(inst); return inst;
  }

  function fireflies(count, xr, yr, zr, color = 0xffd18c, seed = 101) {
    const r = rnd(seed); const pos = [];
    for (let i = 0; i < count; i++) pos.push(xr[0] + r() * (xr[1] - xr[0]), yr[0] + r() * (yr[1] - yr[0]), zr[0] + r() * (zr[1] - zr[0]));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: .055, transparent: true, opacity: .85, depthWrite: false, blending: THREE.AdditiveBlending, map: getGlowTex() });
    scene.add(new THREE.Points(geo, mat));
  }

  function puddle(x, z, rx, rz, opacity = .72) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhysicalMaterial({ color: 0x0c151a, roughness: .045, metalness: .44, transparent: true, opacity, envMapIntensity: 1.25 }));
    m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(x, .022, z); m.receiveShadow = true; scene.add(m); return m;
  }

  function ripple(x, z, rx, rz, opacity = .22) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xcdd8dc, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.scale.set(rx, rz, 1); m.position.set(x, .027, z); scene.add(m); return m;
  }

  function book(x, y, z, w = .42, h = .055, d = .3, color = 0x5b3c28, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const cover = new THREE.MeshStandardMaterial({ color, roughness: .86 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xd6c7a0, roughness: .96 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cover); c1.castShadow = true; g.add(c1);
    const p = new THREE.Mesh(new THREE.BoxGeometry(w * .94, h * .72, d * .93), pages); p.position.set(.012, 0, 0); g.add(p);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * .22, h + .006, d + .006), new THREE.MeshBasicMaterial({ color: 0xb99762 })); band.position.set(-w * .3, 0, 0); g.add(band);
    scene.add(g); return g;
  }

  function openExerciseTexture() {
    return artCanvas(640, 420, (g) => {
      paperMottle(g, 640, 420, 23, '#d8c9a5');
      g.strokeStyle = 'rgba(80,90,88,.35)'; g.lineWidth = 1.5;
      for (let y = 78; y < 390; y += 28) { g.beginPath(); g.moveTo(38, y); g.lineTo(602, y); g.stroke(); }
      g.strokeStyle = 'rgba(90,72,50,.35)'; g.beginPath(); g.moveTo(320, 32); g.lineTo(320, 395); g.stroke();
      g.fillStyle = 'rgba(45,42,38,.72)'; g.font = '23px "KaiTi","STKaiti",serif';
      const lines = ['春天来了，井台边的草绿了。', '妈妈说，等麦子熟了，', '就带我去看火车。', '今天老师教我们写：', '要认真，要诚实。'];
      lines.forEach((l, i) => { g.fillText(l, 60, 98 + i * 56); });
      g.strokeStyle = 'rgba(170,44,34,.85)'; g.lineWidth = 4; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const y = 92 + i * 56; g.beginPath(); g.moveTo(565, y + 9); g.lineTo(581, y + 23); g.lineTo(612, y - 8); g.stroke(); }
      g.fillStyle = 'rgba(170,44,34,.8)'; g.font = '600 31px "KaiTi",serif'; g.fillText('优', 540, 362);
    });
  }

  function abacus(x, y, z, ry = 0, s = .5) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s);
    const wood = new THREE.MeshStandardMaterial({ color: 0x3c2617, roughness: .62, metalness: .05 });
    const bead = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: .44, metalness: .05 });
    const beam = new THREE.MeshStandardMaterial({ color: 0x6d4a2a, roughness: .65 });
    const w = 1.45, d = .52, h = .085;
    const bar = (bw, bh, bd, bx, by, bz, mat = wood) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat); m.position.set(bx, by, bz); m.castShadow = true; g.add(m); };
    bar(w, h, .08, 0, .02, -d / 2); bar(w, h, .08, 0, .02, d / 2); bar(.09, h, d, -w / 2, .02, 0); bar(.09, h, d, w / 2, .02, 0); bar(w, .07, .055, 0, .055, d * .1, beam);
    for (let i = 0; i < 11; i++) {
      const rx = -w / 2 + .17 + i * .111;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, d, 5), new THREE.MeshStandardMaterial({ color: 0x8f7a55, metalness: .6, roughness: .45 }));
      rod.rotation.x = Math.PI / 2; rod.position.set(rx, .03, 0); g.add(rod);
      for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.034, 8, 6), bead); b.scale.set(1, .62, 1.35); b.position.set(rx, .08, -d * .28 + k * .07); g.add(b); }
      for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.031, 8, 6), bead); b.scale.set(1, .62, 1.35); b.position.set(rx, .075, d * .18 + k * .055); g.add(b); }
    }
    scene.add(g); return g;
  }

  function windowTexture(mood = 'night') {
    const c = document.createElement('canvas'); c.width = 512; c.height = 384;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 384);
    if (mood === 'morning') { sky.addColorStop(0, '#637b90'); sky.addColorStop(.5, '#b39a8c'); sky.addColorStop(.82, '#e3b782'); sky.addColorStop(1, '#f3d09c'); }
    else if (mood === 'predawn') { sky.addColorStop(0, '#131d2b'); sky.addColorStop(.58, '#334254'); sky.addColorStop(.86, '#7a6b62'); sky.addColorStop(1, '#b58b68'); }
    else { sky.addColorStop(0, '#101b25'); sky.addColorStop(.55, '#26333a'); sky.addColorStop(1, '#5b4934'); }
    g.fillStyle = sky; g.fillRect(0, 0, 512, 384);
    if (mood === 'night') { g.fillStyle = '#e3d2a8'; g.beginPath(); g.arc(350, 84, 34, 0, 6.3); g.fill(); }
    else if (mood === 'morning') {
      const sg = g.createRadialGradient(300, 270, 8, 300, 270, 190); sg.addColorStop(0, 'rgba(255,231,180,.95)'); sg.addColorStop(.45, 'rgba(255,205,133,.42)'); sg.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = sg; g.fillRect(0, 0, 512, 384);
      g.fillStyle = 'rgba(255,240,206,.2)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(70 + i * 66, 58 + (i % 3) * 22, 56, 8, 0, 0, 6.3); g.fill(); }
    } else if (mood === 'predawn') {
      const sg = g.createRadialGradient(110, 330, 4, 110, 330, 200); sg.addColorStop(0, 'rgba(238,180,130,.5)'); sg.addColorStop(1, 'rgba(238,180,130,0)'); g.fillStyle = sg; g.fillRect(0, 0, 512, 384);
      g.fillStyle = 'rgba(255,232,210,.6)'; g.beginPath(); g.arc(108, 70, 3, 0, 6.3); g.fill();
    }
    const r = rnd(9);
    for (let i = 0; i < 48; i++) {
      const x = i < 24 ? r() * 250 : 250 + r() * 262;
      const h = 90 + r() * 180;
      const lum = mood === 'morning' ? 58 + r() * 16 : mood === 'predawn' ? 22 + r() * 14 : 17 + r() * 12;
      g.fillStyle = mood === 'morning' ? `rgb(${lum + 4},${lum + 1},${lum - 2})` : mood === 'predawn' ? `rgb(${lum},${lum + 3},${lum + 7})` : `rgb(${lum},${lum + 2},${lum + 3})`;
      g.fillRect(x, 384 - h, 35 + r() * 70, h);
      for (let k = 0; k < 5; k++) {
        if (r() > (mood === 'night' ? 0.35 : 0.72)) { g.fillStyle = r() > 0.5 ? 'rgba(224,156,76,.8)' : 'rgba(90,110,110,.55)'; g.fillRect(x + 8 + r() * 60, 384 - h + 16 + r() * (h - 40), 7 + r() * 6, 9 + r() * 8); }
      }
    }
    if (mood !== 'night') {
      const mg = g.createLinearGradient(0, 300, 0, 384); mg.addColorStop(0, 'rgba(240,214,180,0)'); mg.addColorStop(1, mood === 'morning' ? 'rgba(247,222,190,.55)' : 'rgba(170,155,150,.35)');
      g.fillStyle = mg; g.fillRect(0, 280, 512, 104);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function woodenSign(x, y, z, text, sub = '', w = 2.0, h = .52, ry = 0) {
    const tex = artCanvas(1024, 256, (g) => {
      const r = rnd(71); g.fillStyle = '#3b2b1c'; g.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 140; i++) { g.strokeStyle = `rgba(${r() > .5 ? '220,190,140' : '15,10,6'},${.03 + r() * .07})`; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(0, r() * 256); g.bezierCurveTo(300, r() * 256, 700, r() * 256, 1024, r() * 256); g.stroke(); }
      g.strokeStyle = 'rgba(190,156,100,.55)'; g.lineWidth = 8; g.strokeRect(14, 14, 996, 228);
      g.fillStyle = '#e7d4ad'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 112px "KaiTi","STKaiti","SimSun",serif';
      g.fillText(text, 512, sub ? 104 : 128);
      if (sub) { g.font = '40px "KaiTi","STKaiti","SimSun",serif'; g.fillStyle = 'rgba(231,212,173,.82)'; g.fillText(sub, 512, 196); }
    });
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .86 });
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, .07), mat); p.castShadow = true; g.add(p);
    for (const sx of [-1, 1]) { const chain = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .35, 6), darkMetal()); chain.position.set(sx * w * .34, h / 2 + .16, 0); g.add(chain); }
    scene.add(g); return g;
  }

  return { artCanvas, paperMottle, sealStamp, calligraphyTexture, wallCalligraphy, certificateTexture, wallFrame, wallClock, posterTexture, wallBanner, wallPoster, rugTexture, rug, mist, grassTufts, fireflies, puddle, ripple, book, openExerciseTexture, abacus, windowTexture, woodenSign };
}
