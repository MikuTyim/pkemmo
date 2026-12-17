/** 确定性随机与外观生成 */

export interface Appearance {
  crown: number;
  back: number;
  pattern: number;
  eyes: number;
  seed: number;
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSeed(): number {
  return 1 + Math.floor(Math.random() * 0xfffffff);
}

export function appearanceFromSeed(seed: number): Appearance {
  const rng = mulberry32(seed);
  return {
    crown: Math.floor(rng() * 3),
    back: Math.floor(rng() * 2),
    pattern: Math.floor(rng() * 3),
    eyes: Math.floor(rng() * 2),
    seed: seed >>> 0,
  };
}

/** 组合编号 1~36：头冠 3 × 背饰 2 × 斑纹 3 × 眼型 2 */
export function comboIndex(a: Appearance): number {
  return ((a.crown * 2 + a.back) * 3 + a.pattern) * 2 + a.eyes + 1;
}

export function seedToHex(seed: number): string {
  return (seed >>> 0).toString(16).toUpperCase().padStart(4, '0');
}

export function parseSeed(text: string): number | null {
  const t = text.trim();
  if (!/^[0-9a-fA-F]{1,8}$/.test(t)) return null;
  const n = parseInt(t, 16);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n >>> 0;
}

export function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickN<T>(arr: T[], n: number, seed: number): T[] {
  const rng = mulberry32(seed);
  return shuffle(arr, rng).slice(0, n);
}
