// The whole simulation: pure, deterministic, mutated in place.
import {
  BREAKS, DESCENT, DRILL, DRIVE, ECONOMY, GUST, HEAT, HULL, LAUNCH, REPAIR, SITES, UPGRADE_EFFECTS, VENTS,
} from './config'
import { seedFor } from './regions'
import { WORLD_RADIUS, groundHeight } from './terrain'
import type {
  Deposit, GameEvent, GameState, Input, LossCause, Meta, PartId, Phase, RunSetup, SampleKind, Vec2, Vent,
} from './types'

/** Run bookkeeping the renderer and UI never need. Plain data, so a state can be cloned. */
interface Internal {
  rng: number
  // upgrade effects, resolved once
  heatMul: number; drainMul: number; breakMul: number
  speedMul: number; accelMul: number; drillMul: number
  // descent: true offset from the pad (craft.x/z is this, eased to 0 near the ground)
  offX: number; offZ: number; velX: number; velZ: number; windAngle: number
  // driving
  yawRate: number; slipX: number; slipZ: number
  // gust clock: time to the next warning, or time left in the warning / the blow
  gustMode: 'calm' | 'warning' | 'blowing'; gustTimer: number; gustPeak: number
  breakTimer: number; lastBreak: number
  needleDir: number
  /** ACTION is ignored until it has been released once */
  actionLocked: boolean
  fullNotified: boolean
  heatCritical: boolean; hullCritical: boolean
}
type SimState = GameState & { sim: Internal }

const PART_IDS: PartId[] = ['seal', 'cooler', 'motor', 'drill']
const TAU = Math.PI * 2
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const axis = (v: number) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0)
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
const moveToward = (v: number, target: number, by: number) =>
  Math.abs(target - v) <= by ? target : v + Math.sign(target - v) * by

/** mulberry32, with its state on the run. */
function random(sim: { rng: number }): number {
  sim.rng = (sim.rng + 0x6d2b79f5) | 0
  let t = sim.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (sim: { rng: number }, range: readonly number[]) => lerp(range[0], range[1], random(sim))

// ---------------------------------------------------------------- setup

function placeDeposits(sim: Internal, seed: number, withSignal: boolean): Deposit[] {
  const out: Deposit[] = []
  const free = (p: Vec2) => out.every((d) => dist(d, p) >= SITES.spacing)
  const spot = (kind: SampleKind): Vec2 => {
    const [lo, hi] = SITES.range[kind]
    let p: Vec2 = { x: 0, z: 0 }
    for (let i = 0; i < 500; i++) {
      const a = random(sim) * TAU, r = lerp(lo, hi, random(sim))
      p = { x: Math.cos(a) * r, z: Math.sin(a) * r }
      if (free(p)) break
    }
    return p
  }
  const add = (kind: SampleKind, p: Vec2) =>
    out.push({ id: out.length, kind, x: p.x, z: p.z, progress: 0, taken: false, expires: null })

  if (withSignal) add('signal', spot('signal'))
  for (let i = 0; i < SITES.count.frost; i++) {
    let best = spot('frost')
    for (let c = 1; c < SITES.frostCandidates; c++) {
      const p = spot('frost')
      if (groundHeight(p.x, p.z, seed) > groundHeight(best.x, best.z, seed)) best = p
    }
    add('frost', best)
  }
  for (let i = 0; i < SITES.count.glass; i++) add('glass', spot('glass'))
  for (let i = 0; i < SITES.count.basalt; i++) add('basalt', spot('basalt'))
  return out
}

function placeVents(sim: Internal, deposits: Deposit[]): Vent[] {
  const out: Vent[] = []
  // A vent that finds no legal spot is simply left out.
  for (let tries = 0; tries < 900 && out.length < VENTS.count; tries++) {
    const radius = between(sim, VENTS.radius)
    const a = random(sim) * TAU
    const p = { x: 0, z: 0 }
    if (random(sim) < VENTS.nearDepositChance) {
      const d = deposits[Math.floor(random(sim) * deposits.length)]
      const r = radius + VENTS.depositGap + random(sim) * 1.5
      p.x = d.x + Math.cos(a) * r; p.z = d.z + Math.sin(a) * r
    } else {
      const r = between(sim, VENTS.range)
      p.x = Math.cos(a) * r; p.z = Math.sin(a) * r
    }
    const fromLander = Math.hypot(p.x, p.z)
    if (fromLander < radius + VENTS.landerGap || fromLander > WORLD_RADIUS - radius) continue
    if (deposits.some((d) => dist(d, p) < radius + VENTS.depositGap)) continue
    if (out.some((v) => dist(v, p) < radius + v.radius + VENTS.spacing)) continue
    out.push({ id: out.length, x: p.x, z: p.z, radius, mode: 'quiet', timer: between(sim, VENTS.quiet) })
  }
  return out
}

// STAND-IN for the new contract: regions, tools, jobs, new repairs and the heart are still to come.
export function createRun(base: number, meta: Meta, setup: RunSetup): GameState {
  const seed = seedFor(base, setup.region)
  const fx = UPGRADE_EFFECTS
  const level = (id: keyof Meta['upgrades']) => clamp(Math.floor(meta.upgrades[id]) || 0, 0, 3)
  const sim: Internal = {
    rng: Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995,
    heatMul: fx.insulationHeat[level('insulation')],
    drainMul: fx.hullDrain[level('hull')],
    breakMul: fx.hullBreakInterval[level('hull')],
    speedMul: fx.motorSpeed[level('motor')],
    accelMul: fx.motorAccel[level('motor')],
    drillMul: fx.drillTime[level('drill')],
    offX: 0, offZ: 0, velX: 0, velZ: 0, windAngle: 0,
    yawRate: 0, slipX: 0, slipZ: 0,
    gustMode: 'calm', gustTimer: 0, gustPeak: 0,
    breakTimer: 0, lastBreak: -1000,
    needleDir: 1,
    actionLocked: true, fullNotified: false,
    heatCritical: false, hullCritical: false,
  }
  sim.windAngle = random(sim) * TAU
  sim.offX = lerp(-14, 14, random(sim))
  sim.offZ = lerp(-14, 14, random(sim))
  sim.gustTimer = between(sim, GUST.first)
  sim.breakTimer = between(sim, BREAKS.interval) * sim.breakMul
  const deposits = placeDeposits(sim, seed, meta.signalsFound < ECONOMY.signalsToWin)
  const maxHull = fx.hullMax[level('hull')]
  const maxCoolant = fx.coolantMax[level('coolant')]
  const state: SimState = {
    seed, region: setup.region, phase: 'descent', phaseTime: 0, surfaceTime: 0,
    craft: { x: sim.offX, z: sim.offZ, altitude: DESCENT.startAltitude, vy: -DESCENT.startSpeed, braking: false },
    rover: { x: 0, z: DRIVE.spawnZ, heading: 0, speed: 0, drilling: false },
    heat: HEAT.start, hull: maxHull, maxHull, coolant: maxCoolant, maxCoolant,
    parts: {
      seal: { id: 'seal', broken: false }, cooler: { id: 'cooler', broken: false },
      motor: { id: 'motor', broken: false }, drill: { id: 'drill', broken: false },
      antenna: { id: 'antenna', broken: false },
    },
    repair: null,
    deposits, vents: placeVents(sim, deposits),
    curio: null, bolts: [], heart: null, banked: [], tools: [],
    effects: { jets: 0, anchor: 0, flare: false }, scanRange: fx.scanRange[level('antenna')],
    job: setup.job && { job: setup.job, progress: 0, status: 'open' }, quake: 0,
    nearCurio: false, nearHeart: false,
    cargo: [], cargoMax: fx.cargoMax[level('cargo')],
    gust: { angle: 0, strength: 0, warning: false },
    nearDeposit: null, nearLander: false, launchCharge: 0, lossCause: null,
    sim,
  }
  return state
}

// ---------------------------------------------------------------- step

/** Advances state in place by dt seconds and returns what happened. */
export function stepRun(state: GameState, input: Input, dt: number): GameEvent[] {
  const s = state as SimState
  const events: GameEvent[] = []
  if (!(dt > 0)) return events
  dt = Math.min(dt, 0.1)
  s.phaseTime += dt
  if (s.phase === 'descent') stepDescent(s, input, dt, events)
  else if (s.phase === 'surface') stepSurface(s, input, dt, events)
  else if (s.phase === 'ascent') stepAscent(s, dt, events)
  return events
}

function enter(s: SimState, phase: Phase) {
  s.phase = phase
  s.phaseTime = 0
}

function stepDescent(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { craft, sim } = s
  const D = DESCENT
  craft.braking = input.action
  const thin = clamp(craft.altitude / D.startAltitude, 0, 1)
  const terminal = craft.braking ? lerp(D.brakeLow, D.brakeHigh, thin) : lerp(D.fallLow, D.fallHigh, thin)
  craft.vy += (-terminal - craft.vy) * (1 - Math.exp(-D.response * dt))
  craft.altitude = Math.max(0, craft.altitude + craft.vy * dt)

  sim.windAngle += (random(sim) - 0.5) * 3 * dt
  const damp = Math.exp(-D.lateralDrag * dt)
  sim.velX = (sim.velX + (axis(input.steer) * D.steerAccel + Math.sin(sim.windAngle) * D.windAccel) * dt) * damp
  sim.velZ = (sim.velZ + (-axis(input.throttle) * D.steerAccel - Math.cos(sim.windAngle) * D.windAccel) * dt) * damp
  sim.offX = clamp(sim.offX + sim.velX * dt, -D.maxOffset, D.maxOffset)
  sim.offZ = clamp(sim.offZ + sim.velZ * dt, -D.maxOffset, D.maxOffset)
  const g = clamp(craft.altitude / D.guideAltitude, 0, 1)
  const ease = g * g * (3 - 2 * g)
  craft.x = sim.offX * ease
  craft.z = sim.offZ * ease
  if (craft.altitude > 0) return

  const miss = Math.hypot(sim.offX, sim.offZ)
  const impact = -craft.vy + clamp((miss - D.freeOffset) * D.offsetPenalty, 0, D.maxOffsetPenalty)
  const hard = impact > D.hardSpeed
  s.heat = Math.min(100, s.heat + clamp((s.phaseTime - D.soakAfter) * D.soakRate, 0, D.soakMax))
  craft.x = craft.z = craft.vy = 0
  craft.braking = false
  sim.actionLocked = true // the brake is still held
  enter(s, 'surface')
  s.nearLander = true
  events.push({ type: 'landed', hard })
  if (hard) {
    const damage = Math.min(D.hardDamageMax, D.hardDamage + (impact - D.hardSpeed) * D.hardDamagePerSpeed)
    s.hull = Math.max(1, s.hull - damage)
    breakPart(s, events)
  }
}

function breakPart(s: SimState, events: GameEvent[]) {
  const working = PART_IDS.filter((id) => !s.parts[id].broken)
  if (!working.length) return
  let roll = random(s.sim) * working.reduce((sum, id) => sum + BREAKS.weights[id], 0)
  const part = working.find((id) => (roll -= BREAKS.weights[id]) < 0) ?? working[working.length - 1]
  s.parts[part].broken = true
  s.sim.lastBreak = s.surfaceTime
  events.push({ type: 'partBroke', part })
}

function stepSurface(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { sim } = s
  s.surfaceTime += dt

  // Hazard clocks
  stepGust(s, dt, events)
  stepVents(s, dt, events)
  const hot = clamp((s.heat - BREAKS.hotFrom) / (100 - BREAKS.hotFrom), 0, 1)
  sim.breakTimer -= dt * (1 + hot * BREAKS.hotRate)
  if (sim.breakTimer <= 0 && s.surfaceTime >= BREAKS.graceTime && s.surfaceTime - sim.lastBreak >= BREAKS.minGap) {
    breakPart(s, events)
    sim.breakTimer = between(sim, BREAKS.interval) * sim.breakMul
  }

  // One-shot buttons
  if (input.flush && s.coolant >= HEAT.flushCost && s.heat > 0) {
    s.coolant -= HEAT.flushCost
    s.heat = Math.max(0, s.heat - HEAT.flushDrop)
    events.push({ type: 'flush' })
  }
  if (input.drop) dropSample(s, events)
  stepRepair(s, input, dt, events)

  // ACTION: repair blocks it, then drill, then launch
  if (!input.action) { sim.actionLocked = false; sim.fullNotified = false }
  const action = input.action && !sim.actionLocked && !s.repair
  const target = s.nearDeposit === null ? undefined : s.deposits.find((d) => d.id === s.nearDeposit)
  let drilling = false
  if (action && target) {
    if (s.cargo.length >= s.cargoMax) {
      if (!sim.fullNotified) { sim.fullNotified = true; events.push({ type: 'cargoFull' }) }
    } else if (!s.parts.drill.broken && Math.abs(s.rover.speed) <= DRILL.maxSpeed) {
      drilling = true
      target.progress = Math.min(1, target.progress + dt / (DRILL.time[target.kind] * sim.drillMul))
      if (target.progress >= 1) {
        target.taken = true
        s.cargo.push(target.kind)
        events.push({ type: 'sample', kind: target.kind })
        if (s.cargo.length >= s.cargoMax) { sim.fullNotified = true; events.push({ type: 'cargoFull' }) }
      }
    }
  }
  s.rover.drilling = drilling
  const launching = action && !target && s.nearLander
  s.launchCharge = clamp(s.launchCharge + (launching ? dt / LAUNCH.hold : -LAUNCH.decay * dt), 0, 1)
  if (s.launchCharge >= 1) {
    enter(s, 'ascent')
    s.rover.speed = 0
    s.gust.strength = 0
    s.gust.warning = false
    events.push({ type: 'launch' })
    return
  }

  drive(s, input, dt, action && (!!target || s.nearLander))
  locate(s)
  stepDamage(s, dt, events)
}

function stepGust(s: SimState, dt: number, events: GameEvent[]) {
  const { gust, sim } = s
  sim.gustTimer -= dt
  if (sim.gustTimer <= 0) {
    if (sim.gustMode === 'calm') {
      sim.gustMode = 'warning'
      sim.gustTimer = GUST.warning
      sim.gustPeak = lerp(GUST.minStrength, 1, random(sim))
      gust.angle = random(sim) * TAU
      events.push({ type: 'gustWarning' })
    } else if (sim.gustMode === 'warning') {
      sim.gustMode = 'blowing'
      sim.gustTimer = GUST.duration
      events.push({ type: 'gust' })
    } else {
      sim.gustMode = 'calm'
      sim.gustTimer = between(sim, GUST.interval)
    }
  }
  gust.warning = sim.gustMode === 'warning'
  // Quick rise, long tail
  const t = clamp(1 - sim.gustTimer / GUST.duration, 0, 1)
  gust.strength = sim.gustMode === 'blowing' ? sim.gustPeak * Math.min(1, t / 0.15, (1 - t) / 0.35) : 0
}

function stepVents(s: SimState, dt: number, events: GameEvent[]) {
  for (const v of s.vents) {
    v.timer -= dt
    if (v.timer > 0) continue
    if (v.mode === 'quiet') { v.mode = 'warning'; v.timer = VENTS.warning }
    else if (v.mode === 'warning') {
      v.mode = 'erupting'; v.timer = VENTS.erupting
      events.push({ type: 'eruption', ventId: v.id })
    } else { v.mode = 'quiet'; v.timer = between(s.sim, VENTS.quiet) }
  }
}

function dropSample(s: SimState, events: GameEvent[]) {
  let worst = -1
  s.cargo.forEach((kind, i) => {
    if (kind === 'signal') return
    if (worst < 0 || ECONOMY.sampleValue[kind] < ECONOMY.sampleValue[s.cargo[worst]]) worst = i
  })
  if (worst < 0) return
  const [kind] = s.cargo.splice(worst, 1)
  s.sim.fullNotified = false
  events.push({ type: 'dropped', kind })
}

function moveZone(s: SimState) {
  const r = s.repair
  if (r?.kind !== 'timing') return
  // Always a real move: pick a start away from the current one.
  const span = 1 - REPAIR.zoneWidth
  r.zoneStart = (r.zoneStart + span * lerp(0.3, 0.7, random(s.sim))) % span
  r.zoneEnd = r.zoneStart + REPAIR.zoneWidth
}

function stepRepair(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { sim } = s
  if (input.repairToggle) {
    if (s.repair) { s.repair = null; sim.actionLocked = true; return }
    const part = REPAIR.order.find((id) => s.parts[id].broken)
    if (!part || Math.abs(s.rover.speed) > REPAIR.maxSpeed) return
    s.repair = { part, kind: 'timing', needle: 0, zoneStart: random(sim) * 0.5, zoneEnd: 0, hits: 0, hitsNeeded: REPAIR.hits }
    sim.needleDir = 1
    moveZone(s)
    return
  }
  const r = s.repair
  if (r?.kind !== 'timing') return
  r.needle += sim.needleDir * REPAIR.sweep * dt
  if (r.needle >= 1) { r.needle = 2 - r.needle; sim.needleDir = -1 }
  else if (r.needle <= 0) { r.needle = -r.needle; sim.needleDir = 1 }
  if (!input.repairStrike) return
  if (r.needle < r.zoneStart || r.needle > r.zoneEnd) {
    s.hull = Math.max(0, s.hull - REPAIR.missDamage)
    events.push({ type: 'repairMiss' })
    moveZone(s)
    return
  }
  r.hits++
  events.push({ type: 'repairHit' })
  if (r.hits < r.hitsNeeded) { moveZone(s); return }
  s.parts[r.part].broken = false
  s.repair = null
  sim.actionLocked = true
  events.push({ type: 'repaired', part: r.part })
}

function drive(s: SimState, input: Input, dt: number, hold: boolean) {
  const { rover, sim } = s
  const D = DRIVE
  const locked = s.repair !== null
  const throttle = locked ? 0 : axis(input.throttle)
  const steer = locked ? 0 : axis(input.steer)
  const broken = s.parts.motor.broken

  // Steering: pivots at rest, sharpest at low speed, calmer when fast
  const pace = Math.abs(rover.speed)
  const turn = pace < D.turnBestSpeed
    ? lerp(D.turnRest, D.turnBest, pace / D.turnBestSpeed)
    : lerp(D.turnBest, D.turnFast, clamp((pace - D.turnBestSpeed) / (D.topSpeed - D.turnBestSpeed), 0, 1))
  sim.yawRate += (steer * turn - sim.yawRate) * (1 - Math.exp(-D.turnResponse * dt))
  rover.heading += sim.yawRate * dt
  if (rover.heading > Math.PI) rover.heading -= TAU
  else if (rover.heading < -Math.PI) rover.heading += TAU
  const fx = Math.sin(rover.heading), fz = -Math.cos(rover.heading)

  // Engine against thick air: drag balances thrust exactly at top speed
  const e = D.slopeProbe
  const gx = (groundHeight(rover.x + e, rover.z, s.seed) - groundHeight(rover.x - e, rover.z, s.seed)) / (2 * e)
  const gz = (groundHeight(rover.x, rover.z + e, s.seed) - groundHeight(rover.x, rover.z - e, s.seed)) / (2 * e)
  const top = D.topSpeed * sim.speedMul * (broken ? D.brokenMotorSpeed : 1) * (1 - D.cargoSlow * s.cargo.length)
  const power = D.accel * sim.accelMul * (broken ? D.brokenMotorAccel : 1)
  const drag = power / (top * top)
  const grip = 1 - Math.min(D.slopeSlowMax, Math.hypot(gx, gz) * D.slopeSlow)
  let v = rover.speed
  v += throttle * power * grip * (throttle < 0 ? D.reverse : 1) * dt
  v -= drag * v * Math.abs(v) * dt
  const stopping = locked || (hold && throttle === 0) || throttle * v < 0
  if (stopping) v = moveToward(v, 0, D.brake * dt)
  else if (throttle === 0) v = moveToward(v, 0, D.coast * dt)
  // Brakes hold a parked rover on any slope
  if (throttle !== 0 || Math.abs(v) > 0.5) v -= (gx * fx + gz * fz) * D.slopePull * dt

  // Gust drift
  const footing = rover.drilling || locked ? GUST.anchored : Math.abs(v) < 0.5 ? GUST.parked : 1
  const push = s.gust.strength * GUST.push * footing
  const follow = 1 - Math.exp(-GUST.response * dt)
  sim.slipX += (Math.sin(s.gust.angle) * push - sim.slipX) * follow
  sim.slipZ += (-Math.cos(s.gust.angle) * push - sim.slipZ) * follow

  rover.x += (fx * v + sim.slipX) * dt
  rover.z += (fz * v + sim.slipZ) * dt

  // Soft edge of the world
  let r = Math.hypot(rover.x, rover.z)
  const edge = WORLD_RADIUS - D.edgeInside
  if (r > edge) {
    const depth = clamp((r - edge) / (D.edgeInside + D.edgeOutside), 0, 1)
    const outward = (rover.x * fx + rover.z * fz) / r
    if (outward * v > 0) v *= 1 - Math.min(1, depth * 6 * dt)
    r = Math.min(r - depth * D.edgePush * dt, WORLD_RADIUS + D.edgeOutside)
    const k = r / Math.hypot(rover.x, rover.z)
    rover.x *= k; rover.z *= k
  }
  // The lander is solid; the rover slides around it
  const solid = D.landerRadius + D.roverRadius
  if (r < solid) {
    const nx = r > 1e-6 ? rover.x / r : 0, nz = r > 1e-6 ? rover.z / r : -1
    rover.x = nx * solid; rover.z = nz * solid
    const into = -(nx * fx + nz * fz) * Math.sign(v)
    if (into > 0) v *= 1 - Math.min(1, into * 8 * dt)
  }
  rover.speed = v
}

function locate(s: SimState) {
  s.nearLander = Math.hypot(s.rover.x, s.rover.z) <= LAUNCH.range
  s.nearDeposit = null
  let best = DRILL.range
  for (const d of s.deposits) {
    if (d.taken) continue
    const r = dist(d, s.rover)
    if (r <= best) { best = r; s.nearDeposit = d.id }
  }
}

function stepDamage(s: SimState, dt: number, events: GameEvent[]) {
  const { sim, rover } = s
  const cooling = !s.parts.cooler.broken && s.coolant > 0
  if (cooling) s.coolant = Math.max(0, s.coolant - HEAT.coolantUse * dt)
  let heat = HEAT.ambient * sim.heatMul * (cooling ? HEAT.cooledShare : 1)
  if (rover.drilling) heat += HEAT.drilling
  if (s.vents.some((v) => v.mode === 'erupting' && dist(v, rover) <= v.radius)) heat += HEAT.vent
  s.heat = clamp(s.heat + heat * dt, 0, 100)

  const cooked = s.heat >= 100
  let drain = (HULL.drain + HULL.drainGrowth * s.surfaceTime) * (s.parts.seal.broken ? HULL.sealMultiplier : 1)
  if (cooked) drain += HEAT.cookedDrain
  s.hull = Math.max(0, s.hull - drain * sim.drainMul * dt)

  if (s.heat >= HEAT.critical && !sim.heatCritical) {
    sim.heatCritical = true
    events.push({ type: 'heatCritical' })
  } else if (s.heat < HEAT.criticalReset) sim.heatCritical = false
  if (s.hull <= 0) { lose(s, cooked ? 'cooked' : 'crushed', events); return }
  // Hull never comes back, so this can only happen once
  if (s.hull <= HULL.critical * s.maxHull && !sim.hullCritical) {
    sim.hullCritical = true
    events.push({ type: 'hullCritical' })
  }
}

function lose(s: SimState, cause: LossCause, events: GameEvent[]) {
  enter(s, 'lost')
  s.lossCause = cause
  s.repair = null
  s.rover.speed = 0
  s.rover.drilling = false
  s.launchCharge = 0
  s.gust.strength = 0
  s.gust.warning = false
  events.push({ type: 'lost', cause })
}

function stepAscent(s: SimState, dt: number, events: GameEvent[]) {
  const { craft } = s
  craft.vy += (LAUNCH.climbSpeed - craft.vy) * (1 - Math.exp(-LAUNCH.climbResponse * dt))
  craft.altitude += craft.vy * dt
  if (s.phaseTime < LAUNCH.duration) return
  enter(s, 'escaped')
  events.push({ type: 'escaped' })
}
