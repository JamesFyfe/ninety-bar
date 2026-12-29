import { describe, expect, it } from 'vitest'
import { land, run, start, types } from './testkit'
import type { GameState } from './types'

const heal = (s: GameState) => { s.hull = s.maxHull; s.heat = 20 }

describe('rare events', () => {
  it('glints and quakes come at most once in an ordinary run, and only in some', () => {
    let glints = 0, quakes = 0
    for (let seed = 0; seed < 200; seed++) {
      const s = start(seed)
      land(s)
      const seen = types(run(s, 120, {}, () => heal(s)))
      const g = seen.filter((t) => t === 'glint').length, q = seen.filter((t) => t === 'quake').length
      expect(g).toBeLessThanOrEqual(1)
      expect(q).toBeLessThanOrEqual(1)
      glints += g; quakes += q
    }
    for (const n of [glints, quakes]) { expect(n).toBeGreaterThan(40); expect(n).toBeLessThan(130) }
  }, 60_000)
})
