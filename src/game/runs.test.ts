// Whole runs: determinism, breakdown rules, and nothing ever leaves its range.
import { describe, expect, it } from 'vitest'
import { idleInput, playRun } from './bot'
import { farmPlan, storyPlan } from './campaign'
import { BREAKS } from './config'
import { newMeta } from './meta'
import { REGIONS } from './regions'
import { stepRun } from './sim'
import { STEP, land, run, start, tap } from './testkit'
import type { Dir, GameState, Meta, ToolId } from './types'

const TOOLS: ToolId[] = ['foam', 'jets', 'flare', 'anchor', 'kite']
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const kitted = (seed: number): Meta => ({
  ...newMeta(), tools: TOOLS, loadout: [TOOLS[seed % 5], TOOLS[(seed + 1 + seed % 3) % 5]].filter((t, i, a) => a.indexOf(t) === i),
})

describe('whole runs', () => {
  it.each(REGIONS)('%s: deterministic, and survive cloning', (region) => {
    const plan = storyPlan(region)
    expect(playRun(42, kitted(1), plan)).toEqual(playRun(42, kitted(1), plan))
    expect(playRun(42, newMeta(), farmPlan(region)).events).not.toEqual(playRun(43, newMeta(), farmPlan(region)).events)
    const a = start(9, kitted(2), region)
    land(a)
    run(a, 15, { throttle: 0.5, steer: 0.2 })
    const b = JSON.parse(JSON.stringify(a)) as GameState
    expect(run(b, 40, { throttle: 0.3, tool: 1 })).toEqual(run(a, 40, { throttle: 0.3, tool: 1 }))
    expect(b).toEqual(a)
  })
  it('never break two parts within 8 s, nor any in the first 12 s, lightning included', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = start(seed, newMeta(), REGIONS[seed % 4])
      land(s, seed % 3 !== 0)
      s.heat = 90 // worst case for wear
      let last = -Infinity
      while (s.phase === 'surface') {
        for (const e of tap(s)) {
          if (e.type !== 'partBroke') continue
          expect(s.surfaceTime).toBeGreaterThanOrEqual(BREAKS.graceTime)
          expect(s.surfaceTime - last).toBeGreaterThanOrEqual(BREAKS.minGap)
          last = s.surfaceTime
        }
      }
    }
  })
  it('stay finite and in range under random input', () => {
    const unit = (v: number) => v >= 0 && v <= 1
    for (let seed = 1; seed <= 200; seed++) {
      let dice = seed
      const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647
      const region = REGIONS[seed % 4]
      const s = start(seed, kitted(seed), region, {
        id: 'x', kind: (['fast', 'cool', 'steady', 'scout', 'bring'] as const)[seed % 5], region, target: 2, reward: 5, sample: 'glass',
      })
      let input = idleInput(), finals = 0, news = 0
      for (let i = 0; i < 60 * 150; i++) {
        if (i % 20 === 0) {
          input = { ...idleInput(), throttle: roll() * 3 - 1, steer: roll() * 2 - 1, action: roll() < 0.4 }
          if (seed % 10 === 0) input.throttle = input.steer = NaN
        }
        if (s.phase === 'surface' && i % 1200 === 0) { // jump about, so the heart and far finds get their turn
          const to = s.heart && roll() < 0.6 ? s.heart : s.deposits[Math.floor(roll() * s.deposits.length)]
          s.rover.x = to.x + 5; s.rover.z = to.z
        }
        input.repairToggle = roll() < 0.01
        input.repairStrike = roll() < 0.05
        input.repairKey = roll() < 0.05 ? DIRS[Math.floor(roll() * 4)] : null
        input.flush = roll() < 0.003
        input.drop = roll() < 0.002
        input.tool = roll() < 0.004 ? 0 : roll() < 0.004 ? 1 : null
        input.choice = roll() < 0.01 ? 'answer' : null
        const events = stepRun(s, input, roll() < 0.01 ? 0.1 : STEP)
        finals += events.filter((e) => e.type === 'lost' || e.type === 'escaped').length
        news += events.filter((e) => e.type === 'jobFailed').length
        const { rover, craft, gust, repair: r } = s
        const ok = [
          rover.x, rover.z, rover.heading, rover.speed, craft.x, craft.z, craft.altitude, craft.vy, gust.angle, s.phaseTime,
        ].every(Number.isFinite)
          && s.heat >= 0 && s.heat <= 100 && s.hull >= 0 && s.hull <= s.maxHull
          && s.coolant >= 0 && s.coolant <= s.maxCoolant && s.cargo.length <= s.cargoMax
          && unit(gust.strength) && unit(s.launchCharge) && s.quake >= 0 && s.scanRange >= 0
          && Math.abs(rover.speed) < 22 && craft.altitude >= 0
          && s.deposits.every((d) => unit(d.progress)) && (!s.heart || unit(s.heart.progress))
          && s.tools.every((t) => t.cooldown >= 0 && (t.uses === null || t.uses >= 0)) && s.bolts.length <= 3
          && (!r || (r.kind === 'timing' ? unit(r.needle) && r.zoneStart >= 0 && r.zoneEnd <= 1 + 1e-9
            : r.kind === 'clamp' ? unit(r.pressure) && r.lo > 0 && r.hi < 1
              : r.kind === 'bleed' ? unit(r.bubble) && unit(r.progress) && r.band - r.halfWidth > 0 && r.band + r.halfWidth < 1
                : r.kind === 'teeth' ? r.at < r.sequence.length && r.timeLeft > 0 && r.timeLeft <= r.timeMax
                  : unit(r.dial) && unit(r.match) && unit(r.progress)))
        if (!ok) throw new Error(`seed ${seed}, step ${i}: ${JSON.stringify(s)}`)
      }
      expect(finals).toBe(1)
      expect(news).toBeLessThanOrEqual(1)
    }
  }, 60_000)
})
