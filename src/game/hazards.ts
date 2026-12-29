// Everything the planet does on its own clock: gusts, vents, quakes, lightning and glints.
import {
  DRILL, GLINT, GUST, HEART, LIGHTNING, QUAKE, REGION_RULES, SITES, TOOL_EFFECTS, VENTS,
} from './config'
import { TAU, between, breakPart, clamp, dist, lerp, mayBreak, random, type SimState } from './internal'
import { riftPoint, steepness } from './placement'
import { WORLD_RADIUS, riftCoords } from './terrain'
import type { GameEvent, Vec2 } from './types'

export function stepGust(s: SimState, dt: number, events: GameEvent[]) {
  const { gust, sim } = s
  const rules = REGION_RULES[s.region].gust
  sim.gustTimer -= dt
  if (sim.gustTimer <= 0) {
    if (sim.gustMode === 'calm') {
      sim.gustMode = 'warning'
      sim.gustTimer = GUST.warning
      sim.gustPeak = lerp(rules.minStrength, 1, random(sim))
      gust.angle = random(sim) * TAU
      events.push({ type: 'gustWarning' })
    } else if (sim.gustMode === 'warning') {
      sim.gustMode = 'blowing'
      sim.gustTimer = GUST.duration
      events.push({ type: 'gust' })
    } else {
      sim.gustMode = 'calm'
      sim.gustTimer = between(sim, rules.interval)
    }
  }
  gust.warning = sim.gustMode === 'warning'
  // Quick rise, long tail
  const t = clamp(1 - sim.gustTimer / GUST.duration, 0, 1)
  gust.strength = sim.gustMode === 'blowing' ? sim.gustPeak * Math.min(1, t / 0.15, (1 - t) / 0.35) : 0
}

/** True once the choice at the heart has been made and the canyon is coming apart. */
export const fleeing = (s: SimState) => s.heart?.stage === 'answer' || s.heart?.stage === 'silence'

export function stepVents(s: SimState, dt: number, events: GameEvent[]) {
  const quiet = fleeing(s) ? HEART.ventQuiet : REGION_RULES[s.region].vents.quiet
  for (const v of s.vents) {
    v.timer -= dt
    if (v.timer > 0) continue
    if (v.mode === 'quiet') { v.mode = 'warning'; v.timer = VENTS.warning }
    else if (v.mode === 'warning') {
      v.mode = 'erupting'; v.timer = VENTS.erupting
      events.push({ type: 'eruption', ventId: v.id })
    } else { v.mode = 'quiet'; v.timer = between(s.sim, quiet) }
  }
}

export function startChoiceEscape(s: SimState) {
  for (const v of s.vents) if (v.mode === 'quiet') v.timer = Math.min(v.timer, between(s.sim, HEART.ventQuiet))
  s.sim.quakeAt = s.surfaceTime + 1
}

/** A second of rumble, then the shake, when the nearest quiet vents start their usual warning. */
export function stepQuake(s: SimState, dt: number, events: GameEvent[]) {
  const { sim } = s
  if (sim.quakeAt >= 0 && s.surfaceTime >= sim.quakeAt && s.quake <= 0) {
    s.quake = QUAKE.rumble + QUAKE.shake
    sim.quakeVented = false
    sim.quakeAt = fleeing(s) ? s.surfaceTime + between(sim, HEART.quakeEvery) : -1
    events.push({ type: 'quake' })
    return
  }
  if (s.quake <= 0) return
  s.quake = Math.max(0, s.quake - dt)
  if (sim.quakeVented || s.quake > QUAKE.shake) return
  sim.quakeVented = true
  s.vents.filter((v) => v.mode === 'quiet')
    .sort((a, b) => dist(a, s.rover) - dist(b, s.rover))
    .slice(0, QUAKE.vents)
    .forEach((v) => { v.timer = Math.min(v.timer, 0.05 + random(sim) * 0.8) })
}

export function stepBolts(s: SimState, dt: number, events: GameEvent[]) {
  const { sim, rover } = s
  const interval = REGION_RULES[s.region].lightning
  if (!interval) return
  for (const b of s.bolts) {
    b.timer -= dt
    if (b.mode !== 'warning' || b.timer > 0) continue
    b.mode = 'strike'
    b.timer = LIGHTNING.strike
    const hit = dist(b, rover) <= b.radius
    events.push({ type: 'bolt', id: b.id, hit })
    if (!hit) continue
    const share = s.effects.anchor > 0 ? TOOL_EFFECTS.anchorLightning : 1
    s.heat = Math.min(100, s.heat + LIGHTNING.heat * share)
    s.hull = Math.max(0, s.hull - LIGHTNING.hull * share)
    if (random(sim) < LIGHTNING.breakChance * share && mayBreak(s)) breakPart(s, events)
  }
  s.bolts = s.bolts.filter((b) => b.mode === 'warning' || b.timer > 0)

  sim.boltTimer -= dt
  if (sim.boltTimer > 0) return
  const a = random(sim) * TAU, miss = between(sim, LIGHTNING.offset)
  const ahead = rover.speed * LIGHTNING.lead
  const p = {
    x: rover.x + Math.sin(rover.heading) * ahead + Math.cos(a) * miss,
    z: rover.z - Math.cos(rover.heading) * ahead + Math.sin(a) * miss,
  }
  if (Math.hypot(p.x, p.z) < LIGHTNING.radius + LIGHTNING.landerGap) { sim.boltTimer = 1; return } // spares the lander
  sim.boltTimer = between(sim, interval)
  const id = sim.boltId++
  s.bolts.push({ id, ...p, radius: LIGHTNING.radius, mode: 'warning', timer: LIGHTNING.warning })
  events.push({ type: 'boltWarning', id, hit: false })
}

/** Lava glass uncovered near the rover. It cools unless somebody is already drilling it. */
export function stepGlint(s: SimState, dt: number, events: GameEvent[]) {
  const { sim, rover } = s
  for (const d of s.deposits) {
    if (d.expires === null || d.taken || (rover.drilling && s.nearDeposit === d.id)) continue
    d.expires = Math.max(0, d.expires - dt)
    if (d.expires > 0) continue
    d.taken = true
    events.push({ type: 'glintGone', depositId: d.id })
  }
  if (sim.glintAt < 0 || s.surfaceTime < sim.glintAt) return
  sim.glintAt = -1
  const clear = (p: Vec2) => {
    const home = Math.hypot(p.x, p.z)
    return home > 15 && home < WORLD_RADIUS - 10 && steepness(p.x, p.z, s.seed) <= SITES.maxSlope
      && s.deposits.every((d) => dist(d, p) > DRILL.range * 2)
      && s.vents.every((v) => dist(v, p) > v.radius + VENTS.depositGap)
      && (!s.heart || dist(s.heart, p) > SITES.spacing) && (!s.curio || dist(s.curio, p) > SITES.spacing)
  }
  for (let i = 0; i < 60; i++) {
    const r = between(sim, GLINT.range), a = random(sim) * TAU
    let p: Vec2 = { x: rover.x + Math.cos(a) * r, z: rover.z + Math.sin(a) * r }
    if (s.region === 'rift') {
      const { along } = riftCoords(p.x, p.z, s.seed)
      p = riftPoint(along, lerp(-SITES.riftFloor, SITES.riftFloor, random(sim)), s.seed)
      const away = dist(p, rover)
      if (away < GLINT.range[0] || away > GLINT.range[1]) continue
    }
    if (!clear(p)) continue
    const id = s.deposits.length
    s.deposits.push({ id, kind: 'glass', ...p, progress: 0, taken: false, expires: GLINT.life })
    events.push({ type: 'glint', depositId: id })
    return
  }
}
