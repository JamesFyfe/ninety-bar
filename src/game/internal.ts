// Run bookkeeping and small maths shared by the simulation's own files. Nothing outside src/game needs it.
import type { GameEvent, GameState, PartId, Vec2 } from './types'
import { BREAKS } from './config'

/** Plain data, so a state can be cloned. */
export interface Internal {
  rng: number
  // upgrade and region effects, resolved once
  heatMul: number; drainMul: number; breakMul: number
  speedMul: number; accelMul: number; drillMul: number
  suspMul: number; scanBase: number
  // descent: true offset from the pad (craft.x/z is this, eased to 0 near the ground)
  offX: number; offZ: number; velX: number; velZ: number; windAngle: number
  // driving
  yawRate: number; slipX: number; slipZ: number
  // gust clock: time to the next warning, or time left in the warning / the blow
  gustMode: 'calm' | 'warning' | 'blowing'; gustTimer: number; gustPeak: number
  breakTimer: number; lastBreak: number
  /** surface time of the one glint and the one quake of the run; -1 = none (left) */
  glintAt: number; quakeAt: number
  quakeVented: boolean
  /** seconds to the next lightning warning, or -1 where there is none */
  boltTimer: number; boltId: number
  /** where the glint glass is now: it pays extra, and the rack holds only kinds */
  glint: 'none' | 'cargo' | 'banked'
  /** repair scratch: needle direction, bubble or dial speed, band drift, wander clock, next progress mark */
  needleDir: number; rate: number; bandDir: number; wander: number; wanderTimer: number; marks: number
  misses: number; repairs: number
  /** ACTION is ignored until it has been released once */
  actionLocked: boolean
  fullNotified: boolean
  heatCritical: boolean; hullCritical: boolean
}
export type SimState = GameState & { sim: Internal }

export const TAU = Math.PI * 2
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const axis = (v: number) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0)
/** Called several hundred times a step, where Math.hypot is slow. */
export const dist = (a: Vec2, b: Vec2) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z) }
export const moveToward = (v: number, target: number, by: number) =>
  Math.abs(target - v) <= by ? target : v + Math.sign(target - v) * by

/** mulberry32, with its state on the run. */
export function random(sim: { rng: number }): number {
  sim.rng = (sim.rng + 0x6d2b79f5) | 0
  let t = sim.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const between = (sim: { rng: number }, range: readonly number[]) => lerp(range[0], range[1], random(sim))

const PART_IDS: PartId[] = ['seal', 'cooler', 'motor', 'drill', 'antenna']
export function breakPart(s: SimState, events: GameEvent[]) {
  const working = PART_IDS.filter((id) => !s.parts[id].broken)
  if (!working.length) return
  let roll = random(s.sim) * working.reduce((sum, id) => sum + BREAKS.weights[id], 0)
  const part = working.find((id) => (roll -= BREAKS.weights[id]) < 0) ?? working[working.length - 1]
  s.parts[part].broken = true
  s.sim.lastBreak = s.surfaceTime
  events.push({ type: 'partBroke', part })
}
/** Never two within `minGap`, and nothing in the first seconds. */
export const mayBreak = (s: SimState) =>
  s.surfaceTime >= BREAKS.graceTime && s.surfaceTime - s.sim.lastBreak >= BREAKS.minGap
