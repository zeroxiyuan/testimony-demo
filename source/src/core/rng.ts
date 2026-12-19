/**
 * mulberry32 —— 与 m1/oracle.py 的 Rng 逐位一致。
 *
 * 这是整个 TS 移植的可验证性基础：同一个 seed，Python oracle 与 TS
 * 必须产出完全相同的案情。tests/parity.test.ts 用金标 fixture 卡死它。
 *
 * 移植要点（改这里之前先读 oracle.py）：
 *  - Python 侧每次乘法后 & 0xFFFFFFFF，等价于 Math.imul 取低 32 位；
 *  - Python 的 >> 在这里必须是 >>>（t 恒为正，但别用 >> 自找麻烦）；
 *  - int(n) 必须是 floor，且 Python 侧有 % n。
 */
export class Rng {
  s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(n: number): number {
    return Math.floor(this.next() * n) % n;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
}

export function makeRng(seed: number, attempt: number): Rng {
  const mixed = (((seed + 1) * 1000003) ^ (attempt * 0x9e3779b9) ^ 0x5bf03635) >>> 0;
  return new Rng(mixed);
}
