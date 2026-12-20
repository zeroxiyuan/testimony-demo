/**
 * 调查方向（线索）：每案五条，真假混着放。
 *
 * 纪律：线索只改变"先看哪里"，不改变真相。最终判定仍然只由物证和证词完成。
 *
 * 五种线索：
 *  - physical  现场勘查：真正的关键地点（A 的 F / S 的 M / B 的发现地）
 *  - forensic  物证：另一个确实有物证的地点（可能是无辜者的房间，也可能是 M/F）
 *  - testimony 证词：一个真见过某人的证人（事实为真，但不证明有罪）
 *  - rumor     邻居传闻：一个无关地点（假的）
 *  - staged    匿名现场记录：一个"看起来有痕迹"的地点（现场其实没有物证）
 *
 * 五条里至少两条真、两条假。玩家有一条可靠的现场线索，但没有一条线索直接给出凶手。
 * 所有线索由独立随机流生成：改线索不会扰动案情。
 */
import { LEAD_STREAM, LOCS, NP, SLOTS } from './constants.ts';
import { Rng } from './rng.ts';
import { PEOPLE, pronoun, sceneName } from './text.ts';
import type { Meta } from './text.ts';
import type { Case } from './types.ts';
import type { StoryRecord } from './story.ts';

export type LeadKind = 'physical' | 'forensic' | 'testimony' | 'rumor' | 'staged' | 'memory';

/** 给测试/复盘用；界面不显示。 */
export type LeadTruth = 'true' | 'false' | 'staged';

export interface LeadTarget {
  kind: 'loc' | 'person';
  index: number;
}

export interface Lead {
  id: string;
  kind: LeadKind;
  /** 线索来源：现场勘查 / 物证 / 证词 / 邻居 / 匿名信。 */
  source: string;
  text: string;
  target: LeadTarget;
  reliability: 'solid' | 'unverified';
  truth: LeadTruth;
}

const FORENSIC_LINES = [
  (loc: string) => `${loc}的门框上有新鲜的擦痕，像是有人扶着墙走过。`,
  (loc: string) => `${loc}的地上有一枚不完整的鞋印，尺码和死者的不一样。`,
  (loc: string) => `物证员在${loc}找到一根头发，不是死者的。`,
];

const RUMOR_LINES = [
  (loc: string, slot: string) => `邻居说，${slot}前后，看见有人从${loc}出来。`,
  (loc: string) => `街口卖豆腐的说，那天晚上${loc}的灯亮着。`,
  (loc: string) => `有人提起，${loc}的门那晚没有关严。`,
];

const STAGED_LINES = [
  (loc: string) => `匿名现场记录：${loc}门口有一串湿脚印。`,
  (loc: string) => `有人往你门缝里塞了张纸条：去查${loc}的地板。`,
  (loc: string) => `一份没有署名的勘查单写着：${loc}有拖动过的痕迹。`,
];

export function buildLeads(c: Case, _meta: Meta, history: StoryRecord[] = []): Lead[] {
  const r = new Rng((LEAD_STREAM ^ Math.imul(c.seed, 0x9e3779b1)) >>> 0);
  const scene = sceneName(c);
  const t = c.t;

  // 1. 现场线索：A/S 指向真的能查出东西的地方；B 型指向被收拾过的发现地。
  let physicalText: string;
  let physicalTarget: LeadTarget;
  if (c.arch === 'A') {
    physicalText = `泥脚印从${scene}出来，最后停在${LOCS[c.F]}门口。`;
    physicalTarget = { kind: 'loc', index: c.F };
  } else if (c.arch === 'S') {
    physicalText = `地板上的拖痕从${scene}一直延伸到${LOCS[c.M]}。尸体被搬过。`;
    physicalTarget = { kind: 'loc', index: c.M };
  } else if (c.arch === 'C') {
    physicalText = `${LOCS[c.F]}的盘查名单是空的。可凶手和自首的人都说自己在${LOCS[c.F]}。`;
    physicalTarget = { kind: 'loc', index: c.F };
  } else {
    physicalText = `${scene}被收拾过。除了死者自己的东西，地上什么都没有。`;
    physicalTarget = { kind: 'loc', index: c.scene };
  }

  // 2. 物证：另一个确实有痕迹的地方。它是真的，但不一定和凶手有关。
  const traced: number[] = [];
  for (let L = 0; L < LOCS.length; L++) {
    if (L === c.scene) continue;
    if (c.traces[t][L]) traced.push(L);
  }
  const forensicCandidates = traced.filter(
    (L) => !(physicalTarget.kind === 'loc' && L === physicalTarget.index),
  );
  const noTrace = traced.length === 0;
  const forensicLoc = noTrace
    ? c.scene
    : forensicCandidates.length > 0
      ? r.pick(forensicCandidates)
      : r.pick(traced);
  const forensicText = noTrace
    ? `物证员说，${scene}被收拾过，连一枚完整的鞋印都没留下。`
    : FORENSIC_LINES[r.int(FORENSIC_LINES.length)](LOCS[forensicLoc]);

  // 3. 证词：一个真实见过某人的证人。事实为真，但不证明有罪。
  const innocents: number[] = [];
  for (let p = 0; p < NP; p++) if (p !== c.culprit) innocents.push(p);
  const witness = r.pick(innocents);
  const seenPool = innocents.filter((p) => p !== witness);
  const seen = r.pick(seenPool);
  const seenLoc = c.paths[seen][t];
  const testimonyText = `${PEOPLE[witness].name}说，${SLOTS[t]}看见${PEOPLE[seen].name}在${LOCS[seenLoc]}。`;

  // 4. 传闻：一个和现场线索无关的地点。
  const decoys: number[] = [];
  for (let L = 0; L < LOCS.length; L++) {
    if (L === c.scene || L === forensicLoc) continue;
    if (physicalTarget.kind === 'loc' && L === physicalTarget.index) continue;
    if (L === seenLoc) continue;
    decoys.push(L);
  }
  const rumorLoc = decoys.length > 0 ? r.pick(decoys) : c.scene;
  const rumorText = RUMOR_LINES[r.int(RUMOR_LINES.length)](LOCS[rumorLoc], SLOTS[t]);

  // 5. 假现场：一个取不到物证的地方（但线索说那里有痕迹）。
  const clean: number[] = [];
  for (let L = 0; L < LOCS.length; L++) {
    if (L === c.scene || L === forensicLoc || L === rumorLoc) continue;
    if (c.traces[t][L]) continue;
    clean.push(L);
  }
  const stagedLoc = clean.length > 0 ? r.pick(clean) : c.scene;
  const stagedText = STAGED_LINES[r.int(STAGED_LINES.length)](LOCS[stagedLoc]);

  const memory: Lead[] = [];
  const last = history[history.length - 1];
  const memoryWho = last ? (last.target ?? last.costWho) : null;
  if (last && memoryWho != null) {
    const name = PEOPLE[memoryWho].name;
    const text =
      last.verdict === 'accuse'
        ? last.right
          ? `上一案你起诉了${name}。这一案的卷宗里，又出现了${name}的名字。`
          : `上一案你写错了${name}。这一案，${name}的座位空着，可有人说${pronoun(memoryWho)}回来过。`
        : `上一案你放了${name}。这一案，${name}又出现在名单上。`;
    memory.push({
      id: 'memory',
      kind: 'memory',
      source: '旧案',
      text,
      target: { kind: 'person', index: memoryWho },
      reliability: 'unverified',
      truth: 'true',
    });
  }

  return [
    {
      id: 'physical',
      kind: 'physical',
      source: '现场勘查',
      text: physicalText,
      target: physicalTarget,
      reliability: 'solid',
      truth: 'true',
    },
    {
      id: 'staged',
      kind: 'staged',
      source: '匿名信',
      text: stagedText,
      target: { kind: 'loc', index: stagedLoc },
      reliability: 'unverified',
      truth: 'staged',
    },
    {
      id: 'rumor',
      kind: 'rumor',
      source: '邻居',
      text: rumorText,
      target: { kind: 'loc', index: rumorLoc },
      reliability: 'unverified',
      truth: 'false',
    },
    {
      id: 'forensic',
      kind: 'forensic',
      source: '物证',
      text: forensicText,
      target: { kind: 'loc', index: forensicLoc },
      reliability: 'solid',
      truth: 'true',
    },
    {
      id: 'testimony',
      kind: 'testimony',
      source: '证词',
      text: testimonyText,
      target: { kind: 'person', index: seen },
      reliability: 'unverified',
      truth: 'true',
    },
    ...memory,
  ];
}
