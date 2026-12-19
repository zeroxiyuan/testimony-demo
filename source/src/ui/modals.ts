/** 弹窗：推理板、规则、判决书、案卷档案、重开确认。 */
import { PEOPLE } from '../core/text.ts';
import type { Session } from '../core/session.ts';
import type { Verdict } from '../core/types.ts';
import { archiveStats } from './storage.ts';
import type { ArchiveEntry } from './storage.ts';
import type { PersonView } from './model.ts';
import type { Lead } from '../core/leads.ts';
import { boardRows, quotaUsed } from './model.ts';
import { button, h } from './dom.ts';
import { archiveTable, boardTable, renderLeads, verdictOptions } from './views.ts';
import type { UiActions } from './types.ts';

export type ModalKind = 'board' | 'rules' | 'verdict' | 'archive' | 'restart' | 'leads';

export interface VerdictUiState {
  step: 'choose' | 'accuse' | 'confirm';
  draft: Verdict | null;
}

export interface ModalBaseOpts {
  actions: UiActions;
}

function modalFrame(
  title: string,
  subtitle: string | null,
  body: HTMLElement,
  actions: UiActions,
  opts: { wide?: boolean; foot?: HTMLElement | null } = {},
): HTMLElement {
  const sheet = h('div', { class: `modal paper${opts.wide ? ' modal-wide' : ''}` });
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', title);
  sheet.setAttribute('tabindex', '-1');
  sheet.dataset.key = 'modal-sheet';

  sheet.appendChild(
    h(
      'header',
      { class: 'modal-head' },
      h('div', {}, h('h2', { text: title }), subtitle ? h('p', { text: subtitle }) : null),
      button('关闭', {
        kind: 'plain',
        size: 'sm',
        key: 'modal-close',
        title: '关闭（Esc）',
        on: () => actions.closeModal(),
      }),
    ),
  );
  sheet.appendChild(h('div', { class: 'modal-body' }, body));
  if (opts.foot) sheet.appendChild(h('footer', { class: 'modal-foot' }, opts.foot));

  const backdrop = h(
    'div',
    {
      class: 'modal-backdrop',
      on: {
        click: (ev) => {
          if (ev.target === backdrop) actions.closeModal();
        },
      },
    },
    sheet,
  );
  return backdrop;
}

/* ------------------------------------------------------------------ 推理板 */

export function boardModal(s: Session, actions: UiActions): HTMLElement {
  const rows = boardRows(s);
  const body = h(
    'div',
    { class: 'board-body' },
    h('p', {
      class: 'board-lede',
      text: '这张表只写你亲手问过、亲手查过的东西。空白不是没有 —— 是还没问。',
    }),
    boardTable(rows),
    h(
      'ul',
      { class: 'board-notes' },
      h('li', { text: '「取不到样本」= 查不出东西，不代表当时没人。' }),
      h('li', { text: '「名单里没有」= 他说的那个地方没有他。' }),
      h('li', { text: '「物证在别处」= 另一个地方找到了他，和他的说法对不上。' }),
      h('li', { text: '对质不花配额。它只是把已经付过钱的收据摊开。' }),
    ),
    h('p', { class: 'board-quota', text: `已经用了 ${quotaUsed(s)} 次，还剩 ${s.quota} / ${s.quotaMax} 次。` }),
  );
  return modalFrame('我的推理板', '人 / 声称 / 物证', body, actions, { wide: true });
}

/* ------------------------------------------------------------------ 线索 */

export function leadsModal(s: Session, leads: Lead[], actions: UiActions): HTMLElement {
  const box = h('div', { class: 'leads-modal' });
  renderLeads(box, leads, s, actions);
  const body = h(
    'div',
    { class: 'leads-body' },
    h('p', {
      class: 'board-lede',
      text: '线索里有真有假。现场勘查最硬；匿名信和传闻都可以骗人。旧案那条只说明过去，不是证据。',
    }),
    box,
  );
  return modalFrame('调查方向', '先看哪里，不是先抓谁', body, actions, { wide: true });
}

/* ------------------------------------------------------------------ 规则 */

export function rulesModal(actions: UiActions): HTMLElement {
  const section = (title: string, ...lines: string[]): HTMLElement =>
    h(
      'section',
      { class: 'rules-section' },
      h('h3', { text: title }),
      ...lines.map((line) => h('p', { text: line })),
    );

  const body = h(
    'div',
    { class: 'rules-body' },
    section(
      '一局在做什么',
      '你是一名调查法官。有人死了，死亡时刻是确定的，尸体发现地是确定的。你要在配额花完之前决定：把谁的名字写进判决书。',
      '文字不会替你做判断。界面只显示你问出来的东西；卷宗里那些秘密，也一件都不参与判定。',
    ),
    section(
      '动作',
      `「传唤」问一个人：死亡时刻，你在哪。花 1 次。重复问同一个人不花次数（说法不会变）。`,
      `「盘查」查一个地点的物证：鞋印、烟灰、谁在场。花 1 次。可能什么都查不到。`,
      `「追问」问他说完没说过的：那晚还看见谁。不花次数，每人一次；「核对自首」也不花次数。`,
      `配额每案 6/7/8 次；前四案 6 次，最后一案 8 次。判决书随时能写，不花次数 —— 配额花完也必须有结局。`,
    ),
    section(
      '先看线索',
      '每案开局，卷宗里有五条「调查方向」：现场勘查、物证、证词、邻居、匿名信；有旧案时多一条「旧案」。点「定位」会把卡片找出来。',
      '现场勘查和物证最硬；匿名信和邻居传闻可能是假的 —— 查了会落空。线索只告诉你先看哪里，不告诉你谁有罪。',
    ),
    section(
      '只有物证能拆穿证词',
      '证词是可以撒谎的。追问后两个人的说法对不上，也只是提示，不是证据 —— 嘴上说的不算数，仍然要去查物证。',
      '证伪有两条路：你声称的地方有物证，名单里没有你；或者另一处的物证里有你，你却说自己不在那儿。',
      '这时「对质」才成立，而且不花次数。注意：尸体发现地被收拾过，永远查不出东西 —— 所以"我就在那儿"的人无法自证。',
      '有些案子里，尸体被移动过。发现地不是第一现场，跟着拖痕去找真正死过人的地方。',
    ),
    section(
      '有人自首',
      '有时开篇就有人自首。先别急着结案：点「核对自首」，把他的话和验尸报告对一遍。',
      '他说的方法和死因对不上，他就不是凶手。他可能是在替人扛。',
      'C 顶罪型里，凶手和自首的人都说自己在同一个地方，物证名单却是空的；两个人都被钉住，核对自首才能排除替人扛的那个。',
    ),
    section(
      '上一案会留下人',
      '如果上一案你错告了谁，而那个人不是本案凶手，这一案他的位置会空着 ——「缺席」的人不能传唤。',
      '这是故事第一次真的改了下一次调查；但它还不改案件本身的凶手和物证。',
    ),
    section(
      '死亡时刻可能是假的',
      '有些卷宗上的时刻和尸检对不上。先点「复检尸体」（花 1 次），把调查拨到真实时刻；之前的问话全部作废。',
      '真实时刻问出来的东西才作数。卷宗上的假时刻也可以问——但那些回答对得上，什么也证明不了。',
    ),
    section(
      '有时候抓不到人',
      '有些案子里，所有人的说法都和物证对得上。不是你没查够 —— 是这一案没有能被正面证伪的人。',
      '这时候，「存疑，不予起诉」就是正解。抓人不是勇敢，是没有别的办法时才做的事。',
    ),
    section(
      '代价',
      '每一案都有一个人：你说出真相，他就会失去什么。他通常不是凶手。',
      '判错不扣分、不重来。只是有人的人生已经变了。',
    ),
    section(
      '操作',
      '鼠标点卡片上的按钮。快捷键：B 推理板 · L 线索 · V 写判决书 · A 案卷档案 · ? 本页 · M 音效 · Esc 关闭。',
    ),
    h('p', { class: 'rules-foot', text: '规则 v1.7 · 五个人 · 四个时刻 · 伪造时刻 · 配额 6/7/8' }),
  );
  return modalFrame('怎么玩', '三分钟读完，然后忘掉它', body, actions, { wide: true });
}

/* ------------------------------------------------------------------ 判决 */

export function verdictModal(
  state: VerdictUiState,
  s: Session,
  people: PersonView[],
  actions: UiActions,
): HTMLElement {
  if (state.step === 'choose') {
    const body = h(
      'div',
      { class: 'verdict-body' },
      h('p', {
        class: 'verdict-lede',
        text: '判决书不要求你附上证据。它只要求你签名 —— 而签名之后，有些人的一生就换了一个方向。',
      }),
      verdictOptions(actions),
      h(
        'p',
        { class: 'verdict-foot-note' },
        `已经用了 ${quotaUsed(s)} 次调查。判决书本身不花次数。`,
      ),
    );
    return modalFrame('写判决书', '起诉 / 存疑 / 压下', body, actions, { wide: true });
  }

  if (state.step === 'accuse') {
    const list = h('div', { class: 'accuse-list' });
    people.forEach((p) => {
      list.appendChild(
        h(
          'button',
          {
            class: 'accuse-row',
            type: 'button',
            dataset: { key: `accuse-${p.index}` },
            on: { click: () => actions.verdictTarget(p.index) },
          },
          h('span', { class: 'accuse-name', text: p.name }),
          h('span', { class: 'accuse-role', text: p.role }),
          h(
            'span',
            { class: 'accuse-state' },
            p.confronted
              ? h('span', { class: 'stamp-mini', text: '已对质' })
              : p.refuted
                ? h('span', { class: 'stamp-mini', text: '证词被推翻' })
                : h('span', { class: 'accuse-weak', text: p.asked ? '没有物证指向他' : '还没问过他' }),
          ),
        ),
      );
    });
    const body = h(
      'div',
      { class: 'verdict-body' },
      h('p', { class: 'verdict-lede', text: '起诉谁？名字会写在判决书的第一行。' }),
      list,
      h('p', {
        class: 'verdict-foot-note',
        text: '没有证据也可以起诉。纸面上说得通，不代表做得对。',
      }),
      h(
        'div',
        { class: 'verdict-actions' },
        button('再想想', { kind: 'ghost', key: 'verdict-back', on: () => actions.verdictBack() }),
      ),
    );
    return modalFrame('起诉', '把名字写进判决书', body, actions, { wide: true });
  }

  const draft = state.draft;
  let title = '确认';
  let label = '';
  let detail = '';
  let extra = '';
  if (draft?.kind === 'accuse') {
    const p = people[draft.target];
    title = '签下这一判';
    label = `起诉　${p?.name ?? ''}`;
    detail = p?.refuted
      ? `${p.name}的证词已经被物证推翻。这是纸面上最稳的一判。`
      : `案卷里没有任何一行字指向${p?.name ?? '他'}。你自己知道你为什么写这个字。`;
    extra = p?.confronted ? `对质时，${p.name}只说了一句话：“${p.confrontation}”` : '';
  } else if (draft?.kind === 'suspend') {
    title = '签下这一判';
    label = '存疑　不予起诉';
    detail = '案卷归入柜子第三层。你放走了一个人 —— 也许本来就没有能抓住的人。';
    extra = '死者的家里人每个月会来问一次。';
  } else {
    title = '签下这一判';
    label = '压下　改记为夜里失足';
    detail = '不写凶手，不写疑问。你签的字很稳。';
    extra = '那年冬天，有人会送来一袋白面。';
  }

  const body = h(
    'div',
    { class: 'verdict-body confirm-body' },
    h('p', { class: 'confirm-label', text: label }),
    h('p', { class: 'confirm-detail', text: detail }),
    extra ? h('p', { class: 'confirm-extra', text: extra }) : null,
    h(
      'div',
      { class: 'verdict-actions' },
      button('再想想', { kind: 'ghost', key: 'verdict-back', on: () => actions.verdictBack() }),
      button('签字', {
        kind: 'seal',
        size: 'lg',
        icon: 'quill',
        key: 'verdict-confirm',
        on: () => {
          if (draft) actions.judge(draft);
        },
      }),
    ),
  );
  return modalFrame(title, '签字后不能撤回', body, actions);
}

/* ------------------------------------------------------------------ 档案 */

export function archiveModal(
  entries: ArchiveEntry[],
  actions: UiActions,
  currentLabel: string | null,
): HTMLElement {
  const stats = archiveStats(entries);
  const body = h(
    'div',
    { class: 'archive-body' },
    h(
      'div',
      { class: 'archive-stats' },
      h('div', { class: 'stat' }, h('b', { text: String(stats.total) }), h('span', { text: '已结' })),
      h('div', { class: 'stat' }, h('b', { text: String(stats.right) }), h('span', { text: '判对' })),
      h('div', { class: 'stat' }, h('b', { text: String(stats.accused) }), h('span', { text: '起诉' })),
      h('div', { class: 'stat' }, h('b', { text: String(stats.suspended) }), h('span', { text: '存疑' })),
      h('div', { class: 'stat' }, h('b', { text: String(stats.buried) }), h('span', { text: '压下' })),
    ),
    archiveTable(entries),
    h('p', {
      class: 'archive-note',
      text: '「判对」只代表这一判符合本案的原型。它不代表你做得对 —— 那件事没有地方可查。',
    }),
    currentLabel ? h('p', { class: 'archive-current', text: `当前：${currentLabel}` }) : null,
  );
  return modalFrame('卷宗档案', '柜子第三层', body, actions, { wide: true });
}

/* ------------------------------------------------------------------ 重开 */

export function restartModal(actions: UiActions): HTMLElement {
  const body = h(
    'div',
    { class: 'restart-body' },
    h('p', {
      text: '这会清空整卷档案，从第一案重新开始。你已经写下的结论不会留下。',
    }),
    h('p', { class: 'restart-quiet', text: '那些人不会记得你。' }),
    h(
      'div',
      { class: 'verdict-actions' },
      button('算了', { kind: 'ghost', key: 'restart-cancel', on: () => actions.closeModal() }),
      button('重开', {
        kind: 'seal',
        size: 'lg',
        key: 'restart-confirm',
        on: () => actions.confirmRestart(),
      }),
    ),
  );
  return modalFrame('重开卷宗', '不可撤回', body, actions);
}
