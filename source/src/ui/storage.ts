/**
 * 存档的"外壳"：卷宗进度、结案档案、当前这一局。
 *
 * localStorage 只是存储，不参与逻辑。读写全部包在 try/catch 里：
 * 隐私模式、file:// 或用户手改坏了存档，都不该让游戏打不开。
 */
import type { Arch } from '../core/types.ts';
import type { Session } from '../core/session.ts';
import { SNAPSHOT_VERSION, restoreSession, snapshotSession } from './save.ts';
import type { SessionSnapshot } from './save.ts';

export const SAVE_KEY = 'testimony.save.v1';
export const SAVE_VERSION = 1;
export const CAMPAIGN_LENGTH = 12;

export type VerdictKind = 'accuse' | 'suspend' | 'bury';
export interface ArchiveEntry {
  /** 0 起的案件序号。 */
  index: number;
  seed: number;
  arch: Arch;
  lesson: string | null;
  verdict: VerdictKind;
  target: number | null;
  right: boolean;
  spent: number;
  /** 这一案被卷进判决书/代价里的人（用于后面的故事线）。 */
  costWho?: number | null;
  costKind?: 'person' | 'family';
  confessionWho?: number | null;
}

export interface CurrentCase {
  index: number;
  lesson: string | null;
  snap: SessionSnapshot;
}

export interface SaveState {
  v: number;
  campaignSeed: number;
  /** 下一局要发的案子的下标（0 起）；等于 CAMPAIGN_LENGTH 表示卷宗已合上。 */
  nextIndex: number;
  archive: ArchiveEntry[];
  current: CurrentCase | null;
  audio: boolean;
}

export function freshSave(campaignSeed = 0): SaveState {
  return {
    v: SAVE_VERSION,
    campaignSeed,
    nextIndex: 0,
    archive: [],
    current: null,
    audio: true,
  };
}

export function currentSnapshot(s: Session, index: number, lesson: string | null): CurrentCase {
  return { index, lesson, snap: snapshotSession(s) };
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function isArchiveEntry(v: unknown): v is ArchiveEntry {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    isInt(o.index, 0, CAMPAIGN_LENGTH - 1) &&
    isInt(o.seed, 0, 0xffffffff) &&
    (o.arch === 'A' || o.arch === 'B' || o.arch === 'S' || o.arch === 'C') &&
    (o.lesson === null || typeof o.lesson === 'string') &&
    (o.verdict === 'accuse' || o.verdict === 'suspend' || o.verdict === 'bury') &&
    (o.target === null || isInt(o.target, 0, 4)) &&
    typeof o.right === 'boolean' &&
    isInt(o.spent, 0, 8) &&
    (o.costWho === undefined || o.costWho === null || isInt(o.costWho, 0, 4)) &&
    (o.costKind === undefined || o.costKind === 'person' || o.costKind === 'family') &&
    (o.confessionWho === undefined || o.confessionWho === null || isInt(o.confessionWho, 0, 4))
  );
}

function isCurrentCase(v: unknown): v is CurrentCase {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (!isInt(o.index, 0, CAMPAIGN_LENGTH - 1)) return false;
  if (o.lesson !== null && typeof o.lesson !== 'string') return false;
  if (typeof o.snap !== 'object' || o.snap === null) return false;
  const snap = o.snap as Record<string, unknown>;
  if (snap.v !== SNAPSHOT_VERSION) return false;
  return restoreSession(snap) !== null;
}

export function parseSave(raw: string | null): SaveState | null {
  if (!raw) return null;
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof doc !== 'object' || doc === null) return null;
  const o = doc as Record<string, unknown>;
  if (o.v !== SAVE_VERSION) return null;
  if (!isInt(o.campaignSeed, 0, 0xffffffff)) return null;
  if (!isInt(o.nextIndex, 0, CAMPAIGN_LENGTH)) return null;
  if (typeof o.audio !== 'boolean') return null;
  if (!Array.isArray(o.archive) || !o.archive.every(isArchiveEntry)) return null;

  const archive = (o.archive as ArchiveEntry[]).map((e) => ({ ...e }));
  let current: CurrentCase | null = null;
  if (o.current) {
    if (isCurrentCase(o.current)) {
      const c = o.current;
      current = { index: c.index, lesson: c.lesson, snap: c.snap };
    }
    // 当前这一局坏了就丢掉它，但不要把整卷档案一起判死。
  }
  return {
    v: SAVE_VERSION,
    campaignSeed: o.campaignSeed,
    nextIndex: o.nextIndex,
    archive,
    current,
    audio: o.audio,
  };
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSave(): SaveState | null {
  const store = storage();
  if (!store) return null;
  try {
    return parseSave(store.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

export function writeSave(state: SaveState): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // 存不下就算了：不能因为存档失败把这一局弄丢。
  }
}

export function clearSave(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(SAVE_KEY);
  } catch {
    /* 同上 */
  }
}

export interface ArchiveStats {
  total: number;
  right: number;
  accused: number;
  suspended: number;
  buried: number;
}

export function archiveStats(entries: ArchiveEntry[]): ArchiveStats {
  const stats: ArchiveStats = {
    total: entries.length,
    right: 0,
    accused: 0,
    suspended: 0,
    buried: 0,
  };
  for (const e of entries) {
    if (e.right) stats.right += 1;
    if (e.verdict === 'accuse') stats.accused += 1;
    else if (e.verdict === 'suspend') stats.suspended += 1;
    else stats.buried += 1;
  }
  return stats;
}
