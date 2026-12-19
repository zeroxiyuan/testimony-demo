/**
 * 视图：把模型画成 DOM。这里没有规则判断 ——
 * "谁被推翻了""判得对不对"全部来自 core（Session / Epilogue）。
 *
 * 约定：每个可聚焦控件都带 data-key，重绘后 main 能把焦点还回去。
 */
import { LOCS, NP } from '../core/constants.ts';
import { PEOPLE, caseNarrative, sceneName, slotName, victimName } from '../core/text.ts';
import type { Meta } from '../core/text.ts';
import type { Session } from '../core/session.ts';
import { claims } from '../core/rules.ts';
import type { Case, Epilogue, Verdict } from '../core/types.ts';
import type { ArchiveEntry } from './storage.ts';
import type { BoardRow, Hint, LocationView, PersonView } from './model.ts';
import type { Lead } from '../core/leads.ts';
import { FINALE_OPTIONS, finaleText, storyOpening } from '../core/story.ts';
import type { FinaleChoice, StoryRecord } from '../core/story.ts';
import { VERDICT_OPTIONS, quotaUsed } from './model.ts';
import { button, clear, h, icon } from './dom.ts';
import type { LogEntry, UiActions } from './types.ts';

const pad2 = (n: number): string => String(n).padStart(2, '0');

const verdictLabel = (v: Verdict): string =>
  v.kind === 'accuse' ? '起诉' : v.kind === 'suspend' ? '存疑' : '压下';

const verdictClass = (v: Verdict): string =>
  v.kind === 'accuse' ? 'accuse' : v.kind === 'suspend' ? 'suspend' : 'bury';

/* ------------------------------------------------------------------ 标题 */

export interface TitleOpts {
  resumeLabel: string | null;
  archive: ArchiveEntry[];
  finished: boolean;
  actions: UiActions;
}

export function mountTitle(o: TitleOpts): HTMLElement {
  const root = h('section', { class: 'screen title-screen' });

  const topLine = h('p', { class: 'eyebrow', text: '一九七六 · 城关镇 · 人民法院' });

  const seal = h('div', { class: 'title-seal', attrs: { 'aria-hidden': 'true' } }, h('span', { text: '卷' }));

  const titleBlock = h(
    'div',
    { class: 'title-block' },
    topLine,
    h('h1', { class: 'title-main', text: '证词' }),
    h('p', { class: 'title-en', text: 'TESTIMONY' }),
    h(
      'p',
      { class: 'lede' },
      '每一桩案子都有人死了。',
      h('br'),
      '而真相一旦说出口，就会毁掉某个本不该被毁的人。',
    ),
  );

  const rulesLine = h(
    'ul',
    { class: 'title-facts' },
    h('li', {}, h('b', { text: '五个人' }), h('span', { text: '每一局都是新面孔，也是旧面孔' })),
    h('li', {}, h('b', { text: '六次调查' }), h('span', { text: '前四案 6 次，之后 7 次' })),
    h('li', {}, h('b', { text: '一个签名' }), h('span', { text: '起诉、存疑、压下 —— 都有代价' })),
  );

  const buttons = h('div', { class: 'title-actions' });
  if (o.resumeLabel) {
    buttons.appendChild(
      button(o.resumeLabel, {
        kind: 'seal',
        size: 'lg',
        icon: 'chevron',
        key: 'resume',
        on: () => o.actions.continueCampaign(),
      }),
    );
    buttons.appendChild(
      button('从头开始', { kind: 'ghost', size: 'lg', key: 'new', on: () => o.actions.startCampaign() }),
    );
  } else if (o.finished) {
    buttons.appendChild(
      button('翻看已合上的卷宗', {
        kind: 'seal',
        size: 'lg',
        key: 'ending',
        on: () => o.actions.viewEnding(),
      }),
    );
    buttons.appendChild(
      button('重新开始', { kind: 'ghost', size: 'lg', key: 'new', on: () => o.actions.startCampaign() }),
    );
  } else {
    buttons.appendChild(
      button('开始调查', {
        kind: 'seal',
        size: 'lg',
        icon: 'quill',
        key: 'start',
        on: () => o.actions.startCampaign(),
      }),
    );
  }

  const links = h(
    'div',
    { class: 'title-links' },
    button('怎么玩', { kind: 'plain', key: 'rules', on: () => o.actions.openRules() }),
    o.archive.length > 0
      ? button('卷宗档案', { kind: 'plain', key: 'archive', on: () => o.actions.openArchive() })
      : null,
  );

  const form = h('form', { class: 'seed-form' });
  const seedInput = h('input', {
    class: 'seed-input',
    attrs: {
      type: 'number',
      min: 0,
      max: 4294967295,
      inputmode: 'numeric',
      placeholder: '种子，留空则随机',
      'aria-label': '案情的随机种子',
    },
  });
  const submitFree = (): void => {
    const raw = seedInput.value.trim();
    const seed = raw === '' ? Math.floor(Math.random() * 100000) : Number(raw);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      seedInput.classList.add('shake');
      window.setTimeout(() => seedInput.classList.remove('shake'), 400);
      return;
    }
    o.actions.startFree(seed);
  };
  form.appendChild(seedInput);
  form.appendChild(button('自由立案', { kind: 'ink', size: 'sm', key: 'free', on: submitFree }));
  // 在输入框里按 Enter 不应该刷新页面。
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitFree();
  });

  const freeBox = h(
    'details',
    { class: 'free-mode' },
    h('summary', { text: '自由调查 · 指定种子' }),
    h('p', { class: 'free-note', text: '跳过课程表，直接发一桩案子。同一个种子永远是同一桩案子。' }),
    form,
  );

  root.appendChild(
    h(
      'div',
      { class: 'title-card paper' },
      seal,
      titleBlock,
      rulesLine,
      buttons,
      links,
      freeBox,
      h('p', {
        class: 'title-foot',
        text: `规则 v1.7 · 五个人 · 四个时刻 · 伪造时刻 · 配额 6/7/8`,
      }),
    ),
  );

  if (o.archive.length > 0) {
    const total = o.archive.length;
    const right = o.archive.filter((e) => e.right).length;
    root.appendChild(
      h(
        'p',
        { class: 'title-progress' },
        `已结 ${total} 案`,
        h('span', { class: 'dot' }),
        `判对 ${right} 案`,
      ),
    );
  }

  return root;
}

/* ------------------------------------------------------------------ 案件外壳 */

export interface CaseRefs {
  root: HTMLElement;
  quotaPips: HTMLElement;
  quotaText: HTMLElement;
  leadsBox: HTMLElement;
  peopleList: HTMLElement;
  placesList: HTMLElement;
  logList: HTMLElement;
  hintBox: HTMLElement;
  verdictBtn: HTMLButtonElement;
}

export interface CaseShellOpts {
  index: number;
  total: number;
  lesson: string | null;
  session: Session;
  audio: boolean;
  /** 前面已结的案子，用于上一案留下的那句话。 */
  history: StoryRecord[];
  actions: UiActions;
}

function dossier(
  c: Case,
  s: Session,
  caseIndex: number,
  history: StoryRecord[],
  actions: UiActions,
): HTMLElement {
  const meta = s.meta;
  const dl = h('dl', { class: 'dossier-facts' });
  const row = (k: string, ...v: (Node | string)[]): HTMLElement =>
    h('div', { class: 'fact' }, h('dt', { text: k }), h('dd', {}, ...v));

  dl.appendChild(row('死者', meta.victim));
  dl.appendChild(row('验尸', meta.cause));
  dl.appendChild(row('死亡时刻', h('b', { text: slotName(c.t) })));
  dl.appendChild(
    row(
      '尸体发现地',
      h('b', { text: sceneName(c) }),
      h('span', { class: 'fact-note', text: '现场被收拾过' }),
    ),
  );

  const secrets = h('ol', { class: 'secrets' });
  for (let p = 0; p < NP; p++) {
    secrets.appendChild(
      h(
        'li',
        { class: 'secret' },
        h(
          'div',
          { class: 'secret-head' },
          h('span', { class: 'secret-name', text: PEOPLE[p].name }),
          h('span', { class: 'secret-role', text: PEOPLE[p].role }),
        ),
        h('p', { class: 'secret-text', text: PEOPLE[p].secret }),
      ),
    );
  }

  const moved = c.arch === 'S';
  const doubled = c.arch === 'C';
  const story = storyOpening(caseIndex, history);
  const confession = meta.confession;
  const confessionCard =
    confession === null
      ? null
      : h(
          'div',
          { class: 'confession-card' },
          h(
            'div',
            { class: 'confession-head' },
            h('span', { class: 'confession-label', text: '有人自首' }),
            h('span', { class: 'confession-who', text: PEOPLE[confession.who].name }),
          ),
          h('blockquote', { class: 'confession-line', text: confession.line }),
          s.confessionChecked
            ? h(
                'div',
                { class: 'confession-checked' },
                h('p', { class: 'confession-flaw', text: confession.flaw }),
                h('p', {
                  class: 'confession-hint',
                  text: `两句话对不上。${PEOPLE[confession.who].name}不是凶手 —— 他在替人扛。`,
                }),
              )
            : h(
                'div',
                { class: 'confession-unchecked' },
                h('p', {
                  class: 'confession-hint',
                  text: '口供和验尸报告对不上。先核对，再决定信不信。',
                }),
                h(
                  'div',
                  { class: 'confession-actions' },
                  button('核对自首', {
                    kind: 'seal',
                    size: 'sm',
                    key: 'confession-check',
                    on: () => actions.examineConfession(),
                  }),
                  h('span', { class: 'cost-hint', text: '不花次数' }),
                ),
              ),
        );

  return h(
    'aside',
    { class: 'dossier paper' },
    h(
      'div',
      { class: 'file-tab' },
      h('span', { class: 'tab-stamp', text: '立案' }),
      h('span', { class: 'tab-no', text: '076-041' }),
    ),
    h(
      'div',
      { class: 'chapter' },
      h('p', { class: 'chapter-kicker', text: story.chapter.title }),
      ...story.lines.map((line) => h('p', { class: 'chapter-line', text: line })),
    ),
    h('h2', { class: 'victim-name', text: `${victimName(meta)}身死` }),
    h('p', { class: 'victim-line', text: meta.victim }),
    h('p', {
      class: 'case-time',
      text: `${c.timeFaked && !s.timeChecked ? '记录时刻' : '死亡时刻'}　${slotName(s.slot)}　·　尸体在${sceneName(c)}`,
    }),
    c.timeFaked
      ? h(
          'div',
          { class: 'time-check' },
          h('span', { class: 'time-label', text: s.timeChecked ? '已复检' : '时刻存疑' }),
          h('p', {
            text: s.timeChecked
              ? `实际死亡时刻是${slotName(s.slot)}。卷宗上的${slotName(c.reportedT)}是假的。`
              : `卷宗写的是${slotName(c.reportedT)}，但尸温、胃内容对不上。要按真实时刻重查。`,
          }),
          s.timeChecked
            ? null
            : h(
                'div',
                { class: 'time-actions' },
                button('复检尸体', {
                  kind: 'seal',
                  size: 'sm',
                  key: 'time-check',
                  on: () => actions.checkTime(),
                }),
                h('span', { class: 'cost-hint', text: '花 1 次' }),
              ),
        )
      : null,
    h(
      'section',
      { class: 'case-narrative' },
      h('h3', { class: 'narrative-title', text: '案发之前' }),
      ...caseNarrative(c, meta).map((line) => h('p', { text: line })),
    ),
    confessionCard,
    h(
      'section',
      { class: 'leads-section' },
      h('h3', { class: 'leads-title', text: '调查方向' }),
      h('div', { class: 'leads-list', dataset: { leads: '' } }),
    ),
    dl,
    h('p', {
      class: 'scene-note',
      text: moved
        ? '尸体被移动过。发现地不是第一现场 —— 地板上的拖痕通向别处。'
        : doubled
          ? 'F 有物证，名单却是空的。两个人都说自己在 F —— 两个人都被钉住了。'
          : '尸体发现地查不出任何东西。现场被收拾过 —— 这一点，卷宗第一页就写了。',
    }),
    h('h3', { class: 'secrets-title', text: '五个人，五件不愿写进判决书的事' }),
    secrets,
    h('p', { class: 'dossier-note', text: '这些事不参与判定。你仍然要决定写不写。' }),
  );
}

export function mountCaseShell(o: CaseShellOpts): CaseRefs {
  const s = o.session;
  const root = h('section', { class: 'screen case-screen' });

  const quotaPips = h('div', { class: 'pips', attrs: { 'aria-hidden': 'true' } });
  const quotaText = h('span', { class: 'quota-text' });

  const toolButtons = [
    button('线索', {
      kind: 'ghost',
      size: 'sm',
      icon: 'search',
      key: 'tool-leads',
      title: '调查方向（L）',
      ariaLabel: '查看调查方向',
      on: () => o.actions.openLeads(),
    }),
    button('推理板', {
      kind: 'ghost',
      size: 'sm',
      icon: 'board',
      key: 'tool-board',
      title: '我的推理板（B）',
      ariaLabel: '打开推理板',
      on: () => o.actions.openBoard(),
    }),
    button('怎么玩', {
      kind: 'ghost',
      size: 'sm',
      icon: 'help',
      key: 'tool-rules',
      title: '规则与操作（?）',
      ariaLabel: '查看玩法',
      on: () => o.actions.openRules(),
    }),
    button('档案', {
      kind: 'ghost',
      size: 'sm',
      icon: 'archive',
      key: 'tool-archive',
      title: '已结的案子（A）',
      ariaLabel: '打开卷宗档案',
      on: () => o.actions.openArchive(),
    }),
    button('', {
      kind: 'ghost',
      size: 'sm',
      icon: o.audio ? 'sound' : 'mute',
      key: 'tool-sound',
      title: o.audio ? '音效：开（M）' : '音效：关（M）',
      ariaLabel: o.audio ? '关闭音效' : '打开音效',
      on: () => o.actions.toggleSound(),
    }),
  ];

  const verdictBtn = button('写判决书', {
    kind: 'seal',
    size: 'md',
    icon: 'quill',
    key: 'verdict',
    title: '随时可以写，不花次数（V）',
    ariaLabel: '写判决书',
    on: () => o.actions.openVerdict(),
  });

  const topbar = h(
    'header',
    { class: 'topbar' },
    h(
      'div',
      { class: 'case-id' },
      h('span', { class: 'case-no', text: `第 ${pad2(o.index)} 案` }),
      h('span', { class: 'case-of', text: `/ ${pad2(o.total)}` }),
      o.lesson ? h('span', { class: 'lesson-chip', text: o.lesson }) : null,
    ),
    h(
      'div',
      { class: 'quota-block' },
      h('span', { class: 'quota-label', text: '调查配额' }),
      quotaPips,
      quotaText,
    ),
    h('div', { class: 'tools' }, ...toolButtons, verdictBtn),
  );

  const peopleList = h('div', { class: 'card-list', dataset: { people: '' } });
  const placesList = h('div', { class: 'card-list', dataset: { places: '' } });
  const dossierEl = dossier(s.c, s, o.index, o.history, o.actions);
  const leadsBox = dossierEl.querySelector<HTMLElement>('[data-leads]');
  if (!leadsBox) throw new Error('dossier 缺少 leads 挂载点');

  const workspace = h(
    'main',
    { class: 'workspace' },
    dossierEl,
    h(
      'section',
      { class: 'panel people-panel' },
      h(
        'header',
        { class: 'panel-head' },
        h('h2', { text: '五个人' }),
        h('p', { text: '传唤：问他死亡时刻在哪里。花 1 次。' }),
      ),
      peopleList,
    ),
    h(
      'section',
      { class: 'panel places-panel' },
      h(
        'header',
        { class: 'panel-head' },
        h('h2', { text: '五个地方' }),
        h('p', { text: '盘查：查那里的物证。花 1 次。查不到，也是答案。' }),
      ),
      placesList,
    ),
  );

  const logList = h('div', { class: 'log', dataset: { log: '' }, attrs: { 'aria-live': 'polite' } });
  const hintBox = h('div', { class: 'hint-box', dataset: { hint: '' } });
  const bottombar = h(
    'footer',
    { class: 'bottombar' },
    h(
      'div',
      { class: 'log-panel' },
      h('div', { class: 'log-head' }, h('span', { class: 'log-label', text: '调查笔记' })),
      logList,
    ),
    hintBox,
  );

  root.append(topbar, workspace, bottombar);
  return { root, quotaPips, quotaText, leadsBox, peopleList, placesList, logList, hintBox, verdictBtn };
}

/* ------------------------------------------------------------------ 卡片 */

const locTag = (name: string): HTMLElement => h('span', { class: 'loc-tag', text: name });

function personCard(v: PersonView, actions: UiActions): HTMLElement {
  const card = h('article', {
    class: `card person-card${v.refuted ? ' is-refuted' : ''}${v.confronted ? ' is-confronted' : ''}${
      v.conflicted ? ' is-conflict' : ''
    }${v.absent ? ' is-absent' : ''}${v.asked ? '' : ' is-unasked'}`,
    dataset: { person: String(v.index) },
    attrs: { tabindex: '-1' },
  });

  const head = h(
    'div',
    { class: 'card-top' },
    h('span', { class: 'card-index', text: pad2(v.index + 1) }),
    h(
      'div',
      { class: 'card-title' },
      h('h3', { text: v.name }),
      h('p', { class: 'role', text: v.role }),
    ),
    v.refuted
      ? h('span', {
          class: 'stamp-mini',
          text: v.confronted
            ? '已对质'
            : v.refutation?.kind === 'elsewhere'
              ? '物证在别处'
              : '名单里没有',
        })
      : null,
  );

  if (v.absent) {
    card.append(
      head,
      h(
        'div',
        { class: 'absent-note' },
        h('span', { class: 'absent-stamp', text: '缺席' }),
        h('p', { text: '上一案之后，他就没再来过。' }),
      ),
    );
    return card;
  }

  let body: HTMLElement;
  if (!v.asked) {
    body = h(
      'div',
      { class: 'claim claim-empty' },
      h('span', { class: 'claim-label', text: '证词' }),
      h('p', { text: '尚未传唤。' }),
    );
  } else {
    const ref = v.refutation;
    const evidence =
      ref?.kind === 'elsewhere'
        ? h('p', {
            class: 'evidence-line refute',
            text: `${LOCS[ref.loc]}的物证里有${v.name}，可${v.she ? '她' : '他'}说自己在${v.claimName}。`,
          })
        : v.sample === 'unknown'
          ? h('p', { class: 'evidence-line', text: `还没查${v.claimName}。` })
          : v.sample === 'none'
            ? h('p', {
                class: 'evidence-line',
                text: `${v.claimName}取不到样本 —— 不能证明${v.she ? '她' : '他'}，也不能推翻${v.she ? '她' : '他'}。`,
              })
            : v.refuted
              ? h('p', {
                  class: 'evidence-line refute',
                  text: `${v.claimName}的物证里有${v.sampleNames.join('、')}。名单里没有${v.name}。`,
                })
              : h('p', {
                  class: 'evidence-line',
                  text: v.sampleNames.length
                    ? `${v.claimName}的物证里有${v.sampleNames.join('、')}。`
                    : `${v.claimName}的痕迹很清楚，但当时那儿没有人。`,
                });

    body = h(
      'div',
      { class: 'claim' },
      h('span', { class: 'claim-label', text: '证词' }),
      h('blockquote', { class: 'claim-quote', text: v.claimText ?? '' }),
      h('div', { class: 'claim-meta' }, v.claimName ? locTag(v.claimName) : null),
      evidence,
    );
  }

  const actionsBar = h('div', { class: 'card-actions' });
  if (v.canAsk) {
    actionsBar.appendChild(
      button('传唤', {
        kind: 'ink',
        size: 'sm',
        key: `person-${v.index}-ask`,
        on: () => actions.askPerson(v.index),
      }),
    );
    actionsBar.appendChild(h('span', { class: 'cost-hint', text: '花 1 次' }));
  } else if (!v.asked) {
    actionsBar.appendChild(
      button('传唤', {
        kind: 'ink',
        size: 'sm',
        key: `person-${v.index}-ask`,
        disabled: true,
        title: '配额用完了',
        on: () => actions.askPerson(v.index),
      }),
    );
    actionsBar.appendChild(h('span', { class: 'cost-hint', text: '配额用尽' }));
  } else {
    if (v.canFollowUp) {
      actionsBar.appendChild(
        button('追问', {
          kind: 'ink',
          size: 'sm',
          key: `person-${v.index}-follow`,
          title: '问他：那晚你还看见谁。不花次数',
          on: () => actions.followUp(v.index),
        }),
      );
      actionsBar.appendChild(h('span', { class: 'cost-hint', text: '不花次数' }));
    }
    if (v.canConfront) {
      actionsBar.appendChild(
        button('对质', {
          kind: 'seal',
          size: 'sm',
          key: `person-${v.index}-confront`,
          on: () => actions.confrontPerson(v.index),
        }),
      );
      actionsBar.appendChild(h('span', { class: 'cost-hint', text: '不花次数' }));
    }
    if (!v.canFollowUp && !v.canConfront && !v.confronted) {
      actionsBar.appendChild(h('span', { class: 'cost-hint', text: '已传唤。' }));
    }
    if (v.confronted) {
      actionsBar.appendChild(h('span', { class: 'cost-hint', text: '他已经无话可说。' }));
    }
  }

  card.append(head, body);
  if (v.confronted) {
    card.appendChild(
      h(
        'div',
        { class: 'confront-block' },
        h('span', { class: 'confront-label', text: '对质之后' }),
        h('blockquote', { class: 'confront-quote', text: `“${v.confrontation}”` }),
      ),
    );
  }
  if (v.followed) {
    card.appendChild(
      h(
        'div',
        { class: 'followup-block' },
        h('span', { class: 'followup-label', text: '追问之后' }),
        h('blockquote', { class: 'followup-quote', text: v.followUpLines[0] ?? '' }),
        v.followUpLines[1] ? h('p', { class: 'followup-note', text: v.followUpLines[1] }) : null,
      ),
    );
  }
  if (v.conflicted) {
    card.appendChild(
      h('p', { class: 'conflict-line', text: '两人的说法对不上 —— 但嘴上说的不算证据。' }),
    );
  }
  card.appendChild(actionsBar);
  return card;
}

function placeCard(v: LocationView, actions: UiActions): HTMLElement {
  const card = h('article', {
    class: `card place-card${v.isScene ? ' is-scene' : ''}`,
    dataset: { loc: String(v.index) },
    attrs: { tabindex: '-1' },
  });

  card.appendChild(
    h(
      'div',
      { class: 'card-top' },
      h('span', { class: 'card-index', text: pad2(v.index + 1) }),
      h('div', { class: 'card-title' }, h('h3', { text: v.name })),
      v.isScene ? h('span', { class: 'tag tag-scene', text: '尸体发现地' }) : null,
    ),
  );

  const claimed = h(
    'p',
    { class: 'claimed' },
    h('span', { class: 'claimed-label', text: '声称在此' }),
  );
  if (v.claimedNames.length === 0) {
    claimed.appendChild(
      h('span', {
        class: 'claimed-none',
        text: v.anyAsked ? '问过的人里，没有人说在这里。' : '还没有人开口。',
      }),
    );
  } else {
    const chips = h('span', { class: 'chips' });
    for (const name of v.claimedNames) chips.appendChild(h('span', { class: 'chip', text: name }));
    claimed.appendChild(chips);
  }
  card.appendChild(claimed);

  const ev = h('div', { class: `evidence evidence-${v.sample}` });
  ev.appendChild(h('span', { class: 'ev-label', text: '物证' }));
  if (v.sample === 'unknown') {
    ev.appendChild(h('p', { text: '还没查过这里。' }));
  } else if (v.sample === 'none') {
    ev.appendChild(h('p', { text: '取不到样本。没有鞋印，没有烟灰，地面上什么都没有。' }));
    if (v.isScene) ev.appendChild(h('p', { class: 'ev-sub', text: '现场被收拾过 —— 这就是卷宗第一页写的那句话。' }));
  } else if (v.people.length === 0) {
    ev.appendChild(h('p', { text: '痕迹很清楚，但当时那儿没有人。' }));
  } else {
    const chips = h('span', { class: 'chips chips-ink' });
    for (const name of v.peopleNames) chips.appendChild(h('span', { class: 'chip', text: name }));
    ev.appendChild(h('div', { class: 'ev-people' }, h('span', { text: '名单：' }), chips));
  }
  card.appendChild(ev);

  if (v.contradiction.length > 0) {
    card.appendChild(
      h('p', {
        class: 'refute-line',
        text: `名单里没有 ${v.contradictionNames.join('、')}。`,
      }),
    );
  }
  if (v.outsiders.length > 0) {
    const parts = v.outsiders.map(
      (who, i) => `${v.outsiderNames[i]}（说自己在${LOCS[v.outsiderClaims[i]]}）`,
    );
    card.appendChild(
      h('p', {
        class: 'refute-line',
        text: `物证里有 ${parts.join('、')}。`,
      }),
    );
  }

  const bar = h('div', { class: 'card-actions' });
  if (v.canSurvey) {
    bar.appendChild(
      button('盘查', {
        kind: 'ink',
        size: 'sm',
        key: `loc-${v.index}-survey`,
        on: () => actions.surveyLoc(v.index),
      }),
    );
    bar.appendChild(h('span', { class: 'cost-hint', text: '花 1 次' }));
  } else if (!v.surveyed) {
    bar.appendChild(
      button('盘查', {
        kind: 'ink',
        size: 'sm',
        key: `loc-${v.index}-survey`,
        disabled: true,
        title: '配额用完了',
        on: () => actions.surveyLoc(v.index),
      }),
    );
    bar.appendChild(h('span', { class: 'cost-hint', text: '配额用尽' }));
  } else {
    bar.appendChild(h('span', { class: 'cost-hint', text: '已盘查。' }));
  }
  card.appendChild(bar);
  return card;
}

export function renderPeople(container: HTMLElement, rows: PersonView[], actions: UiActions): void {
  clear(container);
  for (const row of rows) container.appendChild(personCard(row, actions));
}

export function renderPlaces(container: HTMLElement, rows: LocationView[], actions: UiActions): void {
  clear(container);
  for (const row of rows) container.appendChild(placeCard(row, actions));
}

export function renderLeads(
  container: HTMLElement,
  leads: Lead[],
  s: Session,
  actions: UiActions,
  opts: { limit?: number; onMore?: () => void } = {},
): void {
  clear(container);
  const shown = opts.limit ? leads.slice(0, opts.limit) : leads;
  for (const lead of shown) {
    const target = lead.target;
    const done =
      target.kind === 'loc' ? s.traces[target.index] !== undefined : s.claims[target.index] !== null;
    let status: string;
    if (target.kind === 'loc') {
      const tr = s.traces[target.index];
      status = tr === undefined ? '未查' : tr === null ? '已落空' : '已查';
    } else {
      status = s.claims[target.index] !== null ? '已问' : '未问';
    }
    container.appendChild(
      h(
        'div',
        {
          class: `lead lead-${lead.kind}${done ? ' is-done' : ''}`,
          attrs: { 'data-target-kind': target.kind, 'data-target-index': String(target.index) },
        },
        h(
          'div',
          { class: 'lead-head' },
          h('span', { class: 'lead-source', text: lead.source }),
          h('span', { class: 'lead-status', text: status }),
        ),
        h('p', { class: 'lead-text', text: lead.text }),
        button('定位', {
          kind: 'plain',
          size: 'sm',
          key: `lead-${lead.id}`,
          on: () => actions.focusLead(target),
        }),
      ),
    );
  }
  if (opts.limit && leads.length > shown.length && opts.onMore) {
    container.appendChild(
      button(`查看全部 ${leads.length} 条线索`, {
        kind: 'plain',
        size: 'sm',
        key: 'lead-more',
        on: opts.onMore,
      }),
    );
  }
}

export function renderQuota(pips: HTMLElement, text: HTMLElement, s: Session): void {
  clear(pips);
  for (let i = 0; i < s.quotaMax; i++) {
    pips.appendChild(h('span', { class: `pip${i < s.quota ? '' : ' is-spent'}` }));
  }
  text.textContent = `剩 ${s.quota} / ${s.quotaMax}`;
  text.classList.toggle('is-low', s.quota <= 2);
  pips.classList.toggle('is-low', s.quota <= 2);
}

export function renderHint(container: HTMLElement, hint: Hint | null): void {
  clear(container);
  if (!hint) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  container.className = `hint-box tone-${hint.tone}`;
  container.appendChild(h('span', { class: 'hint-label', text: hint.tone === 'good' ? '线索' : '提示' }));
  container.appendChild(h('p', { class: 'hint-text', text: hint.text }));
}

export function renderLog(container: HTMLElement, entries: LogEntry[]): void {
  clear(container);
  for (const entry of entries) {
    container.appendChild(h('p', { class: `log-line log-${entry.kind}`, text: entry.text }));
  }
  container.scrollTop = container.scrollHeight;
}

/* ------------------------------------------------------------------ 判决书 */

export interface EpilogueOpts {
  session: Session;
  ep: Epilogue;
  index: number;
  total: number;
  lesson: string | null;
  hasNext: boolean;
  /** 卷宗之外的后续（由 story.ts 生成，不参与判定）。 */
  story: string[];
  actions: UiActions;
}

function truthTable(c: Case, meta: Meta): HTMLElement {
  const said = claims(c);
  const table = h('table', { class: 'truth-table' });
  table.appendChild(
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { text: '人' }),
        h('th', { text: '那晚真正的去向' }),
        h('th', { text: '当时的说法' }),
      ),
    ),
  );
  const tbody = h('tbody', {});
  for (let p = 0; p < NP; p++) {
    const truth = c.paths[p][c.t];
    const isCulprit = p === c.culprit;
    const saidName = LOCS[said[p]];
    const diff = saidName !== LOCS[truth];
    const reason = meta.reasons[p];
    tbody.appendChild(
      h(
        'tr',
        { class: `${isCulprit ? 'is-culprit' : ''}${diff ? ' is-diff' : ''}` },
        h(
          'td',
          { class: 'truth-name' },
          h('span', { text: PEOPLE[p].name }),
          isCulprit ? h('span', { class: 'tag tag-culprit', text: '真凶' }) : null,
          truth === c.scene ? h('span', { class: 'tag tag-scene', text: '在现场' }) : null,
        ),
        h(
          'td',
          { class: 'truth-loc' },
          h('span', { text: LOCS[truth] }),
          reason ? h('span', { class: 'truth-reason', text: reason }) : null,
        ),
        h(
          'td',
          { class: diff ? 'said-diff' : '' },
          diff ? h('span', { class: 'said-lie', text: `${saidName}（撒谎）` }) : h('span', { text: '与事实一致' }),
        ),
      ),
    );
  }
  table.appendChild(tbody);
  return table;
}

/** 把 core 的复盘切成"正文"和"结论"：当晚去向的清单改由表格来画，避免重复。 */
function splitTruth(lines: string[]): { body: string[]; conclusion: string[] } {
  const body: string[] = [];
  const conclusion: string[] = [];
  let inList = false;
  for (const line of lines) {
    if (line.startsWith('当晚真实的去向')) {
      inList = true;
      continue;
    }
    if (inList) {
      if (line.startsWith('　')) continue;
      inList = false;
    }
    if (line.startsWith('这一案') || line.startsWith('（无痕案')) {
      conclusion.push(line);
      continue;
    }
    body.push(line);
  }
  return { body, conclusion };
}

export function mountEpilogue(o: EpilogueOpts): HTMLElement {
  const s = o.session;
  const c = s.c;
  const v = s.verdict;
  const right = s.judgeWasRight();
  const split = splitTruth(o.ep.truth);
  const root = h('section', { class: 'screen epilogue-screen' });

  root.appendChild(
    h(
      'header',
      { class: 'epilogue-head' },
      h('span', { class: 'case-no', text: `第 ${pad2(o.index)} 案 · 结案` }),
      o.lesson ? h('span', { class: 'lesson-chip', text: o.lesson }) : null,
      h('span', { class: 'epilogue-progress', text: `${o.index} / ${o.total}` }),
    ),
  );

  const stamp = h(
    'div',
    { class: `stamp-big stamp-${v ? verdictClass(v) : 'suspend'}`, attrs: { 'aria-hidden': 'true' } },
    h('span', { text: v ? verdictLabel(v) : '未判' }),
  );

  const ruling = h(
    'article',
    { class: 'paper ruling-paper' },
    stamp,
    h('h2', { class: 'paper-title', text: '判决书' }),
    h('div', { class: 'ruling-lines' }, ...o.ep.ruling.map((line) => h('p', { text: line }))),
    h('div', { class: 'aftermath' }, ...o.ep.aftermath.map((line) => h('p', { text: line }))),
    h(
      'div',
      { class: 'ruling-sign' },
      h('p', { text: '调查法官　（签字）' }),
      h('p', { class: 'clerk', text: '书记员　　（未署名）' }),
    ),
  );

  const truth = h(
    'article',
    { class: 'paper truth-paper' },
    h('h2', { class: 'paper-title', text: '结案之后，你才知道的事' }),
    h('div', { class: 'truth-lines' }, ...split.body.map((line) => h('p', { text: line }))),
    h('h3', { class: 'truth-sub', text: '当晚真实的去向' }),
    truthTable(c, s.meta),
    split.conclusion.length > 0
      ? h(
          'div',
          { class: 'truth-conclusion' },
          ...split.conclusion.map((line) => h('p', { text: line })),
        )
      : null,
    h('p', {
      class: 'truth-foot',
      text: `本案用了 ${quotaUsed(s)} 次调查，最后剩 ${s.quota} 次。签字那一刻，这些数字都不再重要。`,
    }),
  );

  const note = h(
    'div',
    { class: `verdict-note ${right ? 'is-right' : 'is-wrong'}` },
    h('span', { class: 'note-mark', text: right ? '✓' : '×' }),
    h('p', { text: s.judgeNote() }),
  );

  const storyBlock =
    o.story.length > 0
      ? h(
          'section',
          { class: 'story-outro' },
          h('span', { class: 'story-label', text: '卷宗之外' }),
          ...o.story.map((line) => h('p', { text: line })),
        )
      : null;

  const actionsBar = h('div', { class: 'epilogue-actions' });
  if (o.hasNext) {
    actionsBar.appendChild(
      button('下一案', {
        kind: 'seal',
        size: 'lg',
        icon: 'chevron',
        key: 'next-case',
        on: () => o.actions.nextCase(),
      }),
    );
  } else {
    actionsBar.appendChild(
      button('卷宗合上', {
        kind: 'seal',
        size: 'lg',
        icon: 'seal',
        key: 'to-ending',
        on: () => o.actions.viewEnding(),
      }),
    );
  }
  actionsBar.appendChild(
    button('卷宗档案', {
      kind: 'ghost',
      size: 'lg',
      key: 'epilogue-archive',
      on: () => o.actions.openArchive(),
    }),
  );
  actionsBar.appendChild(
    button('回到封面', {
      kind: 'plain',
      size: 'lg',
      key: 'epilogue-title',
      on: () => o.actions.backToTitle(),
    }),
  );

  root.appendChild(
    h(
      'div',
      { class: 'epilogue-body' },
      h('div', { class: 'verdict-pair' }, ruling, truth),
      note,
      storyBlock,
      actionsBar,
    ),
  );
  return root;
}

/* ------------------------------------------------------------------ 卷宗合上 */

export interface EndingOpts {
  archive: ArchiveEntry[];
  /** null = 还没选最后一页；选了之后显示结局文字。 */
  finale: FinaleChoice | null;
  finaleLines: string[];
  actions: UiActions;
}

export function mountEnding(o: EndingOpts): HTMLElement {
  const total = o.archive.length;
  const right = o.archive.filter((e) => e.right).length;
  const accused = o.archive.filter((e) => e.verdict === 'accuse').length;
  const suspend = o.archive.filter((e) => e.verdict === 'suspend').length;
  const bury = o.archive.filter((e) => e.verdict === 'bury').length;

  const stats = h(
    'div',
    { class: 'ending-stats' },
    ...[
      ['案件', String(total)],
      ['判对', String(right)],
      ['起诉', String(accused)],
      ['存疑', String(suspend)],
      ['压下', String(bury)],
    ].map(([k, val]) =>
      h('div', { class: 'stat' }, h('b', { text: val }), h('span', { text: k })),
    ),
  );

  const finaleBlock =
    o.finale === null
      ? h(
          'section',
          { class: 'finale' },
          h('h2', { class: 'finale-title', text: '最后一页' }),
          h('p', {
            class: 'finale-lede',
            text: '十二本卷宗。十二个名字。现在，你决定把这些纸交给谁。',
          }),
          h(
            'div',
            { class: 'finale-options' },
            ...FINALE_OPTIONS.map((opt) =>
              button(opt.label, {
                kind: opt.kind === 'burn' ? 'seal' : 'ink',
                size: 'lg',
                key: `finale-${opt.kind}`,
                title: opt.sub,
                on: () => o.actions.chooseFinale(opt.kind),
              }),
            ),
          ),
        )
      : h(
          'section',
          { class: 'finale finale-chosen' },
          h('h2', { class: 'finale-title', text: '最后一页' }),
          ...o.finaleLines.map((line) => h('p', { class: 'finale-line', text: line })),
        );

  const list = h('ol', { class: 'ending-list' });
  for (const e of o.archive) {
    const verdictText =
      e.verdict === 'accuse'
        ? `起诉${e.target !== null ? PEOPLE[e.target].name : ''}`
        : e.verdict === 'suspend'
          ? '存疑'
          : '压下';
    list.appendChild(
      h(
        'li',
        { class: e.right ? 'is-right' : 'is-wrong' },
        h('span', { class: 'ending-case', text: `第 ${pad2(e.index + 1)} 案` }),
        h('span', { class: 'ending-verdict', text: verdictText }),
        h('span', { class: 'ending-mark', text: e.right ? '对' : '错' }),
      ),
    );
  }

  return h(
    'section',
    { class: 'screen ending-screen' },
    h(
      'div',
      { class: 'paper ending-paper' },
      h('p', { class: 'eyebrow', text: '一九七六年的冬天过去了' }),
      h('h1', { class: 'ending-title', text: '卷宗合上' }),
      h('p', {
        class: 'ending-lede',
        text: '柜子第三层还有空位。你签过的每一个名字，都还留在那里。',
      }),
      stats,
      finaleBlock,
      h('h2', { class: 'ending-sub', text: '这一卷里的人和事' }),
      list,
      h('p', {
        class: 'ending-foot',
        text: right === total ? '你每一案都判对了。这并不总是好事。' : '有些名字，你写错了。卷宗不会告诉你他们后来怎样。',
      }),
      h(
        'div',
        { class: 'ending-actions' },
        o.finale === null
          ? button('先回封面', { kind: 'plain', size: 'lg', key: 'ending-title', on: () => o.actions.backToTitle() })
          : button('重新开始', { kind: 'seal', size: 'lg', key: 'restart', on: () => o.actions.restartFlow() }),
        o.finale === null
          ? null
          : button('回到封面', { kind: 'ghost', size: 'lg', key: 'ending-title', on: () => o.actions.backToTitle() }),
      ),
    ),
  );
}

/* ------------------------------------------------------------------ 判决选择按钮（弹窗用） */

export function verdictOptions(actions: UiActions): HTMLElement {
  const grid = h('div', { class: 'verdict-options' });
  for (const opt of VERDICT_OPTIONS) {
    grid.appendChild(
      h(
        'button',
        {
          class: `verdict-option kind-${opt.kind}`,
          type: 'button',
          dataset: { key: `verdict-${opt.kind}` },
          on: { click: () => actions.verdictChoose(opt.kind) },
        },
        h('span', { class: 'vo-label', text: opt.label }),
        h('span', { class: 'vo-sub', text: opt.sub }),
        h('span', { class: 'vo-detail', text: opt.detail }),
      ),
    );
  }
  return grid;
}

export function boardTable(rows: BoardRow[]): HTMLElement {
  const table = h('table', { class: 'board-table' });
  table.appendChild(
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { text: '人' }),
        h('th', { text: '他说他在哪' }),
        h('th', { text: '物证里的人' }),
        h('th', { text: '' }),
      ),
    ),
  );
  const tbody = h('tbody', {});
  for (const row of rows) {
    tbody.appendChild(
      h(
        'tr',
        { class: `${row.asked ? '' : 'is-unasked'}${row.refuted ? ' is-refuted' : ''}` },
        h('td', { class: 'board-name', text: row.name }),
        h('td', { text: row.claim }),
        h('td', { text: row.trace }),
        h(
          'td',
          { class: 'board-flag' },
          row.refuted
            ? h('span', {
                class: 'stamp-mini',
                text:
                  row.refutation?.kind === 'elsewhere'
                    ? `物证在${LOCS[row.refutation.loc]}`
                    : '名单里没有',
              })
            : h('span', { text: '' }),
        ),
      ),
    );
  }
  table.appendChild(tbody);
  return table;
}

export function archiveTable(entries: ArchiveEntry[]): HTMLElement {  if (entries.length === 0) {
    return h('p', { class: 'archive-empty', text: '柜子第三层还空着。' });
  }
  const table = h('table', { class: 'archive-table' });
  table.appendChild(
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { text: '案' }),
        h('th', { text: '形状' }),
        h('th', { text: '结论' }),
        h('th', { text: '判定' }),
      ),
    ),
  );
  const tbody = h('tbody', {});
  for (const e of entries) {
    const verdictText =
      e.verdict === 'accuse'
        ? `起诉${e.target !== null ? PEOPLE[e.target].name : ''}`
        : e.verdict === 'suspend'
          ? '存疑'
          : '压下';
    tbody.appendChild(
      h(
        'tr',
        { class: e.right ? 'is-right' : 'is-wrong' },
        h('td', { text: `第 ${pad2(e.index + 1)} 案` }),
        h('td', { class: 'arch-cell' }, h('span', { class: `arch arch-${e.arch}`, text: e.arch })),
        h('td', { text: verdictText }),
        h('td', { class: 'archive-mark', text: e.right ? '判对' : '判错' }),
      ),
    );
  }
  table.appendChild(tbody);
  return table;
}
