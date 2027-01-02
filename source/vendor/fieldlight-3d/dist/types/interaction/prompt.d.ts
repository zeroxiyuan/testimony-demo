import type { EntryStatus, InteractionDefinition, InteractionKind } from '../types.js';
/** 看/查 + 已读状态 → 动作词：看 / 再看 / 查 / 再查。 */
export declare function interactionVerb(kind: InteractionKind, seen: boolean): string;
/** 交互提示文案：桌面是“F · 看 · 窗边”，触屏是“点 · 查 · 档案柜”。 */
export declare function buildPromptText(def: InteractionDefinition, seen: boolean, coarse: boolean): string;
export declare function statusFromSeen(kind: InteractionKind, seen: boolean): EntryStatus;
