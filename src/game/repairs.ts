// Five repair games, one function each. Every gauge position (needle, pressure, bubble, band, dial, target) is 0..1.
// A game returns true on the step it is finished.
import { REPAIR } from './config'
import { axis, between, clamp, lerp, random, type SimState } from './internal'
import type { Dir, GameEvent, Input, PartId, Repair } from './types'

type Game<K extends Repair['kind']> = Extract<Repair, { kind: K }>
const DIRS: Dir[] = ['up', 'down', 'left', 'right']

export function stepRepair(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { sim } = s
  if (input.repairToggle) {
    if (s.repair) closeRepair(s)
    else openRepair(s)
    return
  }
  const r = s.repair
  if (!r) return
  const done = r.kind === 'timing' ? timing(s, r, input, dt, events)
    : r.kind === 'clamp' ? clampBolts(s, r, input, dt, events)
      : r.kind === 'bleed' ? bleed(s, r, input, dt, events)
        : r.kind === 'teeth' ? teeth(s, r, input, dt, events)
          : tune(s, r, input, dt, events)
  if (!done) return
  s.parts[r.part].broken = false
  sim.repairs++
  closeRepair(s)
  events.push({ type: 'repaired', part: r.part })
}

export function closeRepair(s: SimState) {
  s.repair = null
  s.sim.actionLocked = true // a key still held from the repair must not drill or launch
}

function openRepair(s: SimState) {
  const part = REPAIR.order.find((id) => s.parts[id].broken)
  if (!part || Math.abs(s.rover.speed) > REPAIR.maxSpeed) return
  const { sim } = s
  sim.actionLocked = true // nor may a key held from before start the clamp
  sim.marks = 0
  sim.rate = 0
  s.repair = start(s, part)
}

function start(s: SimState, part: PartId): Repair {
  const { sim } = s
  if (part === 'seal') {
    return { part, kind: 'clamp', pressure: 0, holding: false, ...clampBand(s), hits: 0, hitsNeeded: REPAIR.clamp.rates.length }
  }
  if (part === 'cooler') {
    sim.bandDir = random(sim) < 0.5 ? -1 : 1
    sim.wander = 0
    sim.wanderTimer = 0
    return { part, kind: 'bleed', bubble: 0.5, band: sim.bandDir < 0 ? 0.7 : 0.3, halfWidth: REPAIR.bleed.halfWidth, progress: 0 }
  }
  if (part === 'drill') {
    const { time } = REPAIR.teeth
    return { part, kind: 'teeth', sequence: newRow(s), at: 0, timeLeft: time, timeMax: time }
  }
  if (part === 'antenna') {
    const target = lerp(0.12, 0.88, random(sim))
    const gap = REPAIR.tune.minOffset + random(sim) * 0.15
    const dial = target > 0.5 ? target - gap : target + gap
    return { part, kind: 'tune', dial, target, match: 0, progress: 0 }
  }
  sim.needleDir = 1
  const zoneStart = lerp(0.3, 1 - REPAIR.timing.zoneWidth, random(sim))
  return {
    part, kind: 'timing', needle: 0, zoneStart, zoneEnd: zoneStart + REPAIR.timing.zoneWidth,
    hits: 0, hitsNeeded: REPAIR.timing.sweeps.length,
  }
}

function miss(s: SimState, events: GameEvent[]) {
  s.hull = Math.max(0, s.hull - REPAIR.missDamage)
  s.sim.misses++
  events.push({ type: 'repairMiss' })
}

/** Bleed and tune fill up smoothly: each third gained for the first time counts as a step forward. */
function markThirds(s: SimState, progress: number, events: GameEvent[]) {
  const third = Math.min(3, Math.floor(progress * 3 + 1e-9))
  if (third <= s.sim.marks) return
  s.sim.marks = third
  events.push({ type: 'repairHit' })
}

/** Motor. A needle sweeps, faster after each hit; strike inside the zone. */
function timing(s: SimState, r: Game<'timing'>, input: Input, dt: number, events: GameEvent[]): boolean {
  const { sim } = s, { sweeps, zoneWidth } = REPAIR.timing
  r.needle += sim.needleDir * sweeps[Math.min(r.hits, sweeps.length - 1)] * dt
  if (r.needle >= 1) { r.needle = 2 - r.needle; sim.needleDir = -1 }
  else if (r.needle <= 0) { r.needle = -r.needle; sim.needleDir = 1 }
  if (!input.repairStrike) return false
  const hit = r.needle >= r.zoneStart && r.needle <= r.zoneEnd
  if (hit) { r.hits++; events.push({ type: 'repairHit' }) } else miss(s, events)
  if (r.hits >= r.hitsNeeded) return true
  // Always a real move: pick a start away from the current one.
  const span = 1 - zoneWidth
  r.zoneStart = (r.zoneStart + span * lerp(0.3, 0.7, random(sim))) % span
  r.zoneEnd = r.zoneStart + zoneWidth
  return false
}

function clampBand(s: SimState) {
  const lo = between(s.sim, REPAIR.clamp.lo)
  return { lo, hi: lo + REPAIR.clamp.bandWidth }
}
/** Seal. Hold ACTION to build pressure, let go inside the band; past the top it slips. */
function clampBolts(s: SimState, r: Game<'clamp'>, input: Input, dt: number, events: GameEvent[]): boolean {
  const { rates, fall, ignoreBelow } = REPAIR.clamp
  const hold = input.action && !s.sim.actionLocked
  if (hold) {
    r.holding = true
    r.pressure += rates[Math.min(r.hits, rates.length - 1)] * dt
    if (r.pressure < 1) return false
    // Slipped: the key must come up before the next try
    r.pressure = 1
    r.holding = false
    s.sim.actionLocked = true
    miss(s, events)
    return false
  }
  if (r.holding) {
    r.holding = false
    if (r.pressure >= r.lo && r.pressure <= r.hi) {
      r.hits++
      events.push({ type: 'repairHit' })
      if (r.hits >= r.hitsNeeded) return true
      Object.assign(r, clampBand(s))
    } else if (r.pressure > ignoreBelow) miss(s, events)
  }
  r.pressure = Math.max(0, r.pressure - fall * dt)
  return false
}

/** Cooler. Steer against the drift to keep the bubble inside a moving band. The end stops hurt. */
function bleed(s: SimState, r: Game<'bleed'>, input: Input, dt: number, events: GameEvent[]): boolean {
  const { sim } = s, B = REPAIR.bleed
  r.band += sim.bandDir * B.bandSpeed * dt
  if (r.band >= B.bandRange[1]) sim.bandDir = -1
  else if (r.band <= B.bandRange[0]) sim.bandDir = 1
  sim.wanderTimer -= dt
  if (sim.wanderTimer <= 0) {
    sim.wanderTimer = lerp(0.5, 1.1, random(sim))
    sim.wander = (random(sim) < 0.5 ? -1 : 1) * lerp(0.5, 1, random(sim)) * B.wander
  }
  sim.rate += (axis(input.steer) * B.steer + sim.wander - sim.rate) * (1 - Math.exp(-B.response * dt))
  r.bubble = clamp(r.bubble + sim.rate * dt, 0, 1)
  if (r.bubble <= 0 || r.bubble >= 1) {
    miss(s, events)
    r.bubble = 0.5
    sim.rate = 0
  }
  const inside = Math.abs(r.bubble - r.band) <= r.halfWidth
  r.progress = clamp(r.progress + (inside ? dt / B.time : -B.loss * dt), 0, 1)
  markThirds(s, r.progress, events)
  return r.progress >= 1
}

function newRow(s: SimState): Dir[] {
  const row: Dir[] = []
  while (row.length < REPAIR.teeth.length) {
    const d = DIRS[Math.floor(random(s.sim) * 4)]
    if (d !== row[row.length - 1]) row.push(d) // no doubles: easier to read at a glance
  }
  return row
}
/** Drill. Press the shown directions in order before the time runs out. */
function teeth(s: SimState, r: Game<'teeth'>, input: Input, dt: number, events: GameEvent[]): boolean {
  r.timeLeft -= dt
  if (input.repairKey) {
    if (input.repairKey === r.sequence[r.at]) {
      r.at++
      events.push({ type: 'repairHit' })
      if (r.at >= r.sequence.length) return true
    } else {
      miss(s, events)
      r.timeLeft -= REPAIR.teeth.wrongTime
    }
  }
  if (r.timeLeft <= 0) {
    miss(s, events)
    r.sequence = newRow(s)
    r.at = 0
    r.timeLeft = r.timeMax
  }
  return false
}

/** Antenna. Turn the dial to the station's wave and hold it there. No mistakes, only time. */
function tune(s: SimState, r: Game<'tune'>, input: Input, dt: number, events: GameEvent[]): boolean {
  const { sim } = s, T = REPAIR.tune
  sim.rate += (axis(input.steer) * T.steer - sim.rate) * (1 - Math.exp(-T.response * dt))
  r.dial = clamp(r.dial + sim.rate * dt, 0, 1)
  r.match = clamp(1 - Math.abs(r.dial - r.target) / T.reach, 0, 1)
  r.progress = clamp(r.progress + (r.match >= T.lockAt ? dt / T.time : -T.loss * dt), 0, 1)
  markThirds(s, r.progress, events)
  return r.progress >= 1
}
