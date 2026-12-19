/** 纯数据类型。core 不依赖 DOM、不依赖 Node，可被 vitest 直接引用。 */

/**
 * 原型 = 证据的形状（不是难度旋钮）。
 *  A 伪证型：凶手谎称的地点有物证 → 他会被正面证伪 → 正解 起诉
 *  B 无痕型：凶手谎称的地点取不到物证 → 全案无人被证伪 → 正解 存疑
 *  S 移尸型：尸体被移动过，第一现场 M 的物证里有凶手，他却声称在 F → 正解 起诉
 */
export type Arch = 'A' | 'B' | 'S' | 'C';

/** 一桩案子的事实层。字段名与 m1/gen.py 的 dict 一一对应。 */
export interface Case {
  seed: number;
  attempt: number;
  arch: Arch;
  /** paths[person][slot] -> 地点下标。事实网，玩家永远看不到全貌。 */
  paths: number[][];
  /** traces[slot][loc] -> 该地点该时段有没有可取的物理痕迹。 */
  traces: boolean[][];
  scene: number;
  t: number;
  culprit: number;
  /** 凶手谎称自己所在的地点：A/B 型共犯 acc 当时真的在那里。 */
  /** C 型的自首者：不是凶手，却谎称自己在 F。A/B/S 为 -1。 */
  confessor: number;
  /** T 变体：卷宗上的死亡时刻是假的；A 型的一部分。 */
  timeFaked: boolean;
  /** T 变体：卷宗上写的时刻；其他为 -1。 */
  reportedT: number;
  F: number;
  /** S 型的第一现场（尸体被移动过）；A/B 型为 -1。 */
  M: number;
  /** A/B 型的共犯；S 型为 -1。 */
  acc: number;
  /** 替罪羊：非凶手，案发时刻确实在现场，无法自证。没有就是 -1（不再强制）。 */
  z: number;
  /** F 的档次：1 = 天然只有 acc 一人，0 = 本来是空的、把 acc 搬了过去。 */
  tier: number;
  forcedAcc: boolean;
}

/** 判定结果。生成期校验与测试共用，不允许各写一套。 */
export interface Evaluation {
  falsified: number[];
  nFalsified: number;
  /** 有人能被正面证伪且必为凶手（A/S 型的合格条件） */
  provable: boolean;
  traceAtF: boolean;
  /** S 型的第一现场有没有物证。 */
  traceAtM: boolean;
  atScene: number[];
  nAtScene: number;
  /** 符合本原型的合格条件：A/S 必须可证伪，B 必须无人可证伪 */
  sound: boolean;
}

export type Verdict =
  | { kind: 'accuse'; target: number }
  | { kind: 'suspend' }
  | { kind: 'bury' };

export interface Epilogue {
  /** 判决书正文 */
  ruling: string[];
  /** 后果（含"被这件事毁掉的那个人"） */
  aftermath: string[];
  /** 真相复盘 + 这一案的正解 */
  truth: string[];
}
