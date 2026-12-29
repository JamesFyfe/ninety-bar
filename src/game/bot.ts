// A scripted player, used by the tests to check the rules and the balance. Not part of the game.
// It is deliberately human: it reacts late, drives past things, sees only what the strip shows and fumbles repairs.
import { DRILL, HEAT, HULL } from './config'
import { buildGrid, routeTo } from './ground-grid'
import { dist as far } from './internal'
import { riftPoint } from './placement'
import { isStory } from './regions'
import { createRun, stepRun } from './sim'
import type {
  Deposit, Ending, GameEvent, GameState, Input, Job, Meta, RegionId, SampleKind, ToolId, Vec2,
} from './types'

export interface BotPlan {
  region?: RegionId
  job?: Job | null
  /** what to go for, best first; the nearest of the first kind it can see is chosen */
  want: SampleKind[]
  maxSamples: number
  /** turn for home when hull share falls below this plus `perMetre` for each metre from the lander */
  bail: number
  perMetre: number
  /** also turn for home when the hull is down to this many times what the way back should cost */
  care?: number
  /** go to the heart and answer it like this */
  heart?: Ending
  /** 0..1: how often a repair move is right */
  skill?: number
  /** share of full throttle it averages; people weave, hesitate and look around */
  pace?: number
  /** false = never touches the air brake */
  brakes?: boolean
}
export interface BotRun { state: GameState; events: GameEvent[] }

const STEP = 1 / 60
const SIGHT = 30 // metres at which a find is seen without the strip
export const idleInput = (): Input => ({
  throttle: 0, steer: 0, action: false, repairToggle: false, repairStrike: false, flush: false, drop: false,
  repairKey: null, tool: null, choice: null,
})
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v))
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const HOME: Vec2 = { x: 0, z: 0 }

/** Plays whichever repair is open. Keeps its own reaction clock, so make one per run. */
export function repairHand(roll: () => number, skill = 0.8) {
  let wait = 0.6, good = true, aim = -1, steer = 0
  const next = (delay: number) => { wait = delay; good = roll() < skill; aim = -1 }
  return (s: GameState, input: Input) => {
    const r = s.repair
    if (!r) { wait = 0.6; aim = -1; steer = 0; return }
    wait -= STEP
    if (r.kind === 'timing') {
      const inside = r.needle > r.zoneStart + 0.04 && r.needle < r.zoneEnd - 0.04
      if (wait <= 0 && inside === good) { input.repairStrike = true; next(0.4) }
    } else if (r.kind === 'clamp') {
      if (aim < 0) aim = good ? r.lo + (r.hi - r.lo) * (0.3 + roll() * 0.4) : r.lo * (0.5 + roll() * 0.3)
      if (wait > 0) return
      if (r.pressure < aim) input.action = true
      else next(0.35)
    } else if (r.kind === 'teeth') {
      if (wait > 0) return
      const wrong = r.sequence[r.at] === 'up' ? 'down' : 'up'
      input.repairKey = good ? r.sequence[r.at] : wrong
      wait = 0.5 + roll() * 0.3
      good = roll() < 1 - (1 - skill) * 0.4 // reading arrows is the easy part
    } else {
      // Bleed and tune: look a few times a second, push toward the goal
      if (wait <= 0) {
        wait = 0.12 + roll() * 0.12
        const off = r.kind === 'bleed' ? r.band - r.bubble : r.target - r.dial
        steer = Math.abs(off) < (r.kind === 'bleed' ? 0.05 : 0.025) ? 0 : clamp1(off * (r.kind === 'bleed' ? 8 : 9))
      }
      input.steer = steer
    }
  }
}

export interface Player {
  /** what to press for the next step */
  decide: () => Input
  /** tell it what just happened */
  react: (e: GameEvent) => void
}

/** A player for one run, given the live state. Call decide once per simulation step. */
export function makePlayer(state: GameState, plan: BotPlan, seed: number): Player {
  const { region } = state, job = state.job?.job ?? null
  // The bot's own dice, separate from the run's
  let dice = (Math.abs(seed) * 48271 + 11) % 2147483647
  const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  const hand = repairHand(roll, plan.skill)
  const grid = buildGrid(state.seed)
  const routes = new Map<string, (from: Vec2) => Vec2>()
  const route = (key: string, goal: Vec2) => {
    let r = routes.get(key)
    if (!r) routes.set(key, r = routeTo(grid, goal, state.vents))
    return r(state.rover)
  }
  const explorePoints: Vec2[] = Array.from({ length: 5 }, () => {
    if (region === 'rift') return riftPoint(30 + roll() * 70, 0, state.seed)
    const a = roll() * Math.PI * 2, d = 45 + roll() * 45
    return { x: Math.cos(a) * d, z: Math.sin(a) * d }
  })
  let think = 0 // reaction delay left
  let goingHome = false
  let target: Deposit | undefined
  let explore = 0
  let stuck = 0, backing = 0
  let noticed = -1, noticedFor = 0
  let pondering = 1.5 + roll() * 2
  const judgement = 0.55 + roll() * 0.8 // how well this player reads the way back

  const use = (s: GameState, input: Input, id: ToolId) => {
    const slot = s.tools.findIndex((t) => t.id === id && t.uses !== 0 && t.cooldown <= 0)
    if (slot === 0 || slot === 1) input.tool = slot
    return slot >= 0
  }
  const seen = (s: GameState, d: Deposit) =>
    isStory(d.kind) || far(d, s.rover) < Math.max(SIGHT, s.scanRange)

  function surface(s: GameState, input: Input) {
    const r = s.rover, home = Math.hypot(r.x, r.z)
    const fled = s.heart?.stage === 'answer' || s.heart?.stage === 'silence'
    const heartOpen = plan.heart && s.heart && !fled
    think -= STEP
    const hotLimit = job?.kind === 'cool' ? job.target - 12 : 78
    input.flush = s.heat > hotLimit && s.coolant >= HEAT.flushCost

    // Tools
    if (s.maxHull - s.hull > 32 && s.hull < s.maxHull * 0.6) use(s, input, 'foam')
    if (!s.effects.flare && s.surfaceTime > 1.5) use(s, input, 'flare')
    if (s.cargo.some(isStory) || (s.cargo.length >= s.cargoMax && !goingHome)) use(s, input, 'kite')
    if (s.gust.warning || s.quake > 0 || s.bolts.some((b) => far(b, r) < b.radius + 1)) use(s, input, 'anchor')

    // Is it time to go?
    const drain = (HULL.drain + HULL.drainGrowth * s.surfaceTime) * (state as unknown as { sim: { drainMul: number } }).sim.drainMul
    const wayBack = (home / 5.5 + 6) * drain * 1.15
    const samples = s.cargo.length + s.banked.length
    if (s.hull / s.maxHull < plan.bail + plan.perMetre * home || s.cargo.length >= Math.min(plan.maxSamples, s.cargoMax)
      || (plan.care && s.hull < plan.care * judgement * wayBack + 4)
      || (plan.care && s.heat > 72 && s.coolant < HEAT.flushCost)
      || (job?.kind === 'fast' && samples > 0 && s.surfaceTime > job.target - home / 5 - 8)
      || (job?.kind === 'cool' && samples > 0 && s.coolant < HEAT.flushCost && s.heat > job.target - 15)) goingHome = true
    if (fled) goingHome = true

    const p = s.parts
    const urgent = p.seal.broken || p.cooler.broken || (p.motor.broken && home > 25)
      || (p.drill.broken && !goingHome && !heartOpen) || (p.antenna.broken && !goingHome && !target && !heartOpen)
    if (s.repair) { hand(s, input); return }
    hand(s, input)

    // Get out from under lightning, a little late
    const bolt = s.bolts.find((b) => b.mode === 'warning' && far(b, r) < b.radius + 1.2)
    if (bolt && bolt.id !== noticed) { noticed = bolt.id; noticedFor = 0 }
    if (bolt && (noticedFor += STEP) > 0.35) {
      const ahead = Math.cos(wrap(Math.atan2(bolt.x - r.x, -(bolt.z - r.z)) - r.heading)) * far(bolt, r)
      input.throttle = ahead > 1.2 && r.speed < 3 ? -1 : 1
      return
    }
    if (urgent && !(goingHome && home < 25)) {
      // Not on top of a vent; stop, then open the panel
      if (s.vents.some((v) => far(v, r) < v.radius + 1)) input.throttle = 0.8
      else if (Math.abs(r.speed) > 1) input.throttle = -Math.sign(r.speed)
      else if (think <= 0) { input.repairToggle = true; think = 0.4 }
      return
    }
    if (think > 0) return
    if (s.nearCurio) { input.action = true; return }
    if (goingHome && s.nearLander) { input.action = true; return }
    if (heartOpen && !goingHome && s.nearHeart) {
      if (s.heart!.stage === 'waiting') {
        pondering -= STEP
        if (pondering <= 0) { input.choice = plan.heart!; think = 0.8 }
      } else input.action = true
      return
    }

    // Where to?
    let to: Vec2 = HOME, key = 'home'
    if (goingHome) target = undefined
    else if (heartOpen) { to = s.heart!; key = 'heart' }
    else {
      const glint = s.deposits.find((d) => d.expires !== null && !d.taken && seen(s, d) && far(d, r) < 45 && d.expires > far(d, r) / 6)
      if (glint && target && !isStory(target.kind)) target = glint
      if (!target || target.taken) target = choose(s, plan.want, seen)
      if (target) { to = target; key = `d${target.id}` }
      else if (explore < explorePoints.length) {
        to = explorePoints[explore]; key = `e${explore}`
        if (far(to, r) < 9) explore++
      } else goingHome = true
    }
    // A curio close to the way is too tempting
    if (s.curio && !s.curio.taken && far(s.curio, r) < 16 && !fled) { to = s.curio; key = 'curio' }
    const d = far(to, r)
    if (target && to === target && d < DRILL.range * 0.75) { input.action = true; return }

    const at = d < 8 ? to : route(key, to)
    let turn = wrap(Math.atan2(at.x - r.x, -(at.z - r.z)) - r.heading)
    let pace = key === 'home' ? 1 : Math.max(0.25, Math.min(1, d / 9))
    // Wait for a live vent, or swing round it
    for (const v of s.vents) {
      const gap = far(v, r) - v.radius
      if (v.mode === 'quiet' || gap > 9 || far(v, to) < v.radius) continue
      const side = wrap(Math.atan2(v.x - r.x, -(v.z - r.z)) - r.heading)
      if (gap < 0) { pace = 1; turn = Math.abs(side) > 1.6 ? 0 : side > 0 ? -1.2 : 1.2 }
      else if (Math.abs(side) < 0.9) turn = side > 0 ? side - 1.3 : side + 1.3
    }
    // Wedged against a slope: back off and come at it from the side
    stuck = Math.abs(r.speed) < 0.7 ? stuck + STEP : 0
    if (stuck > 1.6) { backing = 1; stuck = 0 }
    if (backing > 0) { backing -= STEP; input.throttle = -1; input.steer = 0.7; return }
    input.steer = clamp1(turn * 2)
    input.throttle = Math.abs(turn) > 1.2 ? 0.1 : pace * (plan.pace ?? 0.7)
    if (d > 28 && Math.abs(turn) < 0.12 && !s.vents.some((v) => v.mode !== 'quiet' && far(v, r) < 30)) use(s, input, 'jets')
  }

  return {
    decide() {
      const s = state, input = idleInput()
      if (s.phase === 'descent') {
        input.action = plan.brakes !== false && s.craft.altitude < 62
        input.steer = clamp1(-s.craft.x / 6)
        input.throttle = clamp1(s.craft.z / 6)
      } else if (s.phase === 'surface') surface(s, input)
      return input
    },
    react(e) {
      if (e.type === 'landed') think = 1.2
      if (e.type === 'sample' || e.type === 'partBroke' || e.type === 'repaired') think = Math.max(think, 0.8)
    },
  }
}

export function playRun(seed: number, meta: Meta, plan: BotPlan): BotRun {
  const state = createRun(seed, meta, { region: plan.region ?? 'plains', job: plan.job ?? null })
  const events: GameEvent[] = []
  const player = makePlayer(state, plan, seed)
  for (let i = 0; i < 60 * 600 && state.phase !== 'escaped' && state.phase !== 'lost'; i++) {
    for (const e of stepRun(state, player.decide(), STEP)) {
      events.push(e)
      player.react(e)
    }
  }
  return { state, events }
}

function choose(s: GameState, want: SampleKind[], seen: (s: GameState, d: Deposit) => boolean): Deposit | undefined {
  for (const kind of want) {
    let best: Deposit | undefined, near = Infinity
    for (const d of s.deposits) {
      if (d.taken || d.kind !== kind || !seen(s, d)) continue
      const r = far(d, s.rover)
      if (r < near) { near = r; best = d }
    }
    if (best) return best
  }
  return undefined
}
