import { describe, expect, it } from 'vitest'
import { idleInput, repairHand } from './bot'
import { REPAIR } from './config'
import { STEP, calm, find, goHome, goTo, run, sim, tap, types } from './testkit'
import type { GameEvent, GameState, PartId, Repair } from './types'

type Kind = Repair['kind']
const PARTS: [PartId, Kind][] = [['seal', 'clamp'], ['cooler', 'bleed'], ['motor', 'timing'], ['drill', 'teeth'], ['antenna', 'tune']]

/** A calm run with one broken part and its panel open. */
function open<K extends Kind>(part: PartId, rng = 1) {
  const s = calm()
  sim(s).rng = rng
  s.parts[part].broken = true
  tap(s, { repairToggle: true })
  return { s, r: s.repair as Extract<Repair, { kind: K }> }
}
const damage = (s: GameState, act: () => GameEvent[]) => { const before = s.hull; const events = act(); return { events, lost: before - s.hull } }

describe('every repair', () => {
  it('has its own game, most urgent part first', () => {
    const s = calm()
    for (const [part] of PARTS) s.parts[part].broken = true
    for (const [part, kind] of PARTS) {
      tap(s, { repairToggle: true })
      expect(s.repair).toMatchObject({ part, kind })
      tap(s, { repairToggle: true })
      expect(s.repair).toBeNull()
      s.parts[part].broken = false
    }
  })
  it.each(PARTS)('%s takes a competent player 3 to 6 s, with steps forward on the way', (part) => {
    const times: number[] = []
    for (let k = 1; k <= 200; k++) {
      const { s } = open(part, k * 7)
      let dice = k
      const hand = repairHand(() => (dice = (dice * 48271) % 2147483647) / 2147483647, 0.9)
      const events: GameEvent[] = []
      let n = 0
      for (; s.repair && n < 1800; n++) {
        const input = idleInput()
        hand(s, input)
        events.push(...tap(s, input))
      }
      expect(s.parts[part].broken).toBe(false)
      expect(events.at(-1)).toEqual({ type: 'repaired', part })
      expect(events.filter((e) => e.type === 'repairHit').length).toBeGreaterThanOrEqual(3)
      times.push(n * STEP)
    }
    times.sort((a, b) => a - b)
    expect(times[100]).toBeGreaterThan(2.9)
    expect(times[100]).toBeLessThan(6)
    expect(times[180]).toBeLessThan(8)
  })
  it('needs something broken and a slow rover, and locks driving', () => {
    const s = calm()
    tap(s, { repairToggle: true })
    expect(s.repair).toBeNull()
    s.parts.seal.broken = true
    s.rover.speed = 5
    tap(s, { repairToggle: true })
    expect(s.repair).toBeNull()
    s.rover.speed = 0
    tap(s, { repairToggle: true })
    const heading = s.rover.heading
    run(s, 2, { throttle: 1, steer: 1 })
    expect(s.rover.speed).toBe(0)
    expect(s.rover.heading).toBeCloseTo(heading, 5)
  })
  it('loses its progress when left', () => {
    const { s } = open<'teeth'>('drill')
    tap(s, { repairKey: (s.repair as Extract<Repair, { kind: 'teeth' }>).sequence[0] })
    tap(s, { repairToggle: true })
    tap(s, { repairToggle: true })
    expect(s.repair).toMatchObject({ kind: 'teeth', at: 0 })
  })
  it.each(PARTS)('%s: ACTION held through it never drills or launches until released', (part) => {
    for (const place of ['deposit', 'lander'] as const) {
      const s = calm()
      if (place === 'deposit') goTo(s, find(s, 'basalt'))
      else goHome(s)
      s.parts[part].broken = true
      tap(s, { repairToggle: true, action: true })
      run(s, 0.2, { action: true })
      tap(s, { repairToggle: true, action: true }) // leave with the key still down
      expect(s.repair).toBeNull()
      s.parts[part].broken = false
      run(s, 1, { action: true })
      expect([s.rover.drilling, s.launchCharge]).toEqual([false, 0])
      tap(s)
      run(s, 0.3, { action: true })
      expect(place === 'deposit' ? s.rover.drilling : s.launchCharge > 0).toBe(true)
    }
  })
})

describe('timing', () => {
  const strike = (s: GameState, r: Extract<Repair, { kind: 'timing' }>, hit: boolean) => {
    for (let i = 0; i < 900; i++) {
      const off = Math.abs(r.needle - (r.zoneStart + r.zoneEnd) / 2)
      if (hit ? off < 0.05 : off > 0.2) return tap(s, { repairStrike: true })
      tap(s)
    }
    throw new Error('needle never got there')
  }
  it('takes three hits, each sweep faster; a miss costs hull and moves the zone', () => {
    const { s, r } = open<'timing'>('motor')
    const zone = r.zoneStart
    const { events, lost } = damage(s, () => strike(s, r, false))
    expect(types(events)).toEqual(['repairMiss'])
    expect(lost).toBeCloseTo(REPAIR.missDamage, 1)
    expect(r.zoneStart).not.toBe(zone)
    const speed = () => { r.needle = 0.3; tap(s); const a = r.needle; tap(s); return Math.abs(r.needle - a) }
    const first = speed()
    strike(s, r, true)
    const second = speed()
    strike(s, r, true)
    expect(second).toBeGreaterThan(first)
    expect(speed()).toBeGreaterThan(second)
    expect(types(strike(s, r, true))).toEqual(['repairHit', 'repaired'])
  })
})

describe('clamp', () => {
  const hold = (s: GameState, r: Extract<Repair, { kind: 'clamp' }>, to: number) => {
    tap(s)
    run(s, 0.3)
    while (r.pressure < to) tap(s, { action: true })
    return tap(s)
  }
  it('takes three bolts let go inside the band', () => {
    const { s, r } = open<'clamp'>('seal')
    for (let bolt = 0; bolt < 3; bolt++) {
      const events = types(hold(s, r, (r.lo + r.hi) / 2))
      expect(events).toEqual(bolt < 2 ? ['repairHit'] : ['repairHit', 'repaired'])
    }
  })
  it('punishes letting go early and slipping past the top, but not a tap', () => {
    const { s, r } = open<'clamp'>('seal')
    const early = damage(s, () => hold(s, r, r.lo - 0.15))
    expect(types(early.events)).toEqual(['repairMiss'])
    expect(early.lost).toBeGreaterThan(REPAIR.missDamage)
    expect(early.lost).toBeLessThan(REPAIR.missDamage + 1.5) // the second of holding costs hull too
    run(s, 0.5)
    // Held and held: slips once, then waits for the key to come up
    expect(types(run(s, 5, { action: true }))).toEqual(['repairMiss'])
    expect(r).toMatchObject({ holding: false, hits: 0 })
    run(s, 0.5)
    tap(s, { action: true })
    expect(tap(s)).toEqual([])
  })
  it('does not start on a key held from before', () => {
    const s = calm()
    s.parts.seal.broken = true
    run(s, 0.2, { action: true })
    tap(s, { repairToggle: true, action: true })
    run(s, 1, { action: true })
    expect(s.repair).toMatchObject({ pressure: 0, holding: false })
  })
  it('does not launch when the last bolt is set beside the lander', () => {
    const s = calm()
    goHome(s)
    s.parts.seal.broken = true
    tap(s, { repairToggle: true })
    const r = s.repair as Extract<Repair, { kind: 'clamp' }>
    for (let bolt = 0; bolt < 3; bolt++) hold(s, r, (r.lo + r.hi) / 2)
    expect(s.repair).toBeNull()
    expect(s.launchCharge).toBe(0)
  })
})

describe('bleed', () => {
  it('fills inside the band, drains outside it, and the end stop costs hull', () => {
    const { s, r } = open<'bleed'>('cooler')
    r.bubble = r.band
    const p = r.progress
    tap(s)
    expect(r.progress).toBeGreaterThan(p)
    r.progress = 0.5
    r.bubble = r.band + r.halfWidth + 0.15
    tap(s)
    expect(r.progress).toBeLessThan(0.5)
    r.bubble = 0.9
    const { events, lost } = damage(s, () => run(s, 0.6, { steer: 1 }))
    expect(types(events)).toContain('repairMiss')
    expect(lost).toBeGreaterThan(REPAIR.missDamage - 0.01)
  })
  it('steers left and right', () => {
    for (const steer of [-1, 1]) {
      const { s, r } = open<'bleed'>('cooler')
      run(s, 0.4, { steer })
      expect(Math.sign(r.bubble - 0.5)).toBe(steer)
    }
  })
})

describe('teeth', () => {
  it('takes five directions in order; a wrong one costs hull and time', () => {
    const { s, r } = open<'teeth'>('drill')
    expect(r.sequence).toHaveLength(5)
    const wrong = r.sequence[0] === 'up' ? 'left' : 'up'
    const time = r.timeLeft
    const { events, lost } = damage(s, () => tap(s, { repairKey: wrong }))
    expect(types(events)).toEqual(['repairMiss'])
    expect(lost).toBeCloseTo(REPAIR.missDamage, 1)
    expect(r).toMatchObject({ at: 0 })
    expect(time - r.timeLeft).toBeGreaterThan(0.5)
    for (let i = 0; i < 4; i++) expect(types(tap(s, { repairKey: r.sequence[i] }))).toEqual(['repairHit'])
    expect(types(tap(s, { repairKey: r.sequence[4] }))).toEqual(['repairHit', 'repaired'])
  })
  it('running out of time costs hull and shows a new row', () => {
    const { s, r } = open<'teeth'>('drill')
    tap(s, { repairKey: r.sequence[0] })
    const row = r.sequence
    expect(types(run(s, r.timeMax + 0.1))).toEqual(['repairMiss'])
    expect(r.at).toBe(0)
    expect(r.sequence).not.toBe(row)
    expect(r.timeLeft).toBeGreaterThan(r.timeMax - 0.3)
  })
})

describe('tune', () => {
  it('starts off the station, gains while matched, loses while off, never costs hull', () => {
    const { s, r } = open<'tune'>('antenna')
    expect(Math.abs(r.dial - r.target)).toBeGreaterThanOrEqual(REPAIR.tune.minOffset - 1e-9)
    r.dial = r.target
    tap(s)
    expect(r.match).toBeCloseTo(1, 5)
    expect(r.progress).toBeGreaterThan(0)
    r.progress = 0.5
    r.dial = r.target > 0.5 ? 0 : 1
    tap(s)
    expect(r.progress).toBeLessThan(0.5)
    expect(types(run(s, 5, { steer: 1 }))).not.toContain('repairMiss')
  })
})
