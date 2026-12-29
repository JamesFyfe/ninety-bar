// Decides who says what in the suit, and mostly decides that nobody does.
import { actOf, isStory } from '../game/regions'
import type { GameEvent, GameState, Meta, Vec2 } from '../game/types'
import { RADIO_LINES, type Cue, type RadioLine } from './radio-lines'
import type { Line } from './types'

/** 3: you need to know. 2: news. 1: colour. 0: only to fill a long quiet stretch. */
type Weight = 0 | 1 | 2 | 3
const URGENT = new Set<Cue>(['landedHard', 'heatCritical', 'hullCritical', 'boltWarning', 'quake', 'heartOpen', 'choice'])
const NEWS = new Set<Cue>(['cargoFull', 'jobDone', 'jobFailed', 'coolantLow', 'boltHit', 'banked', 'glint', 'nearStory', 'nearHeart',
  'sample:signal', 'sample:recorder', 'sample:keystone', 'after'])
const weightOf = (cue: Cue): Weight =>
  URGENT.has(cue) || cue.startsWith('broke:') ? 3 : NEWS.has(cue) ? 2 : cue === 'idle' ? 0 : 1

/** Seconds of silence needed before a line of each weight. */
const QUIET = [38, 18, 13, 12]
const QUIET_RIFT = [50, 32, 14, 12]
const AFTER_CHOICE = 25

/** Odds that something small gets a remark at all. */
const CHANCE: Partial<Record<Cue, number>> = {
  gust: 0.35, eruption: 0.5, repaired: 0.6, repairMiss: 0.5, flush: 0.4, dropped: 0.5, glintGone: 0.4, boltWarning: 0.7,
  'sample:basalt': 0.5, 'sample:glass': 0.6, 'sample:frost': 0.6, 'sample:sulfide': 0.6, 'sample:zircon': 0.7,
}
/** Seconds a line may wait for its turn before it is old news. */
const patience = (cue: Cue, weight: Weight) =>
  cue === 'boltWarning' || cue === 'gust' ? 0.4 : cue === 'quake' ? 2 : cue === 'choice' ? 20 : weight === 3 ? 14 : weight === 2 ? 8 : 3
const mayRepeat = (cue: Cue) => cue.startsWith('broke:') || cue === 'heatCritical'

/** Lines said lately, newest last, kept between visits so a new run does not start with the same joke. */
const MEMORY_KEY = 'ninety-bar.radio'
const MEMORY = 80
let recent: string[] = load()
function load(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((v) => typeof v === 'string').slice(-MEMORY) : []
  } catch { return [] }
}
function remember(text: string) {
  recent = [...recent.filter((t) => t !== text), text].slice(-MEMORY)
  try { localStorage.setItem(MEMORY_KEY, JSON.stringify(recent)) } catch { /* memory only, then */ }
}

const near = (a: Vec2, b: Vec2, metres: number) => Math.hypot(a.x - b.x, a.z - b.z) < metres

/** One radio voice for one run. Feed it every event and call tick about 12 times a second; it returns a line when
 *  somebody has something worth saying, and keeps itself from talking too much. */
export function createRadio(meta: Meta, random: () => number = Math.random): {
  onEvent: (event: GameEvent, run: GameState) => Line | null
  tick: (run: GameState) => Line | null
} {
  const act = actOf(meta)
  const said = new Set<string>()
  const cued = new Map<Cue, number>()
  let clock = 0
  let phase = ''
  let phaseTime = 0
  let lastAt = -Infinity
  let waiting: { cue: Cue; weight: Weight; until: number } | null = null
  let chosen = false
  let quietFrom = 0 // silence is measured from landing, not from the start of the descent

  function advance(run: GameState) {
    clock += Math.max(0, run.phase === phase ? run.phaseTime - phaseTime : run.phaseTime)
    phase = run.phase
    phaseTime = run.phaseTime
  }

  function pick(cue: Cue, run: GameState, weight: Weight): RadioLine | null {
    const tense = run.region === 'rift' && !meta.ending
    const lines = RADIO_LINES.filter((l) => l.cue === cue && !said.has(l.text)
      && (!l.acts || l.acts.includes(act)) && (!l.region || l.region === run.region)
      && (!l.ending || l.ending === (run.heart?.stage === 'answer' || run.heart?.stage === 'silence' ? run.heart.stage : meta.ending))
      && (!l.since || meta.heard.includes(l.since)) && !(tense && l.light))
    const fresh = lines.filter((l) => !recent.includes(l.text))
    if (fresh.length) return fresh[Math.floor(random() * fresh.length) % fresh.length]
    // Everything has been heard lately. Facts are worth saying again; small talk is not.
    if (weight === 0 || (weight === 1 && random() < 0.75)) return null
    return lines.sort((a, b) => recent.indexOf(a.text) - recent.indexOf(b.text))[0] ?? null
  }

  function stillTrue(cue: Cue, run: GameState): boolean {
    if (cue.startsWith('broke:')) {
      const part = run.parts[cue.slice(6) as keyof GameState['parts']]
      return part.broken && run.repair?.part !== part.id
    }
    if (cue === 'heatCritical') return run.heat >= 70
    if (cue === 'coolantLow') return run.coolant < 25
    if (cue === 'cargoFull') return run.cargo.length >= run.cargoMax
    if (cue === 'heartOpen') return run.heart?.stage === 'waiting'
    return true
  }

  function speak(cue: Cue, weight: Weight, run: GameState): Line | null {
    const line = pick(cue, run, weight)
    cued.set(cue, (cued.get(cue) ?? 0) + 1)
    if (!line) return null
    said.add(line.text)
    remember(line.text)
    lastAt = clock
    return { who: line.who, text: line.text }
  }

  function quietNeeded(weight: Weight, run: GameState) {
    return (run.region === 'rift' && !meta.ending ? QUIET_RIFT : QUIET)[weight]
  }

  /** Say it now, keep it for when the channel is free, or let it go. */
  function offer(cue: Cue, run: GameState): Line | null {
    if (chosen && cue !== 'choice' && cue !== 'after') return null
    if ((cued.get(cue) ?? 0) >= (mayRepeat(cue) ? 2 : 1)) return null
    if (random() >= (CHANCE[cue] ?? 1)) return null
    const weight = weightOf(cue)
    if (clock - lastAt >= quietNeeded(weight, run) && !(waiting && waiting.weight > weight)) return speak(cue, weight, run)
    if (!waiting || weight >= waiting.weight) waiting = { cue, weight, until: clock + patience(cue, weight) }
    return null
  }

  function cueFor(e: GameEvent, run: GameState): Cue | null {
    switch (e.type) {
      case 'landed': return e.hard ? 'landedHard' : 'landed'
      case 'partBroke': return `broke:${e.part}`
      case 'sample': return `sample:${e.kind}`
      case 'tool': return e.tool === 'kite' ? null : `tool:${e.tool}`
      case 'gustWarning': return 'gust'
      case 'eruption': {
        const vent = run.vents.find((v) => v.id === e.ventId)
        return vent && near(vent, run.rover, vent.radius + 5) ? 'eruption' : null
      }
      case 'bolt': return e.hit ? 'boltHit' : null
      case 'repaired': case 'repairMiss': case 'curio': case 'cargoFull': case 'dropped': case 'flush': case 'banked':
      case 'boltWarning': case 'quake': case 'glint': case 'glintGone': case 'jobDone': case 'jobFailed':
      case 'heatCritical': case 'hullCritical': case 'launch': case 'heartOpen': case 'choice':
        return e.type
      default: return null
    }
  }

  function noticed(run: GameState): Cue | null {
    const once = (cue: Cue) => !cued.has(cue)
    if (run.coolant < 25 && once('coolantLow')) return 'coolantLow'
    if (once('nearHeart') && run.heart?.stage === 'sealed' && near(run.heart, run.rover, 32)) return 'nearHeart'
    if (once('nearStory') && run.deposits.some((d) => isStory(d.kind) && !d.taken && near(d, run.rover, 34))) return 'nearStory'
    if (once('late') && run.surfaceTime > 120) return 'late'
    if (once('far') && !near(run.rover, { x: 0, z: 0 }, 88)) return 'far'
    return null
  }

  const calm = (run: GameState) => !run.repair && run.heat < 75 && run.hull > run.maxHull * 0.4 && run.quake <= 0
    && !Object.values(run.parts).some((p) => p.broken) && run.heart?.stage !== 'waiting'

  return {
    onEvent(event, run) {
      advance(run)
      if (event.type === 'landed') quietFrom = clock
      if (event.type === 'choice') { chosen = true; waiting = null }
      const cue = cueFor(event, run)
      return cue && offer(cue, run)
    },
    tick(run) {
      advance(run)
      if (waiting && clock > waiting.until) waiting = null
      if (waiting && clock - lastAt >= quietNeeded(waiting.weight, run)) {
        const { cue, weight } = waiting
        waiting = null
        if (stillTrue(cue, run)) return speak(cue, weight, run)
      }
      if (run.phase !== 'surface') return null
      if (chosen) return clock - lastAt >= AFTER_CHOICE ? offer('after', run) : null
      if (waiting) return null
      const cue = noticed(run)
      if (cue && clock - lastAt >= quietNeeded(weightOf(cue), run)) return offer(cue, run)
      if (calm(run) && clock - Math.max(lastAt, quietFrom) >= quietNeeded(0, run)) {
        const line = speak('idle', 0, run)
        if (!line) quietFrom = clock
        return line
      }
      return null
    },
  }
}
