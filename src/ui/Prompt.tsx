// One line near the bottom of the screen: the most useful thing to say right now.
// Context prompts come first; teaching hints fill the gaps on early runs and retire once done.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DRILL, ECONOMY, HEAT, QUAKE, REPAIR } from '../game/config'
import { SAMPLE_INFO } from '../game/meta'
import { isStory } from '../game/regions'
import type { GameEvent, GameState, PartId, RegionId, ToolId, Vec2 } from '../game/types'
import { live, onGameEvent } from '../runtime'
import { CURIOS } from '../story'
import { BRAKE_ALTITUDE } from './DescentHud'
import { usePadNames } from './device'
import { Key } from './Key'
import { firstBroken, FLUSH_COST, isChoosing, isEscaping, PART_NAME, TOOL_NAME } from './labels'
import { hasLearned, learn } from './learned'

interface Line {
  id: string; body: ReactNode; urgent?: boolean; progress?: number
  /** a hint that has no deed to retire it: gone for good after this many seconds on screen */
  forSeconds?: number
}

/** Surface time at which each part last broke. A breakage shouts for a moment, then asks quietly. */
const brokeAt: Partial<Record<PartId, number>> = {}
const SHOUT = 4
function isFresh(run: GameState, part: PartId) {
  const since = run.surfaceTime - (brokeAt[part] ?? Infinity)
  return since >= 0 && since < SHOUT
}

const LESSON: Partial<Record<GameEvent['type'], string>> = { landed: 'steer', flush: 'flush', sample: 'follow', launch: 'home' }
export function installPromptMemory() {
  let mending: string | null = null
  const stop = onGameEvent((e) => {
    const lesson = LESSON[e.type]
    if (lesson) learn(lesson)
    if (e.type === 'partBroke') brokeAt[e.part] = live.run.surfaceTime
    if (e.type === 'repairHit' && live.run.repair) mending = live.run.repair.kind
    if (e.type === 'repaired' && mending) learn(`fix-${mending}`)
    if (e.type === 'tool') learn(`tool-${e.tool}`)
  })
  return stop
}

const metres = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
/** "ahead", "to the left"... for something at `p`. */
function whichWay(run: GameState, p: Vec2) {
  const a = Math.atan2(p.x - run.rover.x, -(p.z - run.rover.z)) - run.rover.heading
  if (Math.cos(a) > 0.8) return 'ahead'
  return Math.cos(a) < -0.8 ? 'behind you' : Math.sin(a) > 0 ? 'to the right' : 'to the left'
}
function toolKey(run: GameState, id: ToolId, touch: boolean): ReactNode {
  const i = run.tools.findIndex((t) => t.id === id && t.uses !== 0 && t.cooldown <= 0)
  return i < 0 ? null : <Key k={String(i + 1)} t={TOOL_NAME[id]} touch={touch} />
}

function contextLine(run: GameState, touch: boolean): Line | null {
  if (run.phase === 'descent') {
    const { altitude, braking, vy } = run.craft
    const action = <Key k="Space" t="Brake" touch={touch} />
    if (altitude < BRAKE_ALTITUDE && !braking) return { id: 'brake', urgent: true, body: <>Hold {action} now</> }
    if (altitude < BRAKE_ALTITUDE) return { id: 'braking', body: -vy > 9.5 ? <>Keep holding {action}</> : <>Hold it there</> }
    if (altitude < BRAKE_ALTITUDE + 60 && !braking) return { id: 'brakeSoon', body: <>Get ready to hold {action}</> }
    return null
  }
  if (run.phase !== 'surface' || run.repair || isChoosing(run)) return null

  const { rover } = run
  const speed = Math.abs(rover.speed)
  const action = (word: string) => <Key k="Space" t={word} touch={touch} />
  const broken = firstBroken(run)
  const canFlush = run.coolant >= FLUSH_COST
  const flush = <Key k="F" t="Flush" touch={touch} />
  const anchor = toolKey(run, 'anchor', touch)

  if (run.bolts.some((b) => b.mode === 'warning' && metres(b, rover) < b.radius + 1)) {
    return { id: 'bolt', urgent: true, body: 'Lightning, out of the circle' }
  }
  const underfoot = run.vents.find((v) => v.mode !== 'quiet' && metres(v, rover) < v.radius + 1)
  if (underfoot) return { id: 'vent', urgent: true, body: 'Vent under you, move' }
  if (run.launchCharge > 0) return { id: 'launching', progress: run.launchCharge, body: <>Keep holding {action('Launch')} to launch</> }

  const deposit = run.nearDeposit === null ? undefined : run.deposits.find((d) => d.id === run.nearDeposit)
  if (rover.drilling && deposit) {
    return { id: 'drilling', progress: deposit.progress, body: <>Drilling {SAMPLE_INFO[deposit.kind].name.toLowerCase()}</> }
  }
  const sealed = run.nearHeart && run.heart?.stage === 'sealed' ? run.heart : null
  if (run.heat >= 88) {
    return canFlush
      ? { id: 'hot', urgent: true, body: <>Press {flush} to dump heat</> }
      : { id: 'hotDry', urgent: true, body: 'Overheating, get to the lander' }
  }
  // In the escape the ground never stops; saying so every few seconds would only be in the way.
  if (run.quake > QUAKE.shake - 1 && !isEscaping(run)) return { id: 'quake', urgent: true, body: 'Quake, keep off the vents' }
  if (run.nearCurio) return { id: 'curio', body: <>Something odd here. {touch ? 'Tap' : 'Press'} {action('Take')} to pick it up</> }

  if (deposit) {
    if (run.cargo.length >= run.cargoMax) {
      return run.cargo.every(isStory)
        ? { id: 'full', body: 'Rack full' }
        : { id: 'full', body: <>Rack full, <Key k="Q" t="Drop" touch={touch} /> drops the least valuable</> }
    }
    if (run.parts.drill.broken) return { id: 'noDrill', urgent: true, body: <>Press <Key k="R" t="Repair" touch={touch} /> to repair before drilling</> }
    if (speed > DRILL.maxSpeed) return { id: 'slow', body: 'Slow down to drill' }
    return { id: 'drill', body: <>Hold {action('Drill')} to drill {SAMPLE_INFO[deposit.kind].name.toLowerCase()}</> }
  }
  if (sealed) {
    if (speed > DRILL.maxSpeed) return { id: 'slowHeart', body: 'Stop beside it to open it' }
    return sealed.progress > 0
      ? { id: 'opening', progress: sealed.progress, body: <>Keep holding {action('Open')}, it is opening</> }
      : { id: 'openHeart', body: <>Hold {action('Open')} to open the heart</> }
  }

  if (broken) {
    const key = <Key k="R" t="Repair" touch={touch} />
    const part = PART_NAME[broken].toLowerCase()
    const urgent = isFresh(run, broken)
    return speed > REPAIR.maxSpeed
      ? { id: 'stopRepair', urgent, body: <>Stop, then press {key} to repair the {part}</> }
      : { id: 'repair', urgent, body: <>Press {key} to repair the {part}</> }
  }
  if (run.heart?.stage === 'waiting') return { id: 'goBack', body: 'It is open, and still waiting. Go back to it' }

  if (run.nearLander && (run.cargo.length > 0 || run.surfaceTime > 25)) {
    return { id: 'launch', body: <>Hold {action('Launch')} to launch</> }
  }
  if (run.gust.warning && run.effects.anchor <= 0) {
    // gust.angle is where it pushes, in heading terms, so say which way to expect to slide.
    const side = Math.sin(run.gust.angle - rover.heading)
    const way = Math.abs(side) < 0.5 ? (Math.cos(run.gust.angle - rover.heading) > 0 ? 'forward' : 'back') : side > 0 ? 'right' : 'left'
    return { id: 'gust', body: anchor ? <>Gust coming from the {OPPOSITE[way]}, {anchor} holds you down</> : `Gust coming, it will push you ${way}` }
  }
  const glint = run.deposits.find((d) => d.expires !== null && !d.taken)
  if (glint?.expires && !isEscaping(run)) {
    return { id: 'glint', body: `Lava glass uncovered ${Math.round(metres(glint, rover))}\u00a0m ${whichWay(run, glint)}, cold in ${Math.ceil(glint.expires)}\u00a0s` }
  }
  return null
}
const OPPOSITE: Record<string, string> = { left: 'right', right: 'left', forward: 'back', back: 'front' }

/** True while the prompt is shouting. The radio keeps quiet then. */
export const isUrgent = (run: GameState) => !!contextLine(run, false)?.urgent

const ARRIVAL: Partial<Record<RegionId, string>> = {
  dunes: 'The wind is stronger here, and it comes more often',
  highlands: 'Cooler up here, but lightning marks a circle, then strikes it',
  rift: 'Downhill all the way in, uphill all the way home',
}

function hintLine(run: GameState, touch: boolean, stick: boolean): Line | null {
  const want = (id: string, when: boolean, body: ReactNode, forSeconds?: number): Line | null =>
    (when && !hasLearned(id) ? { id, body, forSeconds } : null)
  if (run.phase === 'descent') {
    return want('steer', true, stick ? <>Steer with the stick, stay over the pad</> : <>Steer with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, stay over the pad</>)
  }
  if (run.phase !== 'surface' || run.repair || isChoosing(run) || isEscaping(run)) return null
  const { rover, cargo } = run
  const away = Math.hypot(rover.x, rover.z)
  const open = run.deposits.filter((d) => !d.taken)
  const rockNear = open.some((d) => metres(d, rover) < run.scanRange)
  const find = open.find((d) => isStory(d.kind))
  const tool = (id: ToolId, when: boolean, text: string): Line | null => {
    const key = when && toolKey(run, id, touch)
    return key ? want(`tool-${id}`, true, <>{key} {text}</>) : null
  }
  return want('drive', true, stick ? <>Push the stick to drive</> : <>Drive with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></>)
    ?? want('flush', run.heat >= HEAT.critical - 20 && run.coolant >= FLUSH_COST, <>Heat only climbs. <Key k="F" t="Flush" touch={touch} /> spends coolant to drop it</>)
    ?? want('lightning', run.bolts.length > 0, 'Lightning marks its circle first. Be somewhere else', 5)
    ?? want(`at-${run.region}`, run.region in ARRIVAL, ARRIVAL[run.region], 6)
    ?? want('follow', rockNear && cargo.length === 0, 'Rocks show on the strip above. Turn until one is centred')
    ?? want('heart', !!run.heart && run.heart.stage === 'sealed', 'The ring on the strip is what we came for, at the far end', 7)
    ?? tool('flare', away > 15, 'lights up everything on the strip, once')
    ?? tool('foam', run.hull < run.maxHull * 0.6, 'sprays 25 hull back on, once')
    ?? tool('kite', cargo.length >= 2 || cargo.some(isStory), 'sends the rack up now, safe whatever happens')
    ?? tool('jets', away > 25 && Math.abs(rover.speed) > 3, 'throws you forward, clear of trouble')
    ?? want('story', !!find && away > 20, 'The faint mark on the strip never fades. Something is buried there', 7)
    ?? want('home', cargo.length > 0, 'Samples only pay in full at the lander. Its mark is always on the strip')
}

function noticeFor(e: GameEvent, run: GameState): string | null {
  switch (e.type) {
    case 'landed': return e.hard ? 'Hard landing, something broke' : 'Soft landing'
    case 'sample': {
      const info = SAMPLE_INFO[e.kind]
      const glint = run.deposits.find((d) => d.id === run.nearDeposit)?.expires != null
      return `${info.name} racked, ${info.value * (glint ? ECONOMY.glintValue : 1)} credits${glint ? ', still glowing' : ''}`
    }
    case 'dropped': return `${SAMPLE_INFO[e.kind].name} dropped`
    case 'repaired': return `${PART_NAME[e.part]} repaired`
    case 'curio': return `${CURIOS.find((c) => c.id === e.id)?.name ?? 'Something odd'}, tucked away`
    case 'banked': return `${e.count} ${e.count === 1 ? 'sample' : 'samples'} on the way up, paid in full`
    case 'glintGone': return 'The lava glass has gone cold'
    case 'jobFailed': return 'Job failed, no bonus'
    case 'tool': return e.tool === 'foam' ? 'Patch foam set' : e.tool === 'flare' ? 'Flare up, everything is on the strip' : e.tool === 'anchor' ? 'Anchored' : null
    default: return null
  }
}

export function Prompt({ run, touch }: { run: GameState; touch: boolean }) {
  const pad = !!usePadNames()
  const homeSince = useRef(0)
  const timed = useRef({ id: '', since: 0 })
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let timer = 0
    const stop = onGameEvent((e) => {
      const text = noticeFor(e, live.run)
      if (!text) return
      setNotice(text)
      clearTimeout(timer)
      timer = window.setTimeout(() => setNotice(null), 2200)
    })
    return () => { stop(); clearTimeout(timer) }
  }, [])

  const context = contextLine(run, touch)
  const line = context?.urgent || context?.progress !== undefined ? context
    : notice && run.phase === 'surface' && !run.repair && !isChoosing(run) ? { id: 'notice', body: notice } as Line
      : context ?? hintLine(run, touch, touch || pad)

  // Retire hints when the player has done the thing, or has had time to read it.
  useEffect(() => {
    if (run.phase !== 'surface') return
    if (Math.hypot(run.rover.x, run.rover.z) > 12) learn('drive')
    if (run.nearDeposit !== null) learn('follow')
    if (run.cargo.length && !homeSince.current) homeSince.current = run.surfaceTime
    if (homeSince.current && run.surfaceTime - homeSince.current > 12) learn('home')
    if (!line?.forSeconds) return
    if (timed.current.id !== line.id) timed.current = { id: line.id, since: run.surfaceTime }
    else if (run.surfaceTime - timed.current.since > line.forSeconds) learn(line.id)
  })

  if (!line) return null
  return (
    <div className={`prompt plate ${line.urgent ? 'urgent' : ''}`} role="status" key={line.id}>
      {line.progress !== undefined && <span className="prompt-progress" style={{ transform: `scaleX(${line.progress})` }} />}
      <span className="prompt-body">{line.body}</span>
    </div>
  )
}
