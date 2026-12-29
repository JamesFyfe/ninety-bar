import { describe, expect, it } from 'vitest'
import { LIGHTNING, TOOL_EFFECTS } from './config'
import { newMeta } from './meta'
import { steepness } from './placement'
import { REGIONS } from './regions'
import { STEP, calm, hyp, land, run, sim, start, tap, types } from './testkit'
import type { GameEvent, GameState } from './types'

const heal = (s: GameState) => { s.hull = s.maxHull; s.heat = 20 }

describe('lightning', () => {
  it('strikes only in the Highlands, after 1.6 s of warning, and spares the lander', () => {
    for (const region of REGIONS) {
      let bolts = 0
      for (let seed = 0; seed < 40; seed++) {
        const s = start(seed, newMeta(), region)
        land(s)
        const warned = new Map<number, number>()
        for (let i = 0; i < 60 / STEP; i++) {
          heal(s)
          for (const e of tap(s, { throttle: 0.6, steer: 0.1 })) {
            if (e.type === 'boltWarning') { warned.set(e.id, s.surfaceTime); bolts++; expect(hyp(s.bolts.at(-1)!)).toBeGreaterThan(LIGHTNING.radius + 4) }
            if (e.type === 'bolt') expect(s.surfaceTime - warned.get(e.id)!).toBeCloseTo(LIGHTNING.warning, 1)
          }
        }
      }
      if (region === 'highlands') expect(bolts).toBeGreaterThan(200)
      else expect(bolts).toBe(0)
    }
  })
  const under = () => {
    const s = calm({ region: 'highlands' })
    s.bolts = [{ id: 9, x: s.rover.x, z: s.rover.z, radius: LIGHTNING.radius, mode: 'warning', timer: 0.05 }]
    return s
  }
  it('costs heat and hull when it hits, half when anchored, nothing outside the circle', () => {
    const cost = (prepare: (s: GameState) => void) => {
      const s = under()
      prepare(s)
      const { heat, hull } = s
      const events = run(s, 0.1)
      return { heat: s.heat - heat, hull: hull - s.hull, hit: events.some((e) => e.type === 'bolt' && e.hit), s }
    }
    const full = cost(() => {}), half = cost((s) => { s.effects.anchor = 5 }), clear = cost((s) => { s.bolts[0].x += 6 })
    expect([full.hit, half.hit, clear.hit]).toEqual([true, true, false])
    expect(full.heat).toBeCloseTo(LIGHTNING.heat, 0)
    expect(full.hull).toBeCloseTo(LIGHTNING.hull, 0)
    expect(half.hull).toBeCloseTo(LIGHTNING.hull * TOOL_EFFECTS.anchorLightning, 0)
    expect(clear.hull).toBeLessThan(0.5)
    expect(full.s.bolts).toMatchObject([{ mode: 'strike' }])
    run(full.s, LIGHTNING.strike + 0.05)
    expect(full.s.bolts).toEqual([])
  })
  it('sometimes breaks a part, but never against the breakdown rules', () => {
    let broke = 0
    for (let k = 0; k < 200; k++) {
      const s = under()
      sim(s).rng = k
      s.surfaceTime = k % 2 ? 30 : 5
      const events = types(run(s, 0.1))
      if (events.includes('partBroke')) { broke++; expect(k % 2).toBe(1) }
    }
    expect(broke).toBeGreaterThan(15)
    expect(broke).toBeLessThan(60)
  })
  it('always leaves a parked stock rover time to drive out, forward or back', () => {
    let tried = 0
    for (let seed = 0; seed < 400; seed++) {
      const strike = (throttle: number) => {
        const s = calm({ seed, region: 'highlands' })
        s.rover.x = 40; s.rover.z = 20
        if (steepness(40, 20, s.seed) > 0.25) return null
        sim(s).boltTimer = 0
        const events: GameEvent[] = tap(s)
        if (!types(events).includes('boltWarning')) return null
        events.push(...run(s, 0.35)) // somebody has to notice it
        events.push(...run(s, 1.4, { throttle }))
        return events.some((e) => e.type === 'bolt' && e.hit)
      }
      const forward = strike(1), back = strike(-1)
      if (forward === null || back === null) continue
      tried++
      expect(forward && back, `seed ${seed}`).toBe(false)
    }
    expect(tried).toBeGreaterThan(60)
  })
})

