// Where everything lies at the start of a run. Every spot is ground the rover can stand on, reach and leave.
import { DRIVE, ECONOMY, HEART, REGION_RULES, SITES, VENTS } from './config'
import { buildGrid, reachMap } from './ground-grid'
import { TAU, between, dist, lerp, random, type Internal } from './internal'
import { CURIO_IDS, STORY_KIND, storyFoundIn } from './regions'
import { WORLD_RADIUS, grainHeading, groundHeight, riftCoords } from './terrain'
import type { Curio, Deposit, Heart, Meta, RegionId, SampleKind, Vec2, Vent } from './types'

type Range = readonly [number, number]

/** Rise per metre at a point, over the rover's own length. */
export function steepness(x: number, z: number, seed: number) {
  const e = DRIVE.slopeProbe
  return Math.hypot(
    groundHeight(x + e, z, seed) - groundHeight(x - e, z, seed),
    groundHeight(x, z + e, seed) - groundHeight(x, z - e, seed),
  ) / (2 * e)
}

/** The world point `along` metres down the rift and `off` metres right of its centre line. */
export function riftPoint(along: number, off: number, seed: number): Vec2 {
  const a = grainHeading(seed), fx = Math.sin(a), fz = -Math.cos(a)
  const side = off - riftCoords(fx * along, fz * along, seed).off
  return { x: fx * along - fz * side, z: fz * along + fx * side }
}

/** A random point at a distance from the lander; in the Rift, that far along the canyon either way. */
export function randomSpot(sim: { rng: number }, region: RegionId, seed: number, range: Range): Vec2 {
  if (region === 'rift') {
    const along = between(sim, range) * (random(sim) < 0.65 ? 1 : -1) // more lies toward the heart
    return riftPoint(along, lerp(-SITES.riftFloor, SITES.riftFloor, random(sim)), seed)
  }
  const a = random(sim) * TAU, r = between(sim, range)
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
}

export function placeAll(sim: Internal, seed: number, region: RegionId, meta: Meta) {
  const rules = REGION_RULES[region]
  const reach = reachMap(buildGrid(seed))
  const good = (p: Vec2, slope = SITES.maxSlope) =>
    Math.hypot(p.x, p.z) < WORLD_RADIUS - 8 && reach(p.x, p.z) && steepness(p.x, p.z, seed) <= slope

  let heart: Heart | null = null
  if (region === 'rift' && !meta.ending) {
    let p = riftPoint(HEART.along[0], 0, seed)
    for (let i = 0; i < 60; i++) {
      const q = riftPoint(between(sim, HEART.along), lerp(-4, 4, random(sim)), seed)
      if (good(q, 0.35)) { p = q; break }
    }
    heart = { ...p, stage: 'sealed', progress: 0 }
  }

  const deposits: Deposit[] = []
  const free = (p: Vec2) => deposits.every((d) => dist(d, p) >= SITES.spacing)
    && (!heart || dist(heart, p) >= SITES.spacing + HEART.radius)
  const spot = (range: Range, tries = 300): Vec2 | null => {
    for (let i = 0; i < tries; i++) {
      const p = randomSpot(sim, region, seed, range)
      if (good(p) && free(p)) return p
    }
    return null
  }
  // A find with no legal spot is left out.
  const add = (kind: SampleKind, p: Vec2 | null) => {
    if (p) deposits.push({ id: deposits.length, kind, x: p.x, z: p.z, progress: 0, taken: false, expires: null })
  }

  const story = STORY_KIND[region]
  if (story && storyFoundIn(meta, region) < ECONOMY.storyFinds) {
    // Never left out: broken country may push it closer in.
    const [lo, hi] = SITES.storyRange
    add(story, spot([lo, hi]) ?? spot([lo - 20, hi], 600) ?? spot([lo - 50, hi], 1500) ?? spot([15, hi], 5000))
  }
  for (const { kind, count, range } of rules.finds) {
    for (let i = 0; i < count; i++) {
      let best = spot(range)
      if (kind === 'frost' && best) {
        for (let c = 1; c < SITES.frostCandidates; c++) {
          const p = spot(range, 40)
          if (p && groundHeight(p.x, p.z, seed) > groundHeight(best.x, best.z, seed)) best = p
        }
      }
      add(kind, best)
    }
  }

  let curio: Curio | null = null
  const missing = CURIO_IDS[region].filter((id) => !meta.curios.includes(id))
  if (missing.length) {
    const p = spot(SITES.curioRange) ?? spot([15, 115], 2000)
    if (p) curio = { id: missing[Math.floor(random(sim) * missing.length)], x: p.x, z: p.z, taken: false }
  }

  const vents: Vent[] = []
  const finds: Vec2[] = curio ? [...deposits, curio] : deposits
  for (let tries = 0; tries < 900 && vents.length < rules.vents.count; tries++) {
    const radius = between(sim, VENTS.radius)
    let p: Vec2
    if (random(sim) < VENTS.nearDepositChance && deposits.length) {
      const d = deposits[Math.floor(random(sim) * deposits.length)]
      const a = random(sim) * TAU, r = radius + VENTS.depositGap + random(sim) * 1.5
      p = { x: d.x + Math.cos(a) * r, z: d.z + Math.sin(a) * r }
    } else p = randomSpot(sim, region, seed, VENTS.range)
    const fromLander = Math.hypot(p.x, p.z)
    if (fromLander < radius + VENTS.landerGap || fromLander > WORLD_RADIUS - radius) continue
    if (finds.some((d) => dist(d, p) < radius + VENTS.depositGap)) continue
    if (heart && dist(heart, p) < radius + VENTS.heartGap) continue
    if (vents.some((v) => dist(v, p) < radius + v.radius + VENTS.spacing)) continue
    if (!good(p)) continue
    vents.push({ id: vents.length, x: p.x, z: p.z, radius, mode: 'quiet', timer: between(sim, rules.vents.quiet) })
  }
  return { deposits, curio, vents, heart }
}
