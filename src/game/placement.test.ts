import { describe, expect, it } from 'vitest'
import { DRILL, HEART, REGION_RULES, SITES, VENTS } from './config'
import { idleInput } from './bot'
import { buildGrid, routeTo } from './ground-grid'
import { newMeta } from './meta'
import { steepness } from './placement'
import { CURIO_IDS, REGIONS, STORY_KIND } from './regions'
import { stepRun } from './sim'
import { STEP, calm, goTo, hyp, start } from './testkit'
import { WORLD_RADIUS, riftCoords } from './terrain'
import type { GameState, SampleKind, Vec2 } from './types'

describe('placement', () => {
  it.each(REGIONS)('%s obeys count, range, spacing and slope rules on every seed', (region) => {
    const { finds, vents } = REGION_RULES[region], story = STORY_KIND[region]
    const wanted: Partial<Record<SampleKind, number>> = Object.fromEntries(finds.map((f) => [f.kind, f.count]))
    if (story) wanted[story] = 1
    let curios = 0, ventsSeen = 0
    for (let n = 0; n < 1500; n++) {
      const s = start(n * 104729, newMeta(), region)
      const counts: Partial<Record<SampleKind, number>> = {}
      for (const d of s.deposits) {
        counts[d.kind] = (counts[d.kind] ?? 0) + 1
        const far = region === 'rift' ? Math.abs(riftCoords(d.x, d.z, s.seed).along) : hyp(d)
        const [lo, hi] = d.kind === story ? SITES.storyRange : finds.find((f) => f.kind === d.kind)!.range
        if (far < lo - 0.01 || far > hi + 0.01) throw new Error(`${region} ${n}: ${d.kind} at ${far} m`)
        if (hyp(d) < 11 || hyp(d) > WORLD_RADIUS) throw new Error(`${region} ${n}: ${d.kind} out of the world`)
        if (steepness(d.x, d.z, s.seed) > SITES.maxSlope) throw new Error(`${region} ${n}: ${d.kind} on a cliff`)
        if (region === 'rift' && Math.abs(riftCoords(d.x, d.z, s.seed).off) > SITES.riftFloor + 0.01) throw new Error('off the floor')
        for (const o of s.deposits) if (o !== d && hyp(d, o) < SITES.spacing) throw new Error(`${region} ${n}: crowded`)
        for (const v of s.vents) if (hyp(d, v) < v.radius + 1) throw new Error(`${region} ${n}: vent on a find`)
      }
      expect(counts).toEqual(wanted)
      expect(new Set(s.deposits.map((d) => d.id)).size).toBe(s.deposits.length)
      expect(s.vents.length).toBeGreaterThanOrEqual(vents.count - 2)
      ventsSeen += s.vents.length
      for (const v of s.vents) if (hyp(v) < v.radius + VENTS.landerGap) throw new Error('vent at the lander')
      if (s.curio) { curios++; expect(CURIO_IDS[region]).toContain(s.curio.id) }
    }
    expect(curios).toBe(1500)
    expect(ventsSeen / 1500).toBeGreaterThan(vents.count - 0.5)
  }, 60_000)

  it('stops placing what has been found', () => {
    const done = { ...newMeta(), signalsFound: 3, recordersFound: 3, keystonesFound: 3 }
    for (const region of REGIONS) {
      const all = { ...done, curios: CURIO_IDS[region] }
      expect(start(3, all, region).curio).toBeNull()
      const three = { ...done, curios: CURIO_IDS[region].slice(0, 3) }
      expect(start(3, three, region).curio?.id).toBe(CURIO_IDS[region][3])
      expect(start(3, done, region).deposits.some((d) => d.kind === STORY_KIND[region])).toBe(false)
    }
  })

  it('puts the heart at the end of the Rift until the story has ended', () => {
    for (let n = 0; n < 500; n++) {
      const s = start(n * 7, newMeta(), 'rift')
      const { along, off } = riftCoords(s.heart!.x, s.heart!.z, s.seed)
      expect(along).toBeGreaterThan(HEART.along[0] - 0.01)
      expect(along).toBeLessThan(HEART.along[1] + 0.01)
      expect(Math.abs(off)).toBeLessThan(5)
      for (const v of s.vents) expect(hyp(v, s.heart!)).toBeGreaterThan(v.radius + VENTS.heartGap - 0.01)
    }
    expect(start(1, { ...newMeta(), ending: 'silence' }, 'rift').heart).toBeNull()
    for (const region of REGIONS.slice(0, 3)) expect(start(1, newMeta(), region).heart).toBeNull()
  })

  // The reach map is only a promise until a stock rover has really driven there and back.
  it.each(REGIONS)('%s: a stock rover can drive to every find and home again', (region) => {
    for (const seed of [2, 31, 77]) {
      const s = calm({ seed, region })
      const grid = buildGrid(s.seed)
      const targets: Vec2[] = [...s.deposits, s.curio!, ...(s.heart ? [s.heart] : [])]
      for (const t of targets) {
        goTo(s, { x: 0, z: -9 })
        const near = t === s.heart ? HEART.range : DRILL.range
        expect(drive(s, routeTo(grid, t), t, near), `${region} ${seed} out to ${t.x},${t.z}`).toBe(true)
        expect(drive(s, routeTo(grid, { x: 0, z: 0 }), { x: 0, z: 0 }, 7), `${region} ${seed} home from ${t.x},${t.z}`).toBe(true)
      }
    }
  }, 60_000)
})

function drive(s: GameState, route: (from: Vec2) => Vec2, goal: Vec2, near: number) {
  for (let i = 0; i < 90 / STEP; i++) {
    if (hyp(s.rover, goal) < near) return true
    s.hull = s.maxHull
    s.heat = 20
    const at = route(s.rover)
    const turn = Math.atan2(at.x - s.rover.x, -(at.z - s.rover.z)) - s.rover.heading
    const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) * 2))
    stepRun(s, { ...idleInput(), throttle: Math.abs(steer) > 0.99 ? 0.3 : 1, steer }, STEP)
  }
  return false
}
