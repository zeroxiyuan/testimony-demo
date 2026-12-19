/**
 * M1 命令行版：立案 → 传唤 → 盘查 → 对质 → 定案 → 复盘。
 *
 * 运行（见 README）：
 *   node --experimental-strip-types src/cli/play.ts
 *   npx tsx src/cli/play.ts --seed 42
 *
 * 默认走 campaign（前五案是按形状挑过的，前四案是 A 型，第 5 案才是"无痕"）。
 * 这个文件只做三件事：读一行、翻译成 core 的动作、把返回的行印出来。
 * 任何规则判断都不许写在这里。
 */
import * as readline from 'node:readline/promises';
import { LOCS, NP, QUOTA } from '../core/constants.ts';
import { PEOPLE, sceneName, slotName } from '../core/text.ts';
import { generate } from '../core/generate.ts';
import { Session } from '../core/session.ts';
import { buildCampaign, caseLabel, quotaLine } from '../core/campaign.ts';
import { buildLeads } from '../core/leads.ts';
import { storyOpening } from '../core/story.ts';
import type { Case, Epilogue, Verdict } from '../core/types.ts';

const LINE = '─'.repeat(52);

function bar(text: string): void {
  console.log('');
  console.log(LINE);
  console.log(text);
  console.log(LINE);
}

function resolvePerson(tok: string): number {
  if (tok === '') return -1;
  if (/^[1-9]$/.test(tok)) { const n = Number(tok); return n <= NP ? n - 1 : -1; }
  for (let p = 0; p < NP; p++) {
    if (PEOPLE[p].name === tok) return p;
  }
  for (let p = 0; p < NP; p++) {
    if (PEOPLE[p].name.startsWith(tok) || PEOPLE[p].role.indexOf(tok) >= 0) return p;
  }
  return -1;
}

function resolveLoc(tok: string): number {
  if (tok === '') return -1;
  if (/^[1-9]$/.test(tok) && Number(tok) <= LOCS.length) return Number(tok) - 1;
  for (let L = 0; L < LOCS.length; L++) if (LOCS[L] === tok) return L;
  for (let L = 0; L < LOCS.length; L++) if (LOCS[L].startsWith(tok) || tok.startsWith(LOCS[L])) return L;
  return -1;
}

function help(): string[] {
  return [
    '　问 <人>　　　问他：死亡时刻你在哪。花 1 次',
    '　查 <地点>　　盘查那里的物证。花 1 次',
    '　对质 <人>　　只有物证已经推翻他时才成立。不花次数',
    '　板　　　　　我的推理板（人 / 声称 / 物证 对照表）',
    '　定案　　　　写判决书：起诉 / 存疑 / 压下。随时可用，不花次数',
    '　人 / 地　　　列出能问的人、能查的地点',
    '　线索　　　　重看开局的三条调查方向',
    '　退出',
  ];
}

function roster(): string[] {
  const out: string[] = ['　可以问的人：'];
  for (let p = 0; p < NP; p++) out.push(`　　${p + 1}. ${PEOPLE[p].name}　${PEOPLE[p].role}`);
  out.push('　可以查的地点：　' + LOCS.map((L, i) => `${i + 1}.${L}`).join('　'));
  return out;
}

async function verdictFlow(rl: readline.Interface): Promise<Verdict | null> {
  bar('写判决书');
  console.log('　1. 起诉某人');
  console.log('　2. 存疑，不予起诉');
  console.log('　3. 压下，改记意外');
  const a = (await rl.question('\n结论 > ')).trim();

  if (a === '2' || a === '存疑') return { kind: 'suspend' };
  if (a === '3' || a === '压下') return { kind: 'bury' };
  if (a !== '1' && a !== '起诉') {
    console.log('（没听懂。判决书还没写。）');
    return null;
  }

  console.log('起诉谁？');
  for (let p = 0; p < NP; p++) console.log(`　${p + 1}. ${PEOPLE[p].name}`);
  const b = (await rl.question('\n名字 > ')).trim();
  const p = resolvePerson(b);
  if (p < 0) {
    console.log('（没有这个人。判决书还没写。）');
    return null;
  }
  return { kind: 'accuse', target: p };
}

function printEpilogue(ep: Epilogue, s: Session): void {
  bar('判决书');
  for (const l of ep.ruling) console.log('　' + l);
  console.log('');
  for (const l of ep.aftermath) console.log(l);

  bar('结案之后，你才知道的事');
  for (const l of ep.truth) console.log(l);

  console.log('');
  const note = s.judgeNote();
  console.log(note ? '　' + note : '　（没有判决。）');
}

async function playOne(
  rl: readline.Interface,
  label: string,
  c: Case,
  quota = QUOTA,
  caseIndex = 1,
): Promise<void> {
  const s = new Session(c, quota);

  bar(`《证词》　${label}`);
  const story = storyOpening(caseIndex);
  console.log(`　${story.chapter.title}`);
  for (const line of story.lines) console.log(`　${line}`);
  console.log('');
  for (const l of s.docket()) console.log(l);
  console.log('');
  for (const l of roster()) console.log(l);
  console.log('');
  const leads = buildLeads(s.c, s.meta);
  console.log('　调查方向（不花次数）：');
  for (const lead of leads) console.log(`　　[${lead.source}] ${lead.text}`);
  console.log('');
  console.log(quotaLine(quota));
  console.log('判决书随时可以写，不花次数。输入 ? 看指令。');

  while (!s.over) {
    const raw = (await rl.question(`\n[配额 ${s.quota}] > `)).trim();
    if (raw === '') continue;
    const parts = raw.split(/\s+/);
    const cmd = parts[0];
    const arg = parts.slice(1).join(' ');

    if (cmd === '退出' || cmd === 'q' || cmd === 'exit') {
      console.log('你把卷宗合上了。');
      process.exit(0);
    }

    if (cmd === '?' || cmd === '帮助' || cmd === 'help') {
      for (const l of help()) console.log(l);
      continue;
    }

    if (cmd === '板' || cmd === 'b') {
      bar('我的推理板');
      for (const l of s.board()) console.log(l);
      continue;
    }

    if (cmd === '人' || cmd === '地' || cmd === '谁') {
      for (const l of roster()) console.log(l);
      continue;
    }

    if (cmd === '线索') {
      for (const lead of buildLeads(s.c, s.meta)) {
        console.log(`　[${lead.source}] ${lead.text}`);
      }
      continue;
    }

    if (cmd === '问' || cmd === 'ask') {
      const p = resolvePerson(arg);
      if (p < 0) {
        console.log('问谁？用名字，或 1-5。');
        continue;
      }
      for (const l of s.askPerson(p).lines) console.log(l);
      continue;
    }

    if (cmd === '查' || cmd === '盘查' || cmd === 'survey') {
      const L = resolveLoc(arg);
      if (L < 0) {
        console.log('查哪儿？用地点名，或 1-5。');
        continue;
      }
      for (const l of s.surveyLoc(L).lines) console.log(l);
      continue;
    }

    if (cmd === '对质' || cmd === 'confront') {
      const p = resolvePerson(arg);
      if (p < 0) {
        console.log('对质谁？用名字，或 1-5。');
        continue;
      }
      for (const l of s.confrontPerson(p).lines) console.log(l);
      continue;
    }

    if (cmd === '定案' || cmd === '判' || cmd === 'verdict') {
      const v = await verdictFlow(rl);
      if (!v) continue;
      const ep = s.judge(v);
      if (!ep) continue;
      printEpilogue(ep, s);
      continue;
    }

    console.log('没听懂。输入 ? 看指令。');
  }

  console.log('');
  console.log(`（死亡时刻 ${slotName(c.t)}，尸体在 ${sceneName(c)}。这一案的正解写在上面。）`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--seed');
  const seedArg = i >= 0 ? Number(argv[i + 1]) : null;
  const fixed = seedArg !== null && Number.isInteger(seedArg) && seedArg >= 0;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    let cur = fixed ? (seedArg as number) : 0;
    const campaign = fixed ? [] : buildCampaign(12);

    for (let n = 0; ; n++) {
      if (fixed) {
        const c = generate(cur);
        if (!c) {
          console.log(`种子 ${cur} 生成失败。`);
          return;
        }
        await playOne(rl, `种子 ${cur}`, c);
        cur += 1;
      } else {
        if (n >= campaign.length) break;
        const picked = campaign[n];
        await playOne(rl, caseLabel(picked), picked.c, picked.quota, picked.index);
      }

      const again = (await rl.question('\n再来一案？(y/n) > ')).trim().toLowerCase();
      if (again !== 'y' && again !== '是') break;
    }
  } finally {
    rl.close();
  }
}

main().catch((e) => {
  console.error('出错了：', e);
  process.exit(1);
});
