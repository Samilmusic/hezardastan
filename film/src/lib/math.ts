import gsap from 'gsap';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0→1 progress of x between a and b (clamped). */
export const seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

type EaseFn = (t: number) => number;
const cache = new Map<string, EaseFn>();
/** GSAP easing curves, evaluated per frame (deterministic). */
export const ease = (name: string): EaseFn => {
  let f = cache.get(name);
  if (!f) { f = gsap.parseEase(name) as EaseFn; cache.set(name, f); }
  return f;
};
/** Eased progress of x between a and b using a GSAP ease name. */
export const tw = (x: number, a: number, b: number, e = 'power2.inOut') => ease(e)(seg(x, a, b));
/** Rises a→b then falls c→d. */
export const pulse = (x: number, a: number, b: number, c: number, d: number, e = 'power2.inOut') =>
  Math.min(tw(x, a, b, e), 1 - tw(x, c, d, e));

/** Keyframe interpolation: keys = [[time, value], ...] with a GSAP ease between keys. */
export const keys = (x: number, k: [number, number][], e = 'sine.inOut') => {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) if (x <= k[i + 1][0]) return lerp(k[i][1], k[i + 1][1], tw(x, k[i][0], k[i + 1][0], e));
  return k[k.length - 1][1];
};

/** Deterministic hash → [0,1). */
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); };
/** Smooth 1-D value noise, range [-1,1]. */
export const noise1 = (x: number, seed = 0) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1;
};
export const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Vector keyframes with a per-segment ease: [[t, [x,y,z], easeIntoThisKey?], ...]. */
export type VKey = [number, number[], string?];
export const vkeys = (x: number, k: VKey[]): number[] => {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 0; i < k.length - 1; i++) if (x <= k[i + 1][0]) { const p = tw(x, k[i][0], k[i + 1][0], k[i + 1][2] ?? 'sine.inOut'); return k[i][1].map((a, j) => lerp(a, k[i + 1][1][j], p)); }
  return k[k.length - 1][1];
};
