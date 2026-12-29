// Deterministic ground height, shared by the simulation and the renderer.
import { regionOf } from './regions'

export const WORLD_RADIUS = 130

function hash(ix: number, iz: number, seed: number) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function noise(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const fx = x - ix, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed)
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const smooth = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** The heading the rift runs along, from the lander toward the heart. Also the dunes' wind heading. */
export const grainHeading = (seed: number) => hash(11, 29, seed) * Math.PI * 2

/** Distance along the rift (+ toward the heart) and off its winding centre line. */
export function riftCoords(x: number, z: number, seed: number) {
  const a = grainHeading(seed), fx = Math.sin(a), fz = -Math.cos(a)
  const along = x * fx + z * fz
  const bend = Math.sin(along / 27 + hash(3, 5, seed) * 6.28) * 9 * smooth(8, 45, Math.abs(along))
  return { along, off: -x * fz + z * fx - bend }
}

function plains(x: number, z: number, seed: number) {
  return (noise(x / 34, z / 34, seed) - 0.5) * 9 + (noise(x / 11, z / 11, seed + 7) - 0.5) * 2
}
/** Long ash dunes across the wind: a gentle climb, then a short steep lee side. */
function dunes(x: number, z: number, seed: number) {
  const a = grainHeading(seed)
  const down = x * Math.sin(a) - z * Math.cos(a), across = x * Math.cos(a) + z * Math.sin(a)
  const p = (down + Math.sin(across / 23) * 5 + noise(x / 40, z / 40, seed) * 22) / 25
  const t = p - Math.floor(p)
  const crest = t < 0.72 ? smooth(0, 0.72, t) : 1 - smooth(0.72, 1, t)
  return crest * (2.6 + noise(x / 50, z / 50, seed + 3) * 3.4) + (noise(x / 30, z / 30, seed + 5) - 0.5) * 3
}
/** Broken high country: tilted blocks, terraces and gullies. */
function highlands(x: number, z: number, seed: number) {
  const big = (noise(x / 46, z / 46, seed) - 0.35) * 21
  const step = 3.4, k = Math.floor(big / step), t = big / step - k
  return (k + smooth(0.25, 0.9, t)) * step + (noise(x / 13, z / 13, seed + 7) - 0.5) * 2.4
}
/** A canyon that winds downhill to the heart. */
function rift(x: number, z: number, seed: number) {
  const { along, off } = riftCoords(x, z, seed)
  const wide = 15 + noise(along / 30, 4, seed) * 9
  return smooth(wide, wide + 24, Math.abs(off)) * 24 - Math.max(-8, along * 0.07)
    + (noise(x / 14, z / 14, seed + 7) - 0.5) * 2.2
}
const SHAPE = { plains, dunes, highlands, rift }

/** Ground height in metres. Flat pad around the lander; rises to a wall past WORLD_RADIUS. */
export function groundHeight(x: number, z: number, seed: number): number {
  const r = Math.hypot(x, z)
  const pad = Math.min(1, Math.max(0, (r - 7) / 16))
  const region = regionOf(seed)
  const h = SHAPE[region](x, z, seed) + (noise(x / 3.2, z / 3.2, seed + 13) - 0.5) * (region === 'dunes' ? 0.15 : 0.35)
  const rim = Math.max(0, r - WORLD_RADIUS)
  return h * pad + rim * rim * 0.05
}
