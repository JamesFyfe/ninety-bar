import { describe, expect, it } from 'vitest'
import { DRILL, ECONOMY, GLINT, HEART, QUAKE, REGION_RULES, VENTS } from './config'
import { finishRun, newMeta, rackValue } from './meta'
import { steepness } from './placement'
import { REGIONS } from './regions'
import { calm, goHome, goTo, hyp, launch, run, sim, start, tap, types } from './testkit'
import type { GameState } from './types'

const vent = (x: number, z: number, id = 0) => ({ id, x, z, radius: 4, mode: 'quiet' as const, timer: 1000 })
const heal = (s: GameState) => { s.hull = s.maxHull; s.heat = 20 }

describe('gusts', () => {
  it('blow harder and more often in the dunes', () => {
    const count = (region: 'plains' | 'dunes') => {
      const s = calm({ region })
      sim(s).gustTimer = 0.1
      let peak = 0
      const events = run(s, 300, {}, () => { heal(s); peak = Math.max(peak, s.gust.strength) })
      return { gusts: types(events).filter((t) => t === 'gust').length, peak }
    }
    const plains = count('plains'), dunes = count('dunes')
    expect(dunes.gusts).toBeGreaterThan(plains.gusts * 1.3)
    expect(REGION_RULES.dunes.gust.push).toBeGreaterThan(REGION_RULES.plains.gust.push)
  })
})

describe('glint', () => {
  const withGlint = (seed: number, region = REGIONS[0]) => {
    const s = calm({ seed, region })
    sim(s).glintAt = 0
    const events = tap(s)
    return { s, events, glint: s.deposits.find((d) => d.expires !== null) }
  }
  it('uncovers glass 25 to 60 m away on good ground, in every region', () => {
    for (const region of REGIONS) {
      let found = 0
      for (let seed = 0; seed < 60; seed++) {
        const { s, events, glint } = withGlint(seed, region)
        if (!glint) continue
        found++
        expect(events).toEqual([{ type: 'glint', depositId: glint.id }])
        expect(glint.kind).toBe('glass')
        expect(s.deposits[glint.id]).toBe(glint)
        expect(hyp(glint, s.rover)).toBeGreaterThan(GLINT.range[0] - 0.5)
        expect(hyp(glint, s.rover)).toBeLessThan(GLINT.range[1] + 0.5)
        expect(steepness(glint.x, glint.z, s.seed)).toBeLessThan(0.51)
      }
      expect(found).toBeGreaterThan(55)
    }
  })
  it('cools after 25 s, but not under the drill', () => {
    const { s, glint } = withGlint(1)
    expect(types(run(s, GLINT.life - 0.5))).not.toContain('glintGone')
    goTo(s, glint!)
    expect(types(run(s, DRILL.time.glass + 0.2, { action: true }))).toContain('sample')
    expect(types(run(s, 5))).not.toContain('glintGone')
    const other = withGlint(2)
    const events = run(other.s, GLINT.life + 0.2)
    expect(events.filter((e) => e.type === 'glintGone')).toEqual([{ type: 'glintGone', depositId: other.glint!.id }])
    expect(other.glint!.taken).toBe(true)
  })
  it('pays three times the price, wherever it ends up', () => {
    const glass = ECONOMY.sampleValue.glass
    const aboard = () => {
      const { s, glint } = withGlint(1)
      goTo(s, glint!)
      run(s, DRILL.time.glass + 0.2, { action: true })
      expect(s.cargo).toEqual(['glass'])
      expect(rackValue(s)).toBe(glass * 3)
      return s
    }
    const home = aboard()
    home.phase = 'escaped'
    expect(finishRun(newMeta(), home).result.credits).toBe(glass * 3)
    // Plain glass is dropped first, and even basalt before that
    const s = aboard()
    s.cargo.push('glass', 'basalt')
    tap(s, { drop: true })
    expect(s.cargo).toEqual(['glass', 'glass'])
    tap(s, { drop: true })
    expect(rackValue(s)).toBe(glass * 3)
    tap(s, { drop: true })
    expect(rackValue(s)).toBe(0)
    s.cargo.push('glass')
    expect(rackValue(s)).toBe(glass)
  })
})

describe('quake', () => {
  const quaking = () => {
    const s = calm()
    s.vents = [vent(30, 0), vent(40, 0, 1), vent(50, 0, 2), vent(60, 0, 3), vent(-100, 0, 4), vent(-110, 0, 5)]
    sim(s).quakeAt = 0
    return s
  }
  it('rumbles for a second, then the nearest vents go early, with their usual warning', () => {
    const s = quaking()
    expect(types(tap(s))).toEqual(['quake'])
    expect(s.quake).toBe(QUAKE.rumble + QUAKE.shake)
    run(s, QUAKE.rumble - 0.1)
    expect(s.vents.every((v) => v.mode === 'quiet')).toBe(true)
    run(s, 1.2)
    expect(s.vents.map((v) => v.mode)).toEqual([...Array(QUAKE.vents).fill('warning'), 'quiet', 'quiet'])
    const events = run(s, VENTS.warning + 0.5)
    expect(types(events).filter((t) => t === 'eruption')).toHaveLength(QUAKE.vents)
    expect(s.quake).toBe(0)
  })
  it('shoves a moving rover unless it is anchored', () => {
    const drift = (anchor: boolean) => {
      const s = quaking()
      s.vents = []
      if (anchor) s.effects.anchor = 5
      run(s, 1.2)
      let widest = 0
      run(s, 1.5, { throttle: 1 }, () => { widest = Math.max(widest, Math.abs(s.rover.x)) })
      return widest
    }
    expect(drift(false)).toBeGreaterThan(0.2)
    expect(drift(true)).toBeLessThan(0.01)
  })
})

describe('the heart', () => {
  const opened = () => {
    const s = calm({ region: 'rift' })
    goTo(s, { x: s.heart!.x + 5, z: s.heart!.z })
    expect(s.nearHeart).toBe(true)
    return s
  }
  it('opens after 6 s of ACTION, keeps partial progress, and then waits', () => {
    const s = opened()
    run(s, HEART.open / 2, { action: true })
    run(s, 1)
    expect(s.heart).toMatchObject({ stage: 'sealed' })
    expect(s.heart!.progress).toBeCloseTo(0.5, 1)
    expect(tap(s, { choice: 'answer' })).toEqual([]) // too early
    expect(types(run(s, HEART.open / 2 + 0.2, { action: true }))).toEqual(['heartOpen'])
    expect(s.heart!.stage).toBe('waiting')
    const before = s.surfaceTime
    run(s, 2, { action: true })
    expect(s.heart!.stage).toBe('waiting')
    expect(s.surfaceTime).toBeGreaterThan(before + 1.9)
  })
  it('takes one choice, only from close by, and then the canyon comes apart', () => {
    const rates = (['answer', 'silence', null] as const).map((choice) => {
      const s = opened()
      s.heart!.stage = 'waiting'
      s.vents = Array.from({ length: 8 }, (_, id) => ({ ...vent(-60, -60 + id * 12, id), timer: 6 + id }))
      if (choice) {
        const at = { ...s.rover }
        s.rover.x += 40; tap(s)
        expect(tap(s, { choice })).toEqual([])
        goTo(s, at)
        expect(tap(s, { choice })).toEqual([{ type: 'choice', choice }])
        expect(tap(s, { choice: 'answer' })).toEqual([])
        expect(s.heart!.stage).toBe(choice)
      }
      const hull = s.hull
      run(s, 1)
      const drain = hull - s.hull
      const seen = types(run(s, 40, {}, () => heal(s)))
      return { quakes: seen.filter((t) => t === 'quake').length, eruptions: seen.filter((t) => t === 'eruption').length, drain }
    })
    for (const flight of rates.slice(0, 2)) {
      expect(flight.quakes).toBeGreaterThanOrEqual(4)
      expect(flight.eruptions).toBeGreaterThan(rates[2].eruptions * 1.4)
      expect(flight.drain).toBeGreaterThan(rates[2].drain * 2)
    }
    expect(rates[2].quakes).toBe(0)
  })
  it('ends the story on escape only; dying seals it again', () => {
    const answered = () => { const s = opened(); s.heart!.stage = 'waiting'; tap(s, { choice: 'silence' }); return s }
    const home = answered()
    launch(home)
    run(home, 6)
    expect(home.phase).toBe('escaped')
    const { meta, result } = finishRun(newMeta(), home)
    expect([meta.ending, result.ending]).toEqual(['silence', 'silence'])
    expect(start(4, meta, 'rift').heart).toBeNull()

    const dead = answered()
    dead.hull = 0.01
    run(dead, 0.1)
    const lost = finishRun(newMeta(), dead)
    expect([lost.meta.ending, lost.result.ending]).toEqual([null, null])
    expect(start(4, lost.meta, 'rift').heart?.stage).toBe('sealed')
  })
  it('is solid', () => {
    const s = opened()
    s.rover.heading = -Math.PI / 2
    run(s, 4, { throttle: 1 }, () => expect(hyp(s.rover, s.heart!)).toBeGreaterThanOrEqual(HEART.radius + 1.2 - 1e-6))
  })
  it('a launch beside the lander still works with nothing chosen', () => {
    const s = opened()
    s.heart!.stage = 'waiting'
    goHome(s)
    expect(types(launch(s))).toContain('launch')
    run(s, 6)
    expect(finishRun(newMeta(), s).meta.ending).toBeNull()
  })
})
