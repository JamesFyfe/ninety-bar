// The whole simulation: pure, deterministic, mutated in place.
// Repairs live in repairs.ts, placement in placement.ts, wind, vents, quakes and lightning in hazards.ts.
import {
  BREAKS, CURIO_RANGE, DESCENT, DRILL, DRIVE, ECONOMY, GLINT, GUST, HEART, HEAT, HULL, LAUNCH, LIGHTNING, QUAKE, REGION_RULES,
  TOOL_EFFECTS, TOOL_RULES, UPGRADE_EFFECTS,
} from './config'
import { fleeing, startChoiceEscape, stepBolts, stepGlint, stepGust, stepQuake, stepVents } from './hazards'
import {
  TAU, axis, between, breakPart, clamp, dist, lerp, mayBreak, moveToward, random, type Internal, type SimState,
} from './internal'
import { placeAll } from './placement'
import { isStory, seedFor } from './regions'
import { stepRepair } from './repairs'
import { WORLD_RADIUS, groundHeight } from './terrain'
import type {
  GameEvent, GameState, Input, Job, LossCause, Meta, Phase, RunSetup, ToolId, ToolState,
} from './types'

// ---------------------------------------------------------------- setup

export function createRun(base: number, meta: Meta, setup: RunSetup): GameState {
  const { region, job } = setup
  const seed = seedFor(base, region)
  const rules = REGION_RULES[region]
  const fx = UPGRADE_EFFECTS
  const level = (id: keyof Meta['upgrades']) => clamp(Math.floor(meta.upgrades[id]) || 0, 0, 3)
  const scanBase = fx.scanRange[level('antenna')]
  const sim: Internal = {
    rng: Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995,
    heatMul: fx.insulationHeat[level('insulation')] * rules.heat,
    drainMul: fx.hullDrain[level('hull')] * rules.pressure,
    breakMul: fx.hullBreakInterval[level('hull')],
    speedMul: fx.motorSpeed[level('motor')],
    accelMul: fx.motorAccel[level('motor')],
    drillMul: fx.drillTime[level('drill')],
    suspMul: fx.suspension[level('suspension')],
    scanBase,
    offX: 0, offZ: 0, velX: 0, velZ: 0, windAngle: 0,
    yawRate: 0, slipX: 0, slipZ: 0,
    gustMode: 'calm', gustTimer: 0, gustPeak: 0,
    breakTimer: 0, lastBreak: -1000,
    glintAt: -1, quakeAt: -1, quakeVented: true,
    boltTimer: -1, boltId: 0,
    glint: 'none',
    needleDir: 1, rate: 0, bandDir: 1, wander: 0, wanderTimer: 0, marks: 0,
    misses: 0, repairs: 0,
    actionLocked: true, fullNotified: false,
    heatCritical: false, hullCritical: false,
  }
  sim.windAngle = random(sim) * TAU
  sim.offX = lerp(-14, 14, random(sim))
  sim.offZ = lerp(-14, 14, random(sim))
  sim.gustTimer = between(sim, GUST.first)
  sim.breakTimer = between(sim, BREAKS.interval) * sim.breakMul
  if (random(sim) < rules.glintChance) sim.glintAt = between(sim, GLINT.time)
  if (random(sim) < rules.quakeChance) sim.quakeAt = between(sim, QUAKE.time)
  if (rules.lightning) sim.boltTimer = between(sim, LIGHTNING.first)
  const maxHull = fx.hullMax[level('hull')]
  const maxCoolant = fx.coolantMax[level('coolant')]
  const carried = [...new Set(meta.loadout)].filter((id) => TOOL_RULES[id] && meta.tools.includes(id)).slice(0, 2)
  const state: SimState = {
    seed, region, phase: 'descent', phaseTime: 0, surfaceTime: 0,
    craft: { x: sim.offX, z: sim.offZ, altitude: DESCENT.startAltitude, vy: -DESCENT.startSpeed, braking: false },
    rover: { x: 0, z: DRIVE.spawnZ, heading: 0, speed: 0, drilling: false },
    heat: HEAT.start, hull: maxHull, maxHull, coolant: maxCoolant, maxCoolant,
    parts: {
      seal: { id: 'seal', broken: false }, cooler: { id: 'cooler', broken: false },
      motor: { id: 'motor', broken: false }, drill: { id: 'drill', broken: false },
      antenna: { id: 'antenna', broken: false },
    },
    repair: null,
    ...placeAll(sim, seed, region, meta),
    bolts: [],
    cargo: [], cargoMax: fx.cargoMax[level('cargo')], banked: [],
    tools: carried.map((id): ToolState => ({ id, uses: TOOL_RULES[id].uses, cooldown: 0 })),
    effects: { jets: 0, anchor: 0, flare: false },
    scanRange: scanBase,
    job: job && { job, progress: 0, status: 'open' },
    gust: { angle: 0, strength: 0, warning: false },
    quake: 0,
    nearDeposit: null, nearCurio: false, nearHeart: false, nearLander: false,
    launchCharge: 0, lossCause: null,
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

function stepSurface(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { sim } = s
  s.surfaceTime += dt
  if (s.job?.job.kind === 'fast' && s.surfaceTime > s.job.job.target) failJob(s, events)

  // Hazard clocks
  stepGust(s, dt, events)
  stepQuake(s, dt, events)
  stepVents(s, dt, events)
  stepBolts(s, dt, events)
  stepGlint(s, dt, events)
  const hot = clamp((s.heat - BREAKS.hotFrom) / (100 - BREAKS.hotFrom), 0, 1)
  sim.breakTimer -= dt * (1 + hot * BREAKS.hotRate)
  if (sim.breakTimer <= 0 && mayBreak(s)) {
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
  stepTools(s, input, dt, events)
  const misses = sim.misses
  stepRepair(s, input, dt, events)
  if (sim.misses > misses && s.job?.job.kind === 'steady') failJob(s, events)

  const busy = act(s, input, dt, events)
  if (s.launchCharge >= 1) { launch(s, events); return }
  drive(s, input, dt, busy)
  locate(s)
  stepDamage(s, dt, events)
  trackJob(s, events)
}

/** ACTION: a curio at once, then drill, then the heart, then launch. Returns true if it should hold the brakes. */
function act(s: SimState, input: Input, dt: number, events: GameEvent[]): boolean {
  const { sim, heart } = s
  if (!input.action) sim.actionLocked = sim.fullNotified = false
  let action = input.action && !sim.actionLocked && !s.repair
  if (action && s.nearCurio && s.curio) {
    s.curio.taken = true
    s.nearCurio = false
    events.push({ type: 'curio', id: s.curio.id })
    sim.actionLocked = true
    action = false
  }
  const slow = Math.abs(s.rover.speed) <= DRILL.maxSpeed
  const target = s.nearDeposit === null ? undefined : s.deposits.find((d) => d.id === s.nearDeposit)
  const drilling = action && !!target && slow && !s.parts.drill.broken && s.cargo.length < s.cargoMax
  s.rover.drilling = drilling
  if (drilling) {
    target.progress = Math.min(1, target.progress + dt / (DRILL.time[target.kind] * sim.drillMul))
    if (target.progress >= 1) {
      target.taken = true
      s.cargo.push(target.kind)
      if (target.expires !== null) sim.glint = 'cargo'
      events.push({ type: 'sample', kind: target.kind })
      if (s.cargo.length >= s.cargoMax) { sim.fullNotified = true; events.push({ type: 'cargoFull' }) }
    }
  } else if (action && target && s.cargo.length >= s.cargoMax && !sim.fullNotified) {
    sim.fullNotified = true
    events.push({ type: 'cargoFull' })
  }

  const opening = action && !target && s.nearHeart && heart?.stage === 'sealed'
  if (opening && slow) {
    heart.progress = Math.min(1, heart.progress + dt / HEART.open)
    if (heart.progress >= 1) {
      heart.stage = 'waiting'
      sim.actionLocked = true
      events.push({ type: 'heartOpen' })
    }
  }
  if (input.choice && s.nearHeart && heart?.stage === 'waiting') {
    heart.stage = input.choice
    events.push({ type: 'choice', choice: input.choice })
    startChoiceEscape(s)
  }

  const launching = action && !target && s.nearLander
  s.launchCharge = clamp(s.launchCharge + (launching ? dt / LAUNCH.hold : -LAUNCH.decay * dt), 0, 1)
  return action && (!!target || opening || s.nearLander)
}

function launch(s: SimState, events: GameEvent[]) {
  enter(s, 'ascent')
  settle(s)
  events.push({ type: 'launch' })
  if (!s.job || s.job.status === 'failed') return
  const { job, progress } = s.job
  const loaded = s.cargo.length + s.banked.length > 0
  if (isLimit(job) ? loaded : progress >= job.target) completeJob(s, events)
  else failJob(s, events) // never got there, or dropped what was asked for
}

/** Nothing on the surface matters any more. */
function settle(s: SimState) {
  s.repair = null
  s.rover.speed = 0
  s.rover.drilling = false
  s.gust.strength = 0
  s.gust.warning = false
  s.quake = 0
  s.bolts = []
  s.effects.jets = s.effects.anchor = 0
}

// A goal (bring, steady, scout) is done when reached; a limit (fast, cool) only once the rover is off the ground.
// 'done' means paid on escape: dropping the samples, a late mistake or losing the rover still fails it.
const isLimit = (job: Job) => job.kind === 'fast' || job.kind === 'cool'
function completeJob(s: SimState, events: GameEvent[]) {
  if (s.job?.status !== 'open') return
  s.job.status = 'done'
  events.push({ type: 'jobDone' })
}
function failJob(s: SimState, events: GameEvent[]) {
  if (!s.job || s.job.status === 'failed') return
  s.job.status = 'failed'
  events.push({ type: 'jobFailed' })
}

/** Progress in the job's own unit: samples, seconds, highest heat, repairs, or farthest metres. */
function trackJob(s: SimState, events: GameEvent[]) {
  if (!s.job || s.job.status === 'failed') return
  const { job } = s.job
  if (job.kind === 'bring') {
    s.job.progress = [...s.cargo, ...s.banked].filter((kind) => kind === job.sample).length
  } else if (job.kind === 'fast') s.job.progress = s.surfaceTime
  else if (job.kind === 'steady') s.job.progress = s.sim.repairs
  else if (job.kind === 'scout') s.job.progress = Math.max(s.job.progress, Math.hypot(s.rover.x, s.rover.z))
  else {
    s.job.progress = Math.max(s.job.progress, s.heat)
    if (s.heat > job.target) failJob(s, events)
  }
  if (!isLimit(job) && s.job.progress >= job.target) completeJob(s, events)
}

const TOOL_USE: Record<ToolId, (s: SimState, events: GameEvent[]) => boolean> = {
  foam: (s) => {
    if (s.hull >= s.maxHull) return false
    s.hull = Math.min(s.maxHull, s.hull + TOOL_EFFECTS.foamHull)
    return true
  },
  jets: (s) => {
    if (s.repair) return false
    s.effects.jets = TOOL_EFFECTS.jetsTime
    return true
  },
  flare: (s) => s.effects.flare = true,
  anchor: (s) => { s.effects.anchor = TOOL_EFFECTS.anchorTime; return true },
  kite: (s, events) => {
    if (!s.cargo.length) return false
    const count = s.cargo.length
    s.banked.push(...s.cargo)
    s.cargo = []
    if (s.sim.glint === 'cargo') s.sim.glint = 'banked'
    events.push({ type: 'banked', count })
    return true
  },
}
function stepTools(s: SimState, input: Input, dt: number, events: GameEvent[]) {
  const { effects } = s
  effects.jets = Math.max(0, effects.jets - dt)
  effects.anchor = Math.max(0, effects.anchor - dt)
  for (const t of s.tools) t.cooldown = Math.max(0, t.cooldown - dt)
  const tool = input.tool === null ? undefined : s.tools[input.tool]
  if (tool && tool.uses !== 0 && tool.cooldown <= 0) {
    const did: GameEvent[] = []
    if (TOOL_USE[tool.id](s, did)) {
      if (tool.uses !== null) tool.uses--
      tool.cooldown = TOOL_RULES[tool.id].cooldown
      events.push({ type: 'tool', tool: tool.id }, ...did)
    }
  }
  s.scanRange = s.parts.antenna.broken ? 0 : effects.flare ? TOOL_EFFECTS.flareRange : s.sim.scanBase
}

function dropSample(s: SimState, events: GameEvent[]) {
  const { sim } = s
  // With plain glass aboard, that goes before the glint does
  const loneGlint = sim.glint === 'cargo' && s.cargo.filter((kind) => kind === 'glass').length === 1
  const worth = (i: number) =>
    ECONOMY.sampleValue[s.cargo[i]] * (loneGlint && s.cargo[i] === 'glass' ? ECONOMY.glintValue : 1)
  let worst = -1
  s.cargo.forEach((kind, i) => { if (!isStory(kind) && (worst < 0 || worth(i) < worth(worst))) worst = i })
  if (worst < 0) return
  const [kind] = s.cargo.splice(worst, 1)
  if (loneGlint && kind === 'glass') sim.glint = 'none'
  sim.fullNotified = false
  events.push({ type: 'dropped', kind })
}

const LANDER = { x: 0, z: 0 }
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
  const e = D.slopeProbe, parked = throttle === 0 && rover.speed === 0 // brakes on: the slope does not matter
  const gx = parked ? 0 : (groundHeight(rover.x + e, rover.z, s.seed) - groundHeight(rover.x - e, rover.z, s.seed)) / (2 * e)
  const gz = parked ? 0 : (groundHeight(rover.x, rover.z + e, s.seed) - groundHeight(rover.x, rover.z - e, s.seed)) / (2 * e)
  const top = D.topSpeed * sim.speedMul * (broken ? D.brokenMotorSpeed : 1) * (1 - D.cargoSlow * s.cargo.length)
  const shaking = s.quake > 0 && s.quake <= QUAKE.shake && s.effects.anchor <= 0
  const power = D.accel * sim.accelMul * (broken ? D.brokenMotorAccel : 1)
  const drag = power / (top * top)
  const grip = (1 - Math.min(D.slopeSlowMax, Math.hypot(gx, gz) * D.slopeSlow) * sim.suspMul) * (shaking ? QUAKE.grip : 1)
  let v = rover.speed
  v += throttle * power * grip * (throttle < 0 ? D.reverse : 1) * dt
  v -= drag * v * Math.abs(v) * dt
  const stopping = locked || (hold && throttle === 0) || throttle * v < 0
  if (stopping) v = moveToward(v, 0, D.brake * dt)
  else if (throttle === 0) v = moveToward(v, 0, D.coast * dt)
  // Brakes hold a parked rover on any slope
  if (throttle !== 0 || Math.abs(v) > 0.5) v -= (gx * fx + gz * fz) * D.slopePull * sim.suspMul * dt
  // Jets push straight through drag, slopes and a dead motor
  if (s.effects.jets > 0 && !locked && v < TOOL_EFFECTS.jetsSpeed) {
    v = Math.min(TOOL_EFFECTS.jetsSpeed, v + TOOL_EFFECTS.jetsAccel * dt)
  }

  // Gust drift
  const footing = rover.drilling || locked || (hold && s.nearHeart) ? GUST.anchored : Math.abs(v) < 0.5 ? GUST.parked : 1
  const push = s.effects.anchor > 0 ? 0 : s.gust.strength * REGION_RULES[s.region].gust.push * footing * sim.suspMul
  // A quake shoves sideways, back and forth
  const jolt = shaking ? Math.sin(s.quake * 5) * QUAKE.jolt * footing * sim.suspMul : 0
  const follow = 1 - Math.exp(-GUST.response * dt)
  sim.slipX += (Math.sin(s.gust.angle) * push - fz * jolt - sim.slipX) * follow
  sim.slipZ += (-Math.cos(s.gust.angle) * push + fx * jolt - sim.slipZ) * follow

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
  // The lander and the heart are solid; the rover slides around them
  for (const o of s.heart ? [LANDER, s.heart] : [LANDER]) {
    const solid = D.roverRadius + (o === LANDER ? D.landerRadius : HEART.radius)
    const away = dist(rover, o)
    if (away >= solid) continue
    const nx = away > 1e-6 ? (rover.x - o.x) / away : 0, nz = away > 1e-6 ? (rover.z - o.z) / away : -1
    rover.x = o.x + nx * solid; rover.z = o.z + nz * solid
    const into = -(nx * fx + nz * fz) * Math.sign(v)
    if (into > 0) v *= 1 - Math.min(1, into * 8 * dt)
  }
  rover.speed = v
}

function locate(s: SimState) {
  s.nearLander = Math.hypot(s.rover.x, s.rover.z) <= LAUNCH.range
  s.nearCurio = !!s.curio && !s.curio.taken && dist(s.curio, s.rover) <= CURIO_RANGE
  s.nearHeart = !!s.heart && dist(s.heart, s.rover) <= HEART.range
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
  const surge = fleeing(s) ? HEART.surge : { heat: 1, pressure: 1 }
  const cooling = !s.parts.cooler.broken && s.coolant > 0
  if (cooling) s.coolant = Math.max(0, s.coolant - HEAT.coolantUse * dt)
  let heat = HEAT.ambient * sim.heatMul * surge.heat * (cooling ? HEAT.cooledShare : 1)
  if (rover.drilling) heat += HEAT.drilling
  if (s.vents.some((v) => v.mode === 'erupting' && dist(v, rover) <= v.radius)) heat += HEAT.vent
  s.heat = clamp(s.heat + heat * dt, 0, 100)

  const cooked = s.heat >= 100
  let drain = (HULL.drain + HULL.drainGrowth * s.surfaceTime) * (s.parts.seal.broken ? HULL.sealMultiplier : 1) * surge.pressure
  if (cooked) drain += HEAT.cookedDrain
  s.hull = Math.max(0, s.hull - drain * sim.drainMul * dt)

  if (s.heat >= HEAT.critical && !sim.heatCritical) {
    sim.heatCritical = true
    events.push({ type: 'heatCritical' })
  } else if (s.heat < HEAT.criticalReset) sim.heatCritical = false
  if (s.hull <= 0) { lose(s, cooked ? 'cooked' : 'crushed', events); return }
  if (s.hull > HULL.critical * s.maxHull) sim.hullCritical = false // patched with foam
  else if (!sim.hullCritical) {
    sim.hullCritical = true
    events.push({ type: 'hullCritical' })
  }
}

function lose(s: SimState, cause: LossCause, events: GameEvent[]) {
  enter(s, 'lost')
  s.lossCause = cause
  s.launchCharge = 0
  settle(s)
  events.push({ type: 'lost', cause })
  failJob(s, events)
}

function stepAscent(s: SimState, dt: number, events: GameEvent[]) {
  const { craft } = s
  craft.vy += (LAUNCH.climbSpeed - craft.vy) * (1 - Math.exp(-LAUNCH.climbResponse * dt))
  craft.altitude += craft.vy * dt
  if (s.phaseTime < LAUNCH.duration) return
  enter(s, 'escaped')
  events.push({ type: 'escaped' })
}
