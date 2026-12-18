// Mulberry32. Keep the additive state, not the mixed result.
export function random(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0
  let x = Math.imul(s.rng ^ (s.rng >>> 15), s.rng | 1)
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}

export function shuffle<T>(s: { rng: number }, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1))
    ;[items[i], items[j]] = [items[j]!, items[i]!]
  }
  return items
}
