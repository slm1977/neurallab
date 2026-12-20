export const RNG_VERSION = 'mulberry32-v1' as const

export function isSeed(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 0xffffffff
}

export function nextRandom(state: number): { state: number; value: number } {
  if (!isSeed(state)) throw new RangeError('Invalid uint32 RNG state')
  const next = (state + 0x6d2b79f5) >>> 0
  let t = Math.imul(next ^ (next >>> 15), next | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { state: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
