// Helpers shared by the rule tests.
import { idleInput } from './bot'
import type { SimState } from './internal'
import { newMeta } from './meta'
import { createRun, stepRun } from './sim'
import type { GameEvent, GameState, Input, Job, Meta, RegionId, SampleKind, Vec2 } from './types'

export const STEP = 1 / 60
export const hyp = (a: Vec2, b: Vec2 = { x: 0, z: 0 }) => Math.hypot(a.x - b.x, a.z - b.z)
export const start = (seed: number, meta: Meta = newMeta(), region: RegionId = 'plains', job: Job | null = null) =>
  createRun(seed, meta, { region, job })
export const tap = (s: GameState, set: Partial<Input> = {}) => stepRun(s, { ...idleInput(), ...set }, STEP)
export function run(s: GameState, seconds: number, set: Partial<Input> = {}, each?: (s: GameState) => void) {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    events.push(...tap(s, set))
    each?.(s)
  }
  return events
}
export const types = (events: GameEvent[]) => events.map((e) => e.type)
export const sim = (s: GameState) => (s as SimState).sim

export function land(s: GameState, brake = true) {
  const events: GameEvent[] = []
  while (s.phase === 'descent') events.push(...tap(s, { action: brake && s.craft.altitude < 62 }))
  return events
}
/** A landed run with every hazard out of the way, so one rule can be tested at a time. */
export function calm({ seed = 5, meta = newMeta(), region = 'plains', job = null }: {
  seed?: number; meta?: Meta; region?: RegionId; job?: Job | null
} = {}) {
  const s = start(seed, meta, region, job)
  land(s)
  s.vents = []
  Object.assign(sim(s), { gustTimer: 1e9, boltTimer: region === 'highlands' ? 1e9 : -1, glintAt: -1, quakeAt: -1, breakTimer: 1e9 })
  tap(s)
  return s
}
export const goTo = (s: GameState, d: Vec2) => { s.rover.x = d.x; s.rover.z = d.z; s.rover.speed = 0; tap(s) }
/** Parks the rover beside the lander, inside launch range. */
export const goHome = (s: GameState) => goTo(s, { x: 0, z: -5.5 })
export const find = (s: GameState, kind: SampleKind) => s.deposits.find((d) => d.kind === kind && !d.taken)!
export const launch = (s: GameState) => { goHome(s); return run(s, 2.1, { action: true }) }
