/**
 * 《证词》v2 · 现场模式
 * 主页：2D 现场（当前案卷插画 + 可点的“地方”和“人物”）+ 侧边案件按钮。
 * 点地方 → 第一人称 3D 现场；点人物 → 第一人称 3D 问话（原对话面板浮在 3D 现场上）。
 * 与经典卷宗/判决界面共用同一份 V2Game 状态。
 */
import { LOCS } from '../core/constants.ts';
import { CASE_SCRIPTS, TOWN } from './data.ts';
import {
  createFallbackView, createRoomView, ENV_BY_LOC, webglAvailable,
  type EnvId, type FigureInfo, type RoomView,
} from './field-3d.ts';

interface Hud { day: number; days: number; slot: string; left: string; demo: boolean; }
interface FieldBridge {
  getGame(): any;
  hud(): Hud;
  isModalOpen(): boolean;
  openIntro(id: number): void;
  openTalk(p: number): void;
  openPlace(L: number): void;
  fieldLook(L: number): void;
  fieldSurvey(L: number): void;
  openVerdict(): void;
  openClassic(): void;
  backToMenu(): void;
  openArchiveIndex(): void;
  archiveContinue(): void;
  save(): void;
}

interface FieldApi {
  supported(): boolean;
  mount(bridge: FieldBridge): void;
  show(): void;
  hide(): void;
  back(): boolean;
}

type Mode = 'hub' | 'room' | 'talk';
interface FieldState { mode: Mode; L?: number; p?: number; caseId?: number; }

declare global {
  interface Window { TestimonyField?: FieldApi; __v2FieldBridge?: FieldBridge; __v2FieldModalOpen?: () => boolean; }
}

let bridge: FieldBridge | null = null;
let root: HTMLDivElement | null = null;
let view: RoomView | null = null;
let state: FieldState = { mode: 'hub' };
let mounted = false;
let toastTimer: number | null = null;

const PLACE_POS = [
  { x: 47, y: 46 }, // 客厅
  { x: 30, y: 37 }, // 书房
  { x: 66, y: 43 }, // 厨房
  { x: 22, y: 61 }, // 花园
  { x: 80, y: 60 }, // 车库
];
const PLACE_GLYPH = ['厅', '书', '灶', '园', '车'];
const PLACE_ACTION: Record<string, string> = { living: '窗', study: '灯', kitchen: '灶', garden: '井', garage: '车' };

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
function game(): any { return bridge?.getGame(); }
function cur(): any { return game()?.current; }
function artId(c: any): string { return CASE_SCRIPTS[c.id]?.id ?? 'well'; }
function personInfo(c: any, p: number): FigureInfo & { age: number } {
  const t = TOWN[c.cast[p]]!;
  return { id: t.id, name: t.name, role: t.role, she: t.she, color: t.color, age: t.age };
}
function placeState(c: any, L: number): { looked: boolean; surveyed: boolean } {
  return { looked: c.looked.includes(L), surveyed: c.session.traces[L] !== undefined };
}
function personAsked(c: any, p: number): boolean {
  return c.session.claims[p] !== null || c.spoken.includes(p) || c.flavored.includes(p) || c.session.followed[p] || c.session.confronted[p];
}
function hudHtml(): string {
  const h = bridge!.hud();
  return `<span class="fx-dot"></span><span>第 ${h.day} 天</span><span>${esc(h.slot)}</span><span class="fx-hud-left">距交卷 ${esc(h.left)}</span>`;
}
function disposeView(): void { if (view) { try { view.dispose(); } catch { /* ignore */ } view = null; } }

function setToast(msg: string): void {
  if (!root) return; let t = root.querySelector<HTMLElement>('.fx-toast');
  if (!t) { t = document.createElement('div'); t.className = 'fx-toast'; root.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t?.classList.remove('on'), 2200);
}

// ------------------------------------------------------------------ 2D 主页
function renderHub(): void {
  if (!root || !bridge) return;
  disposeView(); state = { mode: 'hub' }; root.innerHTML = '';
  root.classList.remove('fx-in-room', 'fx-in-talk');
  const g = game(); const c = cur();
  if (!c) return;
  const h = bridge.hud();
  const script = CASE_SCRIPTS[c.id]!;
  const active = c.status === 'active';
  const boxes = game().cases.map((x: any) => ({ ...x, active: x.id === g.activeId }));
  const casesHtml = boxes.map((x: any, i: number) => {
    const future = x.startDay > g.day;
    const isCurrent = x.id === g.activeId;
    const status = x.status === 'solved' ? '已结' : x.status === 'failed' ? '归档' : future ? '未到' : isCurrent ? '进行中' : '—';
    return `<button type="button" class="fx-case ${isCurrent ? 'on' : ''} ${x.status !== 'active' ? 'past' : ''}" data-fx="case" data-id="${x.id}" ${future ? 'disabled' : ''}>
      <span class="fx-case-no">${['一', '二', '三', '四', '五', '六'][i]}</span>
      <span class="fx-case-tx"><b>${esc(x.title)}</b><small>${status}</small></span>
      ${isCurrent ? '<i class="fx-case-dot"></i>' : ''}
    </button>`;
  }).join('');
  const pins = LOCS.map((name, L) => {
    const st = placeState(c, L);
    const pos = PLACE_POS[L]!;
    const status = st.surveyed ? '已盘查' : st.looked ? '已看过' : '未查';
    return `<button type="button" class="fx-pin ${st.surveyed ? 'done' : st.looked ? 'seen' : ''}" data-fx="place" data-l="${L}" style="--x:${pos.x}%;--y:${pos.y}%;--d:${L * .37}s">
      <span class="fx-pin-ring"><i>${PLACE_GLYPH[L]}</i></span>
      <span class="fx-pin-card"><b>${esc(name)}</b><small>${status}</small></span>
    </button>`;
  }).join('');
  const people = Array.from({ length: 5 }, (_, p) => {
    const info = personInfo(c, p); const asked = personAsked(c, p);
    return `<button type="button" class="fx-person ${asked ? 'asked' : ''}" data-fx="talk" data-p="${p}" style="--c:${info.color || '#6b5a45'}">
      <span class="fx-face">${esc(info.name[0] ?? '')}</span>
      <span class="fx-person-tx"><b>${esc(info.name)}</b><small>${esc(info.role)}</small></span>
      <em>${asked ? '已问' : '未问'}</em>
    </button>`;
  }).join('');
  root.innerHTML = `
  <div class="fx-hub ${active ? '' : 'fx-locked'}">
    <div class="fx-hub-bg" style="background-image:url(assets/art3d/case-${esc(artId(c))}.png)"></div>
    <div class="fx-hub-veil"></div>
    <div class="fx-hub-grain"></div>
    <header class="fx-top">
      <div class="fx-brand">
        <span class="fx-seal">卷</span>
        <div class="fx-brand-tx"><p>证词 <i>·</i> 现场</p><h1>${esc(c.title)}<small>${esc(script.chapter)}</small></h1></div>
      </div>
      <div class="fx-hud">${hudHtml()}</div>
      <div class="fx-top-actions">
        <button type="button" class="fx-tbtn" data-fx="classic">卷宗</button>
        <button type="button" class="fx-tbtn fx-tbtn-seal" data-fx="verdict">写判决书</button>
        <button type="button" class="fx-tbtn fx-tbtn-ghost" data-fx="menu">封面</button>
      </div>
    </header>
    <aside class="fx-rail">
      <p class="fx-rail-title">六日六案 <small>${h.demo ? '试玩 · 两案' : `第 ${h.day} / ${h.days} 天`}</small></p>
      ${casesHtml}
      <p class="fx-rail-note">点案卷名切换 · 未到的案子按日开启<br>已归档的案子可翻看归档卷宗</p>
    </aside>
    <main class="fx-stage">
      <div class="fx-stage-head">
        <span class="fx-eyebrow"><i></i> 城关镇 · 二维现场</span>
        <p>${esc(script.intro?.[0] ?? '你到了城关镇。')}</p>
      </div>
      <div class="fx-pins">${pins}</div>
      <div class="fx-stage-hint"><span>城关镇 · 六日六案</span><span>点<b>地方</b> → 第一人称 3D 现场</span><span>点<b>人物</b> → 在 3D 里问话</span></div>
      <div class="fx-people">
        <span class="fx-people-label">人<small>五人</small></span>
        ${people}
      </div>
      ${active ? '' : `<div class="fx-locked-veil"><p class="fx-eyebrow">本卷已归档</p><h2>${esc(c.title)}</h2><p>这一案已经合上。可从“卷宗”回看，或去接下一案。</p><div><button type="button" class="fx-tbtn fx-tbtn-seal" data-fx="next-case">接下一案</button><button type="button" class="fx-tbtn" data-fx="classic">回看卷宗</button></div></div>`}
    </main>
    <div class="fx-hub-foot">一九七六 · 城关镇 · 现场勘查 <span>同一个案子，换一种走法。</span></div>
  </div>`;
  root.classList.add('fx-hub-ready');
}

// ------------------------------------------------------------------ 3D 现场
function roomChrome(c: any, L: number): string {
  const h = bridge!.hud(); const info = personInfo; void info;
  const st = placeState(c, L);
  const people = Array.from({ length: 5 }, (_, p) => {
    const pr = personInfo(c, p);
    return `<button type="button" class="fx-rperson" data-fx="talk" data-p="${p}" title="传${esc(pr.name)}问话" style="--c:${pr.color || '#6b5a45'}"><span>${esc(pr.name[0] ?? '')}</span></button>`;
  }).join('');
  return `
    <div class="fx-room">
      <div class="fx-room-stage" id="fx-room-stage"></div>
      <div class="fx-vignette"></div>
      <header class="fx-room-top">
        <button type="button" class="fx-back" data-fx="back"><i>←</i> 2D 现场</button>
        <div class="fx-room-title"><span class="fx-eyebrow"><i></i> 第一人称 · 3D 现场</span><h1>${esc(LOCS[L])}<small>${esc(c.title)} · ${esc(CASE_SCRIPTS[c.id]?.chapter ?? '')}</small></h1></div>
        <div class="fx-hud">${hudHtml()}</div>
        <div class="fx-top-actions"><button type="button" class="fx-tbtn" data-fx="classic">卷宗</button><button type="button" class="fx-tbtn fx-tbtn-seal" data-fx="verdict">写判决书</button></div>
      </header>
      <div class="fx-room-tip"><span class="fx-mouse"></span>点击画面锁定鼠标 <i>·</i> 鼠标环顾 <i>·</i> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动 <i>·</i> 瞄准金色标记按 <kbd>F</kbd> 交互 <i>·</i> <kbd>Esc</kbd> 释放</div>
      <div class="fx-room-tip fx-tip-mobile">拖动环顾 · 点方向键移动 · 瞄准金色标记后轻点提示交互</div>
      <div class="fx-room-foot">
        <div class="fx-dpad" aria-label="移动">
          <button type="button" data-dir="w" aria-label="前进">▲</button>
          <button type="button" data-dir="a" aria-label="左移">◀</button>
          <button type="button" data-dir="s" aria-label="后退">▼</button>
          <button type="button" data-dir="d" aria-label="右移">▶</button>
          <button type="button" data-dir="reset" aria-label="回正视角" title="回正视角">↺</button>
        </div>
        <div class="fx-room-people"><span class="fx-people-label">传唤问话</span>${people}</div>
      </div>
      <div class="fx-crosshair"></div>
      <button type="button" class="fx-interact" id="fx-interact" aria-live="polite" hidden><kbd>F</kbd><span class="fx-int-ic">目</span><span class="fx-int-tx"><b></b><small></small></span></button>
      <div class="fx-room-sign">${esc(LOCS[L])} <span>现场</span></div>
    </div>`;
}

function bindDpad(): void {
  if (!root) return;
  root.querySelectorAll<HTMLButtonElement>('.fx-dpad button').forEach((b) => {
    const key = b.dataset.dir!;
    if (key === 'reset') { b.addEventListener('click', (ev) => { ev.preventDefault(); view?.reset(); }); return; }
    const down = (ev: Event) => { ev.preventDefault(); b.classList.add('on'); window.dispatchEvent(new KeyboardEvent('keydown', { key })); };
    const up = () => { b.classList.remove('on'); window.dispatchEvent(new KeyboardEvent('keyup', { key })); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
}

function enterRoom(L: number): void {
  if (!root || !bridge) return;
  const c = cur(); if (!c || c.status !== 'active') return;
  disposeView(); state = { mode: 'room', L, caseId: c.id };
  root.innerHTML = roomChrome(c, L); root.classList.add('fx-in-room'); root.classList.remove('fx-in-talk', 'fx-hub-ready');
  const stage = root.querySelector<HTMLElement>('#fx-room-stage')!;
  const env = ENV_BY_LOC[L]!;
  const opts = {
    env, mode: 'survey' as const, state: placeState(c, L),
    onLook: () => { if (view) bridge!.fieldLook(L); },
    onSurvey: () => { if (view) bridge!.fieldSurvey(L); },
  };
  const make = () => {
    try { return webglAvailable() ? createRoomView(stage, opts) : createFallbackView(stage, opts); }
    catch (e) { console.warn('3D room failed, fallback', e); try { return createFallbackView(stage, opts); } catch { return null; } }
  };
  view = make();
  if (!view) { setToast('3D 现场没有载入，已切回 2D 现场。'); goHub(); return; }
  bindDpad();
  bridge.save();
}

function refreshRoomUi(): void {
  if (!root || !bridge) return;
  const c = cur(); if (!c) return;
  if (state.mode !== 'room' || state.L === undefined) return;
  const L = state.L; const st = placeState(c, L);
  view?.setState(st);
  const hud = root.querySelector('.fx-room-top .fx-hud'); if (hud) hud.innerHTML = hudHtml();
}

// ------------------------------------------------------------------ 3D 问话
function enterTalk(p: number): void {
  if (!root || !bridge) return;
  const c = cur(); if (!c || c.status !== 'active') return;
  disposeView(); state = { mode: 'talk', p, caseId: c.id };
  const info = personInfo(c, p);
  root.innerHTML = `
    <div class="fx-talk">
      <div class="fx-talk-stage" id="fx-talk-stage"></div>
      <div class="fx-vignette"></div>
      <header class="fx-room-top fx-talk-top">
        <button type="button" class="fx-back" data-fx="back"><i>←</i> 2D 现场</button>
        <div class="fx-room-title"><span class="fx-eyebrow"><i></i> 第一人称 · 3D 问话</span><h1>问 ${esc(info.name)}<small>${esc(info.role)} · ${info.age} 岁</small></h1></div>
        <div class="fx-hud">${hudHtml()}</div>
        <div class="fx-top-actions"><button type="button" class="fx-tbtn" data-fx="classic">卷宗</button><button type="button" class="fx-tbtn fx-tbtn-seal" data-fx="verdict">写判决书</button></div>
      </header>
      <div class="fx-talk-caption"><span class="fx-talk-line"></span><span>你坐在他对面。先听，再问。</span><span class="fx-talk-line"></span></div>
    </div>`;
  root.classList.add('fx-in-talk'); root.classList.remove('fx-in-room', 'fx-hub-ready');
  const stage = root.querySelector<HTMLElement>('#fx-talk-stage')!;
  const opts = { env: 'study' as EnvId, mode: 'talk' as const, figure: info };
  const make = () => {
    try { return webglAvailable() ? createRoomView(stage, opts) : createFallbackView(stage, opts); }
    catch (e) { console.warn('3D talk failed, fallback', e); try { return createFallbackView(stage, opts); } catch { return null; } }
  };
  view = make();
  bridge.openTalk(p);
}

function goHub(): void {
  if (!root || !bridge) return;
  disposeView();
  renderHub();
}

// ------------------------------------------------------------------ API
function show(): void {
  if (!root || !bridge) return;
  if (bridge.isModalOpen()) return;
  const c = cur(); if (!c) return;
  if (state.mode === 'talk') { goHub(); return; }
  if (state.mode === 'room' && view && state.caseId === c.id && state.L !== undefined) { refreshRoomUi(); return; }
  if (state.mode === 'room' && (!view || state.caseId !== c.id)) { goHub(); return; }
  renderHub();
}
function hide(): void { disposeView(); if (root) { root.innerHTML = ''; root.classList.remove('fx-hub-ready', 'fx-in-room', 'fx-in-talk'); } state = { mode: 'hub' }; }
function back(): boolean {
  if (!bridge || bridge.isModalOpen()) return false;
  if (state.mode === 'hub') return false;
  goHub(); return true;
}
function onClick(ev: MouseEvent): void {
  if (!root || !bridge) return;
  const el = (ev.target as Element).closest<HTMLElement>('[data-fx]');
  const dirEl = (ev.target as Element).closest<HTMLElement>('.fx-dpad button');
  if (dirEl) return;
  if (!el) return;
  const fx = el.dataset.fx!;
  if (fx === 'place') { const L = Number(el.dataset.l); enterRoom(L); return; }
  if (fx === 'talk') { const p = Number(el.dataset.p); enterTalk(p); return; }
  if (fx === 'back' || fx === 'hub') { goHub(); return; }
  if (fx === 'look') { const c = cur(); if (c && state.L !== undefined) { if (view) bridge.fieldLook(state.L); } return; }
  if (fx === 'survey') { const c = cur(); if (c && state.L !== undefined && state.mode === 'room') { if (view) bridge.fieldSurvey(state.L); } return; }
  if (fx === 'classic') { bridge.openClassic(); return; }
  if (fx === 'verdict') { bridge.openVerdict(); return; }
  if (fx === 'menu') { bridge.backToMenu(); return; }
  if (fx === 'next-case') {
    const c = cur();
    bridge.archiveContinue();
    return;
  }
  if (fx === 'case') {
    const id = Number(el.dataset.id); const g = game(); const c = g.cases[id]!;
    if (id === g.activeId) { renderHub(); return; }
    if (c.status !== 'active') {
      if (c.startDay > g.day) { setToast(`第 ${c.startDay} 天，这一案才会发生。`); return; }
      bridge.openArchiveIndex(); return;
    }
    g.activeId = id; renderHub(); return;
  }
}
function mount(b: FieldBridge): void {
  bridge = b;
  if (!root) {
    root = document.createElement('div'); root.id = 'field-root'; root.className = 'field-root';
    document.body.appendChild(root);
    root.addEventListener('click', onClick);
  }
  mounted = true;
  window.__v2FieldModalOpen = () => bridge?.isModalOpen() ?? false;
}
function init(): void {
  window.TestimonyField = { supported: () => true, mount, show, hide, back };
}
init();
