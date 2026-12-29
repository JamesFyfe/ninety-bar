// A scripted player, used by the tests to check the rules and the balance. Not part of the game.
// It is deliberately human: it reacts late, drives past things and misses some repair strikes.
import { DRILL } from './config'
import { createRun, stepRun } from './sim'
import type { Deposit, GameEvent, GameState, Input, Meta, SampleKind } from './types'

export interface BotPlan {
  /** what to go for, best first; the nearest of the first kind available is chosen */
  want: SampleKind[]
  maxSamples: number
  /** turn for home when hull share falls below this plus `perMetre` for each metre from the lander */
  bail: number
  perMetre: number
  /** chance that a strike is well timed */
  strikeSkill?: number
  /** share of full throttle it averages; people weave, hesitate and look around */
  pace?: number
  /** false = never touches the air brake */
  brakes?: boolean
}
export interface BotRun { state: GameState; events: GameEvent[] }

const STEP = 1 / 60
export const idleInput = (): Input => ({
  throttle: 0, steer: 0, action: false, repairToggle: false, repairStrike: false, flush: false, drop: false,
  repairKey: null, tool: null, choice: null,
})

export function playRun(seed: number, meta: Meta, plan: BotPlan): BotRun {
  const state = createRun(seed, meta, { region: 'plains', job: null })
  const events: GameEvent[] = []
  // The bot's own dice, separate from the run's
  let dice = (seed * 48271 + 11) % 2147483647
  const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647
  let think = 0 // reaction delay left
  let goingHome = false
  let target: Deposit | undefined
  let willHit = true

  for (let i = 0; i < 60 * 600; i++) {
    const s = state
    if (s.phase === 'escaped' || s.phase === 'lost') break
    const input = idleInput()
    if (s.phase === 'descent') {
      input.action = plan.brakes !== false && s.craft.altitude < 62
      input.steer = Math.max(-1, Math.min(1, -s.craft.x / 6))
      input.throttle = Math.max(-1, Math.min(1, s.craft.z / 6))
    } else if (s.phase === 'surface') {
      const r = s.rover
      const home = Math.hypot(r.x, r.z)
      think -= STEP
      input.flush = s.heat > 82 && s.coolant >= 25
      if (s.hull / s.maxHull < plan.bail + plan.perMetre * home || s.cargo.length >= Math.min(plan.maxSamples, s.cargoMax)) {
        goingHome = true
      }
      const p = s.parts
      const urgent = p.seal.broken || p.cooler.broken || (p.motor.broken && home > 25) || (p.drill.broken && !goingHome)
      if (s.repair?.kind === 'timing') {
        const { needle, zoneStart, zoneEnd } = s.repair
        const inside = needle > zoneStart + 0.05 && needle < zoneEnd - 0.05
        if (think <= 0 && inside === willHit) {
          input.repairStrike = true
          think = 0.5
          willHit = roll() < (plan.strikeSkill ?? 0.7)
        }
      } else if (urgent && !(goingHome && home < 25)) {
        // Stop, then open the panel
        if (Math.abs(r.speed) > 1) input.throttle = -Math.sign(r.speed)
        else if (think <= 0) { input.repairToggle = true; think = 0.5 }
      } else if (goingHome && s.nearLander) {
        input.action = think <= 0
      } else if (think <= 0) {
        if (goingHome) target = undefined
        else if (!target || target.taken) target = choose(s, plan.want)
        if (!goingHome && !target) goingHome = true
        const to = target ?? { x: 0, z: 0 }
        const d = Math.hypot(to.x - r.x, to.z - r.z)
        if (target && d < DRILL.range * 0.75) {
          input.action = true
        } else {
          let turn = Math.atan2(to.x - r.x, -(to.z - r.z)) - r.heading
          turn = Math.atan2(Math.sin(turn), Math.cos(turn))
          input.steer = Math.max(-1, Math.min(1, turn * 2))
          const pace = target ? Math.min(1, d / 9) : 1
          input.throttle = Math.abs(turn) > 1.2 ? 0.1 : Math.max(0.25, pace) * (plan.pace ?? 0.75)
        }
      }
    }
    for (const e of stepRun(state, input, STEP)) {
      events.push(e)
      if (e.type === 'landed') think = 1.2
      if (e.type === 'sample' || e.type === 'partBroke' || e.type === 'repaired') think = Math.max(think, 1)
    }
  }
  return { state, events }
}

function choose(s: GameState, want: SampleKind[]): Deposit | undefined {
  for (const kind of want) {
    let best: Deposit | undefined, near = Infinity
    for (const d of s.deposits) {
      if (d.taken || d.kind !== kind) continue
      const r = Math.hypot(d.x - s.rover.x, d.z - s.rover.z)
      if (r < near) { near = r; best = d }
    }
    if (best) return best
  }
  return undefined
}
