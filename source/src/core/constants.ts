/** 全局常量。改动任何一个都要重跑 m1/make_fixture.py，否则 parity 测试会红。 */

export const LOCS = ['客厅', '书房', '厨房', '花园', '车库'] as const;
export const SLOTS = ['傍晚七点', '夜里十一点', '凌晨三点', '清晨六点'] as const;

export const NP = 5; //     人数
export const NSLOT = 4; //  时段数
export const NLOC = 5; //   地点数
export const QUOTA = 8; //  调查配额（问 1 次 / 查 1 次各花 1）

export const STICK = 0.55; // 随机游走"留在原地"的概率
export const P_TRACE = 0.55; // 每个（地点,时段）有物证的概率
export const P_B = 0.20; //   B 型（无痕）占比
export const P_S = 0.20;
export const P_C = 0.12; //   S 型（移尸）占比
export const MAX_TRIES = 64;

/** 原型与叙事各用一条独立随机流：改文案不会动案情，改案情不会动文案。 */
export const ARCH_STREAM = 0x51ed270b;
export const NARRATIVE_STREAM = 9001;
export const LEAD_STREAM = 0x7a3f21d9;
