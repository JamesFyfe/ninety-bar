import { describe, expect, it, vi } from 'vitest'
import { idleInput, playRun } from './bot'
import { BREAKS, DRILL, DRIVE, HEAT, LAUNCH, REPAIR, SITES, VENTS } from './config'
import { newMeta } from './meta'
import { createRun, stepRun } from './sim'
import { WORLD_RADIUS } from './terrain'
import type { Deposit, GameEvent, GameState, Input, PartId, SampleKind } from './types'

vi.setConfig({ testTimeout: 60_000 }) // many-seed tests on slow machines

const STEP = 1 / 60
const hyp = (a: { x: number; z: number }, b = { x: 0, z: 0 }) => Math.hypot(a.x - b.x, a.z - b.z)

function run(s: GameState, seconds: number, set: Partial<Input> = {}, each?: (s: GameState) => void) {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    events.push(...stepRun(s, { ...idleInput(), ...set }, STEP))
    each?.(s)
  }
  return events
}
const tap = (s: GameState, set: Partial<Input>) => stepRun(s, { ...idleInput(), ...set }, STEP)
const types = (events: GameEvent[]) => events.map((e) => e.type)

function land(s: GameState, brake = true) {
  const events: GameEvent[] = []
  while (s.phase === 'descent') {
    events.push(...stepRun(s, { ...idleInput(), action: brake && s.craft.altitude < 62 }, STEP))
  }
  return events
}
/** A landed run with hazards out of the way, so one rule can be tested at a time. */
function calm(seed = 5) {
  const s = createRun(seed, newMeta())
  land(s)
  s.vents = []
  tap(s, {})
  return s
}
const goTo = (s: GameState, d: Deposit) => { s.rover.x = d.x; s.rover.z = d.z; s.rover.speed = 0; tap(s, {}) }
/** Parks the rover beside the lander, inside launch range. */
const goHome = (s: GameState) => { s.rover.x = 0; s.rover.z = -5.5; s.rover.speed = 0 }
const find = (s: GameState, kind: SampleKind) => s.deposits.find((d) => d.kind === kind && !d.taken)!

describe('descent', () => {
  it('starts in descent, takes about 12 s and lands softly at the pad when braked late', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = createRun(seed, newMeta())
      expect(s.phase).toBe('descent')
      const events = land(s)
      expect(events).toEqual([{ type: 'landed', hard: false }])
      expect(s.hull).toBe(s.maxHull)
      expect([s.craft.x, s.craft.z, s.craft.altitude]).toEqual([0, 0, 0])
    }
    const s = createRun(1, newMeta())
    let t = 0
    while (s.phase === 'descent') { tap(s, { action: s.craft.altitude < 62 }); t += STEP }
    expect(t).toBeGreaterThan(9)
    expect(t).toBeLessThan(17)
  })
  it('lands hard without the brake: survivable, damaged, exactly one broken part', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = createRun(seed, newMeta())
      expect(types(land(s, false))).toEqual(['landed', 'partBroke'])
      expect(s.hull).toBeLessThan(s.maxHull)
      expect(s.hull).toBeGreaterThan(s.maxHull / 2)
      expect(Object.values(s.parts).filter((p) => p.broken)).toHaveLength(1)
    }
  })
})

describe('placement', () => {
  it('obeys spacing, range and count rules on every seed', () => {
    for (let seed = 0; seed < 1500; seed++) {
      const s = createRun(seed * 104729, newMeta())
      const kinds = { basalt: 0, glass: 0, frost: 0, signal: 0 }
      for (const d of s.deposits) {
        kinds[d.kind]++
        const [lo, hi] = SITES.range[d.kind]
        expect(hyp(d)).toBeGreaterThan(Math.max(11, lo - 1e-6))
        expect(hyp(d)).toBeLessThan(hi + 1e-6)
        for (const o of s.deposits) if (o !== d) expect(hyp(d, o)).toBeGreaterThanOrEqual(SITES.spacing)
        for (const v of s.vents) expect(hyp(d, v)).toBeGreaterThan(v.radius + 1)
      }
      expect(kinds).toEqual(SITES.count)
      expect(s.vents.length).toBeGreaterThanOrEqual(VENTS.count - 1)
      expect(new Set(s.deposits.map((d) => d.id)).size).toBe(s.deposits.length)
    }
  })
  it('has no signal once the story is complete', () => {
    const s = createRun(3, { ...newMeta(), signalsFound: 3 })
    expect(s.deposits.some((d) => d.kind === 'signal')).toBe(false)
  })
})

describe('driving', () => {
  it('reaches about 9 m/s, reverses slower, and pivots at rest', () => {
    const s = calm()
    let top = 0, back = 0
    run(s, 6, { throttle: 1 }, () => { top = Math.max(top, s.rover.speed) })
    expect(top).toBeGreaterThan(8)
    expect(top).toBeLessThan(10.5)
    run(s, 5, { throttle: -1 }, () => { back = Math.min(back, s.rover.speed) })
    expect(back).toBeLessThan(-3.5)
    expect(back).toBeGreaterThan(-top)
    const p = calm()
    run(p, 0.5, { steer: 1 })
    expect(p.rover.heading).toBeGreaterThan(0.4)
  })
  it('never overlaps the lander and never leaves the world', () => {
    for (let k = 0; k < 12; k++) {
      const s = calm(k)
      s.rover.heading = Math.PI + (k - 6) * 0.05 // back toward the lander, then out the far side
      run(s, 40, { throttle: 1 }, () => {
        expect(hyp(s.rover)).toBeGreaterThanOrEqual(DRIVE.landerRadius + DRIVE.roverRadius - 1e-6)
        expect(hyp(s.rover)).toBeLessThanOrEqual(WORLD_RADIUS + DRIVE.edgeOutside + 1e-6)
      })
    }
  })
  it('is slower with a broken motor and with cargo, and a gust shoves a parked rover', () => {
    const speed = (prepare: (s: GameState) => void) => {
      const s = calm()
      prepare(s)
      run(s, 5, { throttle: 1 })
      return s.rover.speed
    }
    const normal = speed(() => {})
    expect(speed((s) => { s.cargo = ['basalt', 'basalt', 'basalt'] })).toBeLessThan(normal)
    expect(speed((s) => { s.parts.motor.broken = true }) / normal).toBeLessThan(0.65)
    const s = calm()
    const at = { x: s.rover.x, z: s.rover.z }
    const events = run(s, 20)
    expect(types(events)).toContain('gustWarning')
    expect(types(events)).toContain('gust')
    expect(hyp(s.rover, at)).toBeGreaterThan(0.5)
  })
})

describe('ACTION', () => {
  it('must be released after landing before it counts', () => {
    const s = createRun(5, newMeta())
    while (s.phase === 'descent') tap(s, { action: true })
    goHome(s)
    run(s, 3, { action: true })
    expect(s.launchCharge).toBe(0)
    tap(s, {})
    expect(types(run(s, LAUNCH.hold + 0.1, { action: true }))).toContain('launch')
  })
  it('drills, keeps partial progress, and fills the rack', () => {
    const s = calm()
    const d = find(s, 'basalt')
    goTo(s, d)
    expect(s.nearDeposit).toBe(d.id)
    run(s, DRILL.time.basalt / 2, { action: true })
    expect(s.rover.drilling).toBe(true)
    const half = d.progress
    expect(half).toBeCloseTo(0.5, 1)
    s.rover.x += 20
    run(s, 0.5)
    expect(d.progress).toBe(half)
    goTo(s, d)
    expect(run(s, DRILL.time.basalt / 2 + 0.1, { action: true })).toContainEqual({ type: 'sample', kind: 'basalt' })
    expect(d.taken).toBe(true)

    s.cargo = ['basalt', 'signal', 'glass']
    const g = find(s, 'glass')
    goTo(s, g)
    expect(types(run(s, 1, { action: true })).filter((t) => t === 'cargoFull')).toHaveLength(1)
    expect(g.progress).toBe(0)
    expect(tap(s, { drop: true })).toContainEqual({ type: 'dropped', kind: 'basalt' })
    tap(s, { drop: true })
    expect(tap(s, { drop: true })).toEqual([])
    expect(s.cargo).toEqual(['signal'])
  })
  it('cannot drill with a broken drill or at speed', () => {
    const s = calm()
    const d = find(s, 'basalt')
    goTo(s, d)
    s.parts.drill.broken = true
    run(s, 1, { action: true })
    expect(d.progress).toBe(0)
    s.parts.drill.broken = false
    s.rover.speed = 6
    tap(s, { action: true })
    expect(d.progress).toBe(0)
  })
  it('is blocked by repair, and needs a release after it', () => {
    const s = calm()
    goHome(s)
    s.parts.motor.broken = true
    tap(s, { repairToggle: true })
    run(s, 1, { action: true })
    expect(s.launchCharge).toBe(0)
    tap(s, { repairToggle: true, action: true })
    expect(s.repair).toBeNull()
    run(s, 1, { action: true })
    expect(s.launchCharge).toBe(0)
    tap(s, {})
    run(s, 0.5, { action: true })
    expect(s.launchCharge).toBeGreaterThan(0)
  })
})

describe('repair', () => {
  const strike = (s: GameState, hit: boolean) => {
    for (let i = 0; i < 600; i++) {
      const r = s.repair!
      // Aim for the middle, or well clear of the zone
      const off = Math.abs(r.needle - (r.zoneStart + r.zoneEnd) / 2)
      if (hit ? off < 0.05 : off > 0.2) return tap(s, { repairStrike: true })
      tap(s, {})
    }
    throw new Error('needle never got there')
  }
  it('fixes the most urgent part in three hits; a miss costs hull and moves the zone', () => {
    const s = calm()
    for (const id of ['drill', 'cooler', 'seal', 'motor'] as PartId[]) s.parts[id].broken = true
    for (const id of REPAIR.order) {
      tap(s, { repairToggle: true })
      expect(s.repair?.part).toBe(id)
      const hull = s.hull, zone = s.repair!.zoneStart
      if (id === 'seal') {
        expect(types(strike(s, false))).toEqual(['repairMiss'])
        expect(hull - s.hull).toBeGreaterThanOrEqual(REPAIR.missDamage)
        expect(s.repair!.zoneStart).not.toBe(zone)
      }
      strike(s, true)
      strike(s, true)
      expect(strike(s, true)).toContainEqual({ type: 'repaired', part: id })
      expect(s.parts[id].broken).toBe(false)
      expect(s.repair).toBeNull()
    }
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
})

describe('heat and hull', () => {
  it('flush trades coolant for heat, and refuses when the tank is low', () => {
    const s = calm()
    s.heat = 70
    const before = s.coolant
    expect(types(tap(s, { flush: true }))).toEqual(['flush'])
    expect(s.heat).toBeCloseTo(70 - HEAT.flushDrop, 0)
    expect(before - s.coolant).toBeCloseTo(HEAT.flushCost, 0)
    s.coolant = HEAT.flushCost - 1
    expect(tap(s, { flush: true })).toEqual([])
  })
  it('a broken cooler, an empty tank, drilling and vents all heat faster', () => {
    const rise = (prepare: (s: GameState) => void, set: Partial<Input> = {}) => {
      const s = calm()
      goTo(s, find(s, 'basalt'))
      prepare(s)
      const h = s.heat
      run(s, 1, set)
      return s.heat - h
    }
    const base = rise(() => {})
    expect(base).toBeGreaterThan(0)
    expect(rise((s) => { s.parts.cooler.broken = true })).toBeGreaterThan(base * 2)
    expect(rise((s) => { s.coolant = 0 })).toBeGreaterThan(base * 2)
    expect(rise(() => {}, { action: true })).toBeGreaterThan(base + 1)
    expect(rise((s) => {
      s.vents = [{ id: 0, x: s.rover.x, z: s.rover.z, radius: 5, mode: 'erupting', timer: 3 }]
    })).toBeGreaterThan(base + 10)
  })
  it('names the cause of death and reports it once', () => {
    for (const [heat, cause] of [[100, 'cooked'], [20, 'crushed']] as const) {
      const s = calm()
      s.hull = 0.5
      s.heat = heat
      const lost = run(s, 5).filter((e) => e.type === 'lost')
      expect(lost).toEqual([{ type: 'lost', cause }])
      expect(s.phase).toBe('lost')
      expect(s.lossCause).toBe(cause)
    }
  })
  it('cannot die during ascent, which lasts about 5 s and rises', () => {
    const s = calm()
    goHome(s)
    tap(s, {})
    run(s, LAUNCH.hold + 0.1, { action: true })
    expect(s.phase).toBe('ascent')
    s.hull = 0.01
    s.heat = 100
    let last = -1
    const events = run(s, LAUNCH.duration + 1, {}, () => {
      if (s.phase === 'ascent') { expect(s.craft.altitude).toBeGreaterThan(last); last = s.craft.altitude }
    })
    expect(types(events)).toEqual(['escaped'])
    expect(s.phase).toBe('escaped')
  })
  it('vents warn for 2 s before erupting for 3 s', () => {
    const s = calm()
    s.vents = [{ id: 7, x: 60, z: 60, radius: 4, mode: 'quiet', timer: 0.5 }]
    let warning = 0, erupting = 0
    const events = run(s, 5.7, {}, () => {
      if (s.vents[0].mode === 'warning') warning += STEP
      if (s.vents[0].mode === 'erupting') erupting += STEP
    })
    expect(warning).toBeCloseTo(2, 1)
    expect(erupting).toBeCloseTo(3, 1)
    expect(events.filter((e) => e.type === 'eruption')).toEqual([{ type: 'eruption', ventId: 7 }])
  })
})

describe('whole runs', () => {
  it('are deterministic and survive cloning', () => {
    const plan = { want: ['glass', 'basalt'] as SampleKind[], maxSamples: 3, bail: 0.3, perMetre: 0.002 }
    expect(playRun(42, newMeta(), plan)).toEqual(playRun(42, newMeta(), plan))
    expect(playRun(42, newMeta(), plan).events).not.toEqual(playRun(43, newMeta(), plan).events)
    const a = calm(9)
    run(a, 15, { throttle: 0.5, steer: 0.2 })
    const b = JSON.parse(JSON.stringify(a)) as GameState
    expect(run(b, 40, { throttle: 0.3 })).toEqual(run(a, 40, { throttle: 0.3 }))
    expect(b).toEqual(a)
  })
  it('never break two parts within 8 s, nor any in the first 12 s', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = createRun(seed, newMeta())
      land(s, seed % 2 === 0)
      s.heat = 90 // worst case for wear
      let last = -Infinity
      while (s.phase === 'surface') {
        for (const e of tap(s, {})) {
          if (e.type !== 'partBroke') continue
          expect(s.surfaceTime).toBeGreaterThanOrEqual(BREAKS.graceTime)
          expect(s.surfaceTime - last).toBeGreaterThanOrEqual(BREAKS.minGap)
          last = s.surfaceTime
        }
      }
    }
  })
  it('stay finite and in range under random input', () => {
    for (let seed = 1; seed <= 150; seed++) {
      let dice = seed
      const roll = () => (dice = (dice * 48271) % 2147483647) / 2147483647
      const s = createRun(seed, newMeta())
      let input = idleInput()
      let finals = 0
      for (let i = 0; i < 60 * 150; i++) {
        if (i % 20 === 0) {
          input = { ...idleInput(), throttle: roll() * 3 - 1, steer: roll() * 2 - 1, action: roll() < 0.4 }
          if (seed % 10 === 0) input.throttle = NaN
        }
        input.repairToggle = roll() < 0.01
        input.repairStrike = roll() < 0.05
        input.flush = roll() < 0.003
        input.drop = roll() < 0.002
        const events = stepRun(s, input, roll() < 0.01 ? 0.1 : STEP)
        finals += events.filter((e) => e.type === 'lost' || e.type === 'escaped').length
        const { rover, craft, gust, repair } = s
        const ok = [
          rover.x, rover.z, rover.heading, rover.speed, craft.x, craft.z, craft.altitude, craft.vy, gust.angle, s.phaseTime,
        ].every(Number.isFinite)
          && s.heat >= 0 && s.heat <= 100 && s.hull >= 0 && s.hull <= s.maxHull
          && s.coolant >= 0 && s.coolant <= s.maxCoolant && s.cargo.length <= s.cargoMax
          && gust.strength >= 0 && gust.strength <= 1 && s.launchCharge >= 0 && s.launchCharge <= 1
          && Math.abs(rover.speed) < 15 && craft.altitude >= 0
          && s.deposits.every((d) => d.progress >= 0 && d.progress <= 1)
          && (!repair || (repair.needle >= 0 && repair.needle <= 1 && repair.zoneStart >= 0 && repair.zoneEnd <= 1 + 1e-9))
        if (!ok) throw new Error(`seed ${seed}, step ${i}: ${JSON.stringify(s)}`)
      }
      expect(finals).toBe(1)
    }
  })
})
