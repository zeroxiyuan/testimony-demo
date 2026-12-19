/**
 * 入口：一局游戏的外壳（画面切换、存档、键盘、音效）。
 *
 * 这一层只做三件事：把点击翻译成 core 的动作、把 core 的输出交给视图、
 * 把"下一案"这类进度记下来。规则判断仍然一行都不在这里。
 */
import { CAMPAIGN_LENGTH, clearSave, currentSnapshot, freshSave, loadSave, writeSave } from './storage.ts';
import type { ArchiveEntry, SaveState } from './storage.ts';
import { NP } from '../core/constants.ts';
import { buildCampaign } from '../core/campaign.ts';
import type { PickedCase } from '../core/campaign.ts';
import { generate } from '../core/generate.ts';
import { verdictIsRight } from '../core/rules.ts';
import { Session } from '../core/session.ts';
import { epilogue } from '../core/text.ts';
import type { Epilogue, Verdict } from '../core/types.ts';
import { restoreSession } from './save.ts';
import { hintFor, locationViews, personViews, quotaUsed } from './model.ts';
import { buildLeads } from '../core/leads.ts';
import { finaleText, storyOutro } from '../core/story.ts';
import type { FinaleChoice } from '../core/story.ts';
import type { Lead, LeadTarget } from '../core/leads.ts';
import { icon } from './dom.ts';
import { Sfx } from './audio.ts';
import {
  mountCaseShell,
  mountEnding,
  mountEpilogue,
  mountTitle,
  renderHint,
  renderLeads,
  renderLog,
  renderPeople,
  renderPlaces,
  renderQuota,
} from './views.ts';
import type { CaseRefs } from './views.ts';
import { archiveModal, boardModal, leadsModal, restartModal, rulesModal, verdictModal } from './modals.ts';
import type { ModalKind, VerdictUiState } from './modals.ts';
import type { LogEntry, UiActions } from './types.ts';

type Screen = 'title' | 'case' | 'epilogue' | 'ending';
type Mode = 'campaign' | 'free';

interface CurrentInfo {
  index: number;
  total: number;
  lesson: string | null;
}

const stage = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const toasts = document.getElementById('toasts');
if (!stage || !overlay || !toasts) throw new Error('页面缺少挂载点');

const state = {
  screen: 'title' as Screen,
  mode: 'campaign' as Mode,
  save: freshSave() as SaveState,
  campaign: [] as PickedCase[],
  session: null as Session | null,
  current: null as CurrentInfo | null,
  leads: [] as Lead[],
  storyOutro: [] as string[],
  finale: null as FinaleChoice | null,
  ep: null as Epilogue | null,
  log: [] as LogEntry[],
  modal: null as ModalKind | null,
  verdictState: { step: 'choose', draft: null } as VerdictUiState,
  freeSeed: -1,
  demo: false,
  sfx: new Sfx(true),
};

let caseRefs: CaseRefs | null = null;
let modalOpener: HTMLElement | null = null;

/* ------------------------------------------------------------------ 小工具 */

const pad2 = (n: number): string => String(n).padStart(2, '0');

function persist(): void {
  if (state.demo || state.mode !== 'campaign') return;
  const s = state.session;
  const cur = state.current;
  if (!s || !cur) return;
  state.save.current = currentSnapshot(s, cur.index, cur.lesson);
  writeSave(state.save);
}

function pushLog(lines: string[], kind: LogEntry['kind'] = 'line'): void {
  for (const text of lines) state.log.push({ kind, text });
  if (state.log.length > 240) state.log.splice(0, state.log.length - 240);
}

let toastTimer = 0;
function clearToasts(): void {
  window.clearTimeout(toastTimer);
  while (toasts!.firstChild) toasts!.firstChild.remove();
}

function toast(text: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
  const node = document.createElement('div');
  node.className = `toast tone-${tone}`;
  node.textContent = text;
  toasts!.appendChild(node);
  window.setTimeout(() => {
    node.classList.add('is-out');
    window.setTimeout(() => node.remove(), 320);
  }, 2200);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    while (toasts!.children.length > 2) toasts!.firstElementChild?.remove();
  }, 2400);
}

function flash(selector: string): void {
  const node = caseRefs?.root.querySelector<HTMLElement>(selector);
  if (!node) return;
  node.animate(
    [
      { boxShadow: '0 10px 24px rgba(0,0,0,.18)' },
      { boxShadow: '0 0 0 3px rgba(158, 43, 37, .38), 0 14px 30px rgba(0,0,0,.25)' },
      { boxShadow: '0 10px 24px rgba(0,0,0,.18)' },
    ],
    { duration: 900, easing: 'ease-out' },
  );
}

/* ------------------------------------------------------------------ 渲染 */

function render(): void {
  document.body.dataset.screen = state.screen;
  switch (state.screen) {
    case 'title':
      caseRefs = null;
      stage!.replaceChildren(
        mountTitle({
          resumeLabel: resumeLabel(),
          archive: state.save.archive,
          finished: isFinished(),
          actions,
        }),
      );
      break;
    case 'case':
      renderCase();
      break;
    case 'epilogue':
      caseRefs = null;
      stage!.replaceChildren(renderEpilogueView());
      break;
    case 'ending':
      caseRefs = null;
      stage!.replaceChildren(
        mountEnding({
          archive: state.save.archive,
          finale: state.finale,
          finaleLines: state.finale ? finaleText(state.finale, state.save.archive) : [],
          actions,
        }),
      );
      break;
  }
  renderOverlay();
  document.title =
    state.screen === 'case' && state.current
      ? `证词 · 第 ${pad2(state.current.index + 1)} 案`
      : state.screen === 'epilogue'
        ? '证词 · 判决书'
        : '证词 Testimony';
}

function resumeLabel(): string | null {
  const cur = state.save.current;
  if (cur) {
    return cur.snap.verdict ? `查看判决书 · 第 ${pad2(cur.index + 1)} 案` : `继续 · 第 ${pad2(cur.index + 1)} 案`;
  }
  if (state.save.nextIndex < state.campaign.length && state.save.archive.length > 0) {
    return `继续 · 第 ${pad2(state.save.nextIndex + 1)} 案`;
  }
  return null;
}

function isFinished(): boolean {
  return state.save.nextIndex >= CAMPAIGN_LENGTH;
}

function renderCase(): void {
  const s = state.session;
  const cur = state.current;
  if (!s || !cur) {
    state.screen = 'title';
    render();
    return;
  }
  if (!caseRefs) {
    caseRefs = mountCaseShell({
      index: cur.index + 1,
      total: cur.total,
      lesson: cur.lesson,
      session: s,
      audio: state.save.audio,
      history: state.save.archive,
      actions,
    });
    stage!.replaceChildren(caseRefs.root);
  }
  updateCase();
}

function absentNow(): number {
  const s = state.session;
  if (!s) return -1;
  const last = state.save.archive[state.save.archive.length - 1];
  if (!last || last.verdict !== 'accuse' || last.right || last.target === null) return -1;
  // 他若正是这一案的凶手，让他出现；否则让上一案写错的人缺席。
  return last.target === s.c.culprit ? -1 : last.target;
}

function updateCase(): void {
  const s = state.session;
  if (!s || !caseRefs) return;
  const refs = caseRefs;
  const active = document.activeElement;
  const key = active instanceof HTMLElement ? active.dataset.key : undefined;

  renderLeads(refs.leadsBox, state.leads, s, actions, { limit: 2, onMore: openLeads });
  renderPeople(refs.peopleList, personViews(s, absentNow()), actions);
  renderPlaces(refs.placesList, locationViews(s), actions);

  renderQuota(refs.quotaPips, refs.quotaText, s);
  renderHint(refs.hintBox, hintFor(s));
  renderLog(refs.logList, state.log);
  refs.verdictBtn.classList.toggle('is-pulse', s.quota <= 0);
  refs.verdictBtn.disabled = s.over;

  if (key) {
    const next = refs.root.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (next) next.focus({ preventScroll: true });
  }
}

function renderEpilogueView(): HTMLElement {
  const s = state.session;
  if (!s || !state.ep) {
    state.screen = 'title';
    return mountTitle({
      resumeLabel: resumeLabel(),
      archive: state.save.archive,
      finished: isFinished(),
      actions,
    });
  }
  const cur = state.current;
  const total = state.mode === 'free' ? 1 : CAMPAIGN_LENGTH;
  return mountEpilogue({
    session: s,
    ep: state.ep,
    index: cur ? cur.index + 1 : 1,
    total,
    lesson: cur?.lesson ?? null,
    hasNext: state.mode === 'free' || state.save.nextIndex < state.campaign.length,
    story: state.storyOutro,
    actions,
  });
}

function renderOverlay(): void {
  overlay!.replaceChildren();
  if (!state.modal) {
    document.body.classList.remove('has-modal');
    return;
  }
  document.body.classList.add('has-modal');

  let node: HTMLElement | null = null;
  let focusKey = 'modal-sheet';
  const s = state.session;

  switch (state.modal) {
    case 'board':
      if (s) node = boardModal(s, actions);
      break;
    case 'leads':
      if (s) node = leadsModal(s, state.leads, actions);
      break;
    case 'rules':
      node = rulesModal(actions);
      break;
    case 'archive':
      node = archiveModal(state.save.archive, actions, currentArchiveLabel());
      break;
    case 'restart':
      node = restartModal(actions);
      break;
    case 'verdict':
      if (s) {
        node = verdictModal(state.verdictState, s, personViews(s), actions);
        if (state.verdictState.step === 'choose') focusKey = 'verdict-accuse';
        else if (state.verdictState.step === 'accuse') focusKey = 'accuse-0';
        else focusKey = 'verdict-confirm';
      }
      break;
  }

  if (!node) {
    state.modal = null;
    document.body.classList.remove('has-modal');
    return;
  }
  overlay!.appendChild(node);
  window.requestAnimationFrame(() => {
    overlay!.querySelector<HTMLElement>(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
  });
}

function currentArchiveLabel(): string | null {
  const cur = state.current;
  if (!cur) return null;
  return `第 ${pad2(cur.index + 1)} 案（${state.screen === 'epilogue' ? '已结' : '调查中'}）`;
}

/* ------------------------------------------------------------------ 动作 */

function handleStep(
  result: { ok: boolean; spent: number; lines: string[] },
  kind: 'ask' | 'survey' | 'confront' | 'follow' | 'confession' | 'time',
): void {
  if (!result.ok) {
    pushLog(result.lines, 'system');
    toast(result.lines[0] ?? '不行。', 'warn');
    state.sfx.deny();
    render();
    return;
  }

  pushLog(result.lines, kind === 'confront' || kind === 'follow' || kind === 'confession' ? 'quote' : 'line');
  if (kind === 'confront') state.sfx.chime();
  else if (kind === 'follow' || kind === 'confession' || kind === 'time') state.sfx.page();
  else if (result.spent === 0) state.sfx.page();
  else state.sfx.tick();

  if (result.spent === 0 && kind === 'ask') toast('这次不花配额。');
  persist();
  render();
}

function wasRefuted(): boolean {
  const s = state.session;
  if (!s) return false;
  for (let p = 0; p < NP; p++) if (s.refuted(p)) return true;
  return false;
}

function askPerson(p: number): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  if (absentNow() === p) {
    toast('这个人今天没来。', 'warn');
    return;
  }
  const repeat = s.claims[p] !== null;
  const r = s.askPerson(p);
  handleStep(r, 'ask');
  if (r.ok && !repeat) {
    flash(`[data-person="${p}"]`);
    focusCard('person', p);
  }
}

function surveyLoc(L: number): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  const before = wasRefuted();
  const r = s.surveyLoc(L);
  handleStep(r, 'survey');
  if (r.ok && r.spent > 0) {
    flash(`[data-loc="${L}"]`);
    focusCard('loc', L);
    if (!before && wasRefuted()) {
      toast('物证和某人的说法对不上。', 'good');
      state.sfx.chime();
    }
  }
}

function checkTime(): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  const r = s.checkTime();
  caseRefs = null;
  handleStep(r, 'time');
  if (r.ok) toast('死亡时刻被改写了。之前的问话作废。', 'warn');
}

function examineConfession(): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  const r = s.examineConfession();
  // 自首卡要换成"已核对"，整块卷宗重挂一次。
  caseRefs = null;
  handleStep(r, 'confession');
  if (r.ok) {
    toast('口供和验尸报告对不上。');
    flash('[data-key="confession-check"]');
  }
}

function followUp(p: number): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  if (absentNow() === p) return;
  const r = s.followUp(p);
  handleStep(r, 'follow');
  if (r.ok) {
    flash(`[data-person="${p}"]`);
    focusCard('person', p);
  }
}

function confrontPerson(p: number): void {
  const s = state.session;
  if (!s || state.screen !== 'case' || s.over) return;
  if (absentNow() === p) return;
  const r = s.confrontPerson(p);
  handleStep(r, 'confront');
  if (r.ok) {
    flash(`[data-person="${p}"]`);
    focusCard('person', p);
  }
}

/** 点了"传唤/盘查"之后按钮会消失，把焦点交给卡片本身，键盘用户不会掉到页首。 */
function focusCard(kind: 'person' | 'loc', index: number): void {
  const sel = kind === 'person' ? `[data-person="${index}"]` : `[data-loc="${index}"]`;
  caseRefs?.root.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });
}

/** 点线索：把屏幕滚到目标卡片，闪一下。不花配额，也不改变任何状态。 */
function focusLead(target: LeadTarget): void {
  if (state.modal) closeModal();
  const sel = target.kind === 'person' ? `[data-person="${target.index}"]` : `[data-loc="${target.index}"]`;
  const el = caseRefs?.root.querySelector<HTMLElement>(sel);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.animate(
    [
      { boxShadow: '0 10px 24px rgba(0,0,0,.18)' },
      { boxShadow: '0 0 0 3px rgba(179, 146, 88, .55), 0 14px 30px rgba(0,0,0,.25)' },
      { boxShadow: '0 10px 24px rgba(0,0,0,.18)' },
    ],
    { duration: 1100, easing: 'ease-out' },
  );
  state.sfx.tick();
}

function rememberOpener(): void {
  const el = document.activeElement;
  modalOpener = el instanceof HTMLElement && el !== document.body ? el : null;
}

function openBoard(): void {
  if (!state.session) return;
  rememberOpener();
  state.modal = 'board';
  renderOverlay();
  state.sfx.page();
}

function openLeads(): void {
  if (!state.session) return;
  rememberOpener();
  state.modal = 'leads';
  renderOverlay();
  state.sfx.page();
}

function openRules(): void {
  rememberOpener();
  state.modal = 'rules';
  renderOverlay();
  state.sfx.page();
}

function openArchive(): void {
  rememberOpener();
  state.modal = 'archive';
  renderOverlay();
  state.sfx.page();
}

function openVerdict(): void {
  if (!state.session || state.session.over) return;
  rememberOpener();
  state.verdictState = { step: 'choose', draft: null };
  state.modal = 'verdict';
  renderOverlay();
  state.sfx.page();
}

function closeModal(): void {
  if (!state.modal) return;
  const opener = modalOpener;
  state.modal = null;
  renderOverlay();
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  modalOpener = null;
  state.sfx.tick();
}

function verdictChoose(kind: 'accuse' | 'suspend' | 'bury'): void {
  if (kind === 'accuse') {
    state.verdictState = { step: 'accuse', draft: null };
  } else {
    state.verdictState = { step: 'confirm', draft: { kind } };
  }
  renderOverlay();
  state.sfx.tick();
}

function verdictTarget(p: number): void {
  state.verdictState = { step: 'confirm', draft: { kind: 'accuse', target: p } };
  renderOverlay();
  state.sfx.tick();
}

function verdictConfirm(): void {
  const draft = state.verdictState.draft;
  if (draft) judge(draft);
}

function verdictBack(): void {
  const draft = state.verdictState.draft;
  if (draft?.kind === 'accuse') {
    state.verdictState = { step: 'accuse', draft: null };
  } else {
    state.verdictState = { step: 'choose', draft: null };
  }
  renderOverlay();
  state.sfx.tick();
}

function judge(v: Verdict): void {
  const s = state.session;
  if (!s || s.over) return;
  if (v.kind === 'accuse' && (v.target < 0 || v.target >= NP)) return;
  const ep = s.judge(v);
  if (!ep) return;
  state.ep = ep;
  state.modal = null;

  if (state.mode === 'campaign' && state.current) {
    const entry: ArchiveEntry = {
      index: state.current.index,
      seed: s.c.seed,
      arch: s.c.arch,
      lesson: state.current.lesson,
      verdict: v.kind,
      target: v.kind === 'accuse' ? v.target : null,
      right: s.judgeWasRight() ?? false,
      spent: quotaUsed(s),
      costWho: s.meta.cost.kind === 'person' ? s.meta.cost.who : null,
      costKind: s.meta.cost.kind,
      confessionWho: s.meta.confession?.who ?? null,
    };
    const at = state.save.archive.findIndex((e) => e.index === entry.index);
    if (at >= 0) state.save.archive[at] = entry;
    else state.save.archive.push(entry);
    state.save.nextIndex = state.current.index + 1;
    state.save.current = currentSnapshot(s, state.current.index, state.current.lesson);
    state.storyOutro = storyOutro(state.current.index + 1, entry, state.save.archive);
    if (!state.demo) writeSave(state.save);
  }

  state.screen = 'epilogue';
  caseRefs = null;
  state.sfx.stamp();
  render();
}

/** 上一案错告的人如果成了本案凶手，换一颗同课程的种子；这是案情第一次因上一案改写。 */
function branchNext(picked: PickedCase): PickedCase {
  const last = state.save.archive[state.save.archive.length - 1];
  if (!last || last.verdict !== 'accuse' || last.right || last.target === null) return picked;
  if (picked.c.culprit !== last.target) return picked;
  for (let seed = picked.c.seed + 1; seed < picked.c.seed + 20000; seed++) {
    const c = generate(seed, picked.c.arch);
    if (!c || c.culprit === last.target) continue;
    if (picked.lesson && !picked.lesson.test(c)) continue;
    return { ...picked, c };
  }
  return picked;
}

function nextCase(): void {
  if (state.mode === 'free') {
    startFree(state.freeSeed + 1);
    return;
  }
  const next = state.save.nextIndex;
  state.save.current = null;
  if (next >= state.campaign.length) {
    if (!state.demo) writeSave(state.save);
    state.screen = 'ending';
    state.modal = null;
    caseRefs = null;
    render();
    return;
  }
  const picked = branchNext(state.campaign[next]!);
  if (!picked) {
    state.screen = 'ending';
    render();
    return;
  }
  state.campaign[next] = picked;
  startCase(picked);
  render();
}

function startCase(picked: PickedCase, quotaOverride?: number): void {
  const quota = quotaOverride ?? picked.quota;
  state.session = new Session(picked.c, quota);
  state.leads = buildLeads(picked.c, state.session.meta, state.save.archive);
  state.current = {
    index: picked.index - 1,
    total: state.campaign.length,
    lesson: picked.lesson?.title ?? null,
  };
  state.mode = 'campaign';
  state.freeSeed = -1;
  state.ep = null;
  state.modal = null;
  state.storyOutro = [];
  state.finale = null;
  state.log = [{ kind: 'system', text: `第 ${pad2(picked.index)} 案 · 卷宗打开。` }];
  state.verdictState = { step: 'choose', draft: null };
  caseRefs = null;
  state.save.nextIndex = picked.index - 1;
  state.screen = 'case';
  persist();
}

function startFree(seed: number): void {
  clearToasts();
  const c = generate(seed);
  if (!c) {
    toast('这个种子发不出一桩案子。', 'warn');
    return;
  }
  state.demo = false;
  state.mode = 'free';
  state.freeSeed = seed;
  state.session = new Session(c);
  state.leads = buildLeads(c, state.session.meta, []);
  state.current = { index: 0, total: 1, lesson: `自由调查 · 种子 ${seed}` };
  state.ep = null;
  state.modal = null;
  state.storyOutro = [];
  state.finale = null;
  state.log = [{ kind: 'system', text: `种子 ${seed} · 卷宗打开。` }];
  state.verdictState = { step: 'choose', draft: null };
  caseRefs = null;
  state.screen = 'case';
  render();
}

function startCampaign(): void {
  if (state.save.archive.length > 0 || state.save.current) {
    restartFlow();
    return;
  }
  beginCampaign();
}

function beginCampaign(): void {
  const picked = state.campaign[state.save.nextIndex];
  if (!picked) {
    state.screen = 'title';
    render();
    return;
  }
  state.demo = false;
  state.save.nextIndex = picked.index - 1;
  startCase(picked);
  render();
}

function restoreCurrent(): boolean {
  const cur = state.save.current;
  if (!cur) return false;
  const s = restoreSession(cur.snap);
  if (!s) {
    // 存档里那一局读不回来（规则变了 / 文件坏了）：干净地退回下一案。
    state.save.current = null;
    writeSave(state.save);
    return false;
  }
  state.mode = 'campaign';
  state.session = s;
  state.leads = buildLeads(s.c, s.meta, state.save.archive);
  state.current = { index: cur.index, total: state.campaign.length, lesson: cur.lesson };
  state.ep = s.verdict ? epilogue(s.c, s.meta, s.verdict) : null;
  const record = state.save.archive.find((e) => e.index === cur.index) ?? null;
  state.storyOutro = record ? storyOutro(cur.index + 1, record, state.save.archive) : [];
  state.finale = null;
  state.log = [{ kind: 'system', text: '卷宗重新打开。笔记从这一步开始记。' }];
  state.verdictState = { step: 'choose', draft: null };
  caseRefs = null;
  state.screen = s.verdict ? 'epilogue' : 'case';
  return true;
}

function continueCampaign(): void {
  if (!restoreCurrent()) {
    if (state.save.nextIndex >= state.campaign.length) {
      viewEnding();
      return;
    }
    const picked = state.campaign[state.save.nextIndex];
    if (!picked) {
      viewEnding();
      return;
    }
    startCase(picked);
  }
  render();
}

function backToTitle(): void {
  state.screen = 'title';
  state.modal = null;
  state.session = null;
  state.current = null;
  state.ep = null;
  state.storyOutro = [];
  state.finale = null;
  caseRefs = null;
  state.verdictState = { step: 'choose', draft: null };
  render();
}

function viewEnding(): void {
  if (state.mode === 'campaign' && state.save.nextIndex >= state.campaign.length) {
    state.save.current = null;
    if (!state.demo) writeSave(state.save);
  }
  state.screen = 'ending';
  state.modal = null;
  state.finale = null;
  clearToasts();
  caseRefs = null;
  render();
}

function chooseFinale(kind: FinaleChoice): void {
  state.finale = kind;
  state.sfx.stamp();
  render();
}

function restartFlow(): void {
  rememberOpener();
  state.modal = 'restart';
  renderOverlay();
  state.sfx.page();
}

function confirmRestart(): void {
  if (!state.demo) clearSave();
  state.save = freshSave();
  state.campaign = buildCampaign(CAMPAIGN_LENGTH, 0);
  state.demo = false;
  state.mode = 'campaign';
  state.session = null;
  state.current = null;
  state.ep = null;
  state.log = [];
  state.modal = null;
  state.storyOutro = [];
  state.finale = null;
  state.verdictState = { step: 'choose', draft: null };
  caseRefs = null;
  beginCampaign();
}

function toggleSound(): void {
  state.save.audio = !state.save.audio;
  state.sfx.setEnabled(state.save.audio);
  if (!state.demo && state.mode === 'campaign') writeSave(state.save);
  const b = document.querySelector<HTMLButtonElement>('[data-key="tool-sound"]');
  if (b) {
    b.replaceChildren(icon(state.save.audio ? 'sound' : 'mute'));
    b.title = state.save.audio ? '音效：开（M）' : '音效：关（M）';
  }
  if (state.save.audio) state.sfx.tick();
}

const actions: UiActions = {
  askPerson,
  surveyLoc,
  confrontPerson,
  followUp,
  examineConfession,
  checkTime,
  focusLead,
  openLeads,
  openBoard,
  openRules,
  openArchive,
  openVerdict,
  closeModal,
  verdictChoose,
  verdictTarget,
  verdictConfirm,
  verdictBack,
  judge,
  toggleSound,
  nextCase,
  backToTitle,
  startCampaign,
  continueCampaign,
  startFree,
  restartFlow,
  confirmRestart,
  viewEnding,
  chooseFinale,
};

/* ------------------------------------------------------------------ 键盘 */

function trapFocus(ev: KeyboardEvent): void {
  const nodes = overlay!.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
  );
  const list = Array.from(nodes);
  if (list.length === 0) return;
  const first = list[0];
  const last = list[list.length - 1];
  const active = document.activeElement;
  if (ev.shiftKey && (active === first || !overlay!.contains(active))) {
    ev.preventDefault();
    last.focus();
  } else if (!ev.shiftKey && (active === last || !overlay!.contains(active))) {
    ev.preventDefault();
    first.focus();
  }
}

window.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const target = ev.target;
  if (target instanceof HTMLElement && target.closest('input, textarea, select')) return;

  if (state.modal) {
    if (ev.key === 'Tab') {
      trapFocus(ev);
      return;
    }
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeModal();
      return;
    }
    if (state.modal === 'verdict') {
      if (state.verdictState.step === 'choose') {
        if (ev.key === '1') verdictChoose('accuse');
        else if (ev.key === '2') verdictChoose('suspend');
        else if (ev.key === '3') verdictChoose('bury');
      } else if (state.verdictState.step === 'accuse') {
        const n = Number(ev.key);
        if (Number.isInteger(n) && n >= 1 && n <= 5) verdictTarget(n - 1);
      }
      // confirm 步骤的 Enter 交给按钮自己处理 —— 否则焦点在"再想想"上也会签字。
    }
    return;
  }

  if (ev.key === '?' || ev.key === '？') {
    openRules();
    return;
  }
  const k = ev.key.toLowerCase();
  if (k === 'm') {
    toggleSound();
    return;
  }
  if (state.screen === 'case') {
    if (k === 'b') openBoard();
    else if (k === 'l') openLeads();
    else if (k === 'v') openVerdict();
    else if (k === 'a') openArchive();
    else if (k === 'h') openRules();
  }
});

/* ------------------------------------------------------------------ 演示 / 截图模式 */

function demoProgress(level: string): void {
  const s = state.session;
  if (!s) return;
  const push = (lines: string[]): void => pushLog(lines, 'line');
  const order = level === 'mid' || level === 'refuted' ? [0, 1, 3] : [0, 1, 2, 3, 4];
  for (const p of order) push(s.askPerson(p).lines);

  const lead = buildLeads(s.c, s.meta).find((l) => l.kind === 'physical');
  const key = lead && lead.target.kind === 'loc' ? lead.target.index : s.c.arch === 'S' ? s.c.M : s.c.F;
  if (level === 'mid') {
    push(s.surveyLoc(key).lines);
    return;
  }
  // full / refuted：跟着现场线索查一处。配额 6 时正好 5 问 + 1 查。
  if (s.traces[key] === undefined) push(s.surveyLoc(key).lines);
}

function synthArchive(cases: PickedCase[]): ArchiveEntry[] {
  return cases.map((p, i) => {
    const v: Verdict =
      i % 3 === 1
        ? { kind: 'suspend' }
        : i % 3 === 2
          ? { kind: 'bury' }
          : { kind: 'accuse', target: p.c.culprit };
    return {
      index: p.index - 1,
      seed: p.c.seed,
      arch: p.c.arch,
      lesson: p.lesson?.title ?? null,
      verdict: v.kind,
      target: v.kind === 'accuse' ? v.target : null,
      right: verdictIsRight(p.c, v),
      spent: 6 + (i % 2),
    };
  });
}

function demoBoot(): boolean {
  const params = new URLSearchParams(window.location.search);
  const demo = params.get('demo');
  if (!demo) return false;
  state.demo = true;
  state.save = freshSave();
  state.campaign = buildCampaign(CAMPAIGN_LENGTH, 0);
  const no = Math.max(1, Math.min(CAMPAIGN_LENGTH, Number(params.get('case') ?? '1') || 1));
  const picked = state.campaign[no - 1];

  if (demo === 'title') {
    state.screen = 'title';
    return true;
  }
  if (demo === 'ending') {
    state.save.archive = synthArchive(state.campaign);
    state.save.nextIndex = CAMPAIGN_LENGTH;
    state.screen = 'ending';
    return true;
  }

  startCase(picked);

  if (demo === 'archive') {
    state.save.archive = synthArchive(state.campaign.slice(0, no - 1));
    state.modal = 'archive';
  } else if (demo === 'case') {
    const progress = params.get('progress');
    if (progress) demoProgress(progress);
  } else if (demo === 'board') {
    demoProgress('full');
    state.modal = 'board';
  } else if (demo === 'verdict') {
    demoProgress('mid');
    const step = params.get('step');
    state.verdictState =
      step === 'accuse'
        ? { step: 'accuse', draft: null }
        : step === 'confirm'
          ? { step: 'confirm', draft: { kind: 'accuse', target: state.session!.c.culprit } }
          : { step: 'choose', draft: null };
    state.modal = 'verdict';
  } else if (demo === 'rules') {
    state.modal = 'rules';
  } else if (demo === 'epilogue') {
    demoProgress('full');
    const kind = params.get('verdict') ?? 'accuse';
    const target = Number(params.get('target') ?? state.session!.c.culprit);
    const v: Verdict =
      kind === 'suspend'
        ? { kind: 'suspend' }
        : kind === 'bury'
          ? { kind: 'bury' }
          : { kind: 'accuse', target };
    judge(v);
    return true;
  }
  return true;
}

/* ------------------------------------------------------------------ 启动 */

function boot(): void {
  const stored = loadSave();
  state.save = stored ?? freshSave();
  state.campaign = buildCampaign(CAMPAIGN_LENGTH, state.save.campaignSeed);
  state.sfx = new Sfx(state.save.audio);

  const demoed = demoBoot();
  if (!demoed) {
    if (!restoreCurrent()) state.screen = 'title';
  }
  render();

  window.addEventListener('pointerdown', () => state.sfx.unlock(), { once: true });
}

try {
  boot();
} catch (err) {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  stage.replaceChildren(
    createErrorCard(message),
  );
}

function createErrorCard(message: string): HTMLElement {
  const wrap = document.createElement('section');
  wrap.className = 'screen error-screen';
  const card = document.createElement('div');
  card.className = 'paper error-card';
  const h1 = document.createElement('h1');
  h1.textContent = '卷宗打不开了';
  const p = document.createElement('p');
  p.textContent = '把下面这行字连同你的浏览器版本一起发回来：';
  const code = document.createElement('code');
  code.textContent = message;
  const btn = document.createElement('button');
  btn.className = 'btn btn-ghost';
  btn.textContent = '清空本地存档后重试';
  btn.addEventListener('click', () => {
    clearSave();
    window.location.reload();
  });
  card.append(h1, p, code, btn);
  wrap.appendChild(card);
  return wrap;
}
