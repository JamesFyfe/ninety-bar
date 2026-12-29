// One line near the bottom of the screen: the most useful thing to say right now.
// Context prompts come first; teaching hints fill the gaps on early runs and retire once done.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DRILL, HEAT, REPAIR } from '../game/config'
import { SAMPLE_INFO } from '../game/meta'
import type { GameState, PartId } from '../game/types'
import { onGameEvent } from '../runtime'
import { BRAKE_ALTITUDE } from './DescentHud'
import { DEPOSIT_RANGE } from './HeadingStrip'
import { FLUSH_COST, PART_NAME, PART_ORDER } from './labels'
import { readPref, writePref } from './prefs'

interface Line { id: string; body: ReactNode; urgent?: boolean; progress?: number }

type HintId = 'steer' | 'drive' | 'follow' | 'flush' | 'home'
const learned = new Set<string>((readPref('learned') ?? '').split(',').filter(Boolean))
function learn(id: HintId) {
  if (learned.has(id)) return
  learned.add(id)
  writePref('learned', [...learned].join(','))
}

export function firstBroken(run: GameState): PartId | undefined {
  return PART_ORDER.find((id) => run.parts[id].broken)
}

const Key = ({ k, t, touch }: { k: string; t: string; touch: boolean }) => <kbd>{touch ? t : k}</kbd>

function contextLine(run: GameState, touch: boolean): Line | null {
  if (run.phase === 'descent') {
    const { altitude, braking, vy } = run.craft
    const action = <Key k="Space" t="Brake" touch={touch} />
    if (altitude < BRAKE_ALTITUDE && !braking) return { id: 'brake', urgent: true, body: <>Hold {action} now</> }
    if (altitude < BRAKE_ALTITUDE) return { id: 'braking', body: -vy > 9.5 ? <>Keep holding {action}</> : <>Hold it there</> }
    if (altitude < BRAKE_ALTITUDE + 60 && !braking) return { id: 'brakeSoon', body: <>Get ready to hold {action}</> }
    return null
  }
  if (run.phase !== 'surface' || run.repair) return null

  const { rover } = run
  const speed = Math.abs(rover.speed)
  const action = (word: string) => <Key k="Space" t={word} touch={touch} />
  const broken = firstBroken(run)
  const canFlush = run.coolant >= FLUSH_COST
  const flush = <Key k="F" t="Flush" touch={touch} />

  const underfoot = run.vents.find((v) => v.mode !== 'quiet' && Math.hypot(v.x - rover.x, v.z - rover.z) < v.radius + 1)
  if (underfoot) return { id: 'vent', urgent: true, body: 'Vent under you, move' }

  if (run.launchCharge > 0) return { id: 'launching', progress: run.launchCharge, body: <>Keep holding {action('Launch')} to launch</> }

  const deposit = run.nearDeposit === null ? undefined : run.deposits.find((d) => d.id === run.nearDeposit)
  if (rover.drilling && deposit) {
    return { id: 'drilling', progress: deposit.progress, body: <>Drilling {SAMPLE_INFO[deposit.kind].name.toLowerCase()}</> }
  }

  if (run.heat >= 88) {
    return canFlush
      ? { id: 'hot', urgent: true, body: <>Press {flush} to dump heat</> }
      : { id: 'hotDry', urgent: true, body: 'Overheating, get to the lander' }
  }

  if (deposit) {
    if (run.cargo.length >= run.cargoMax) {
      return run.cargo.every((k) => k === 'signal')
        ? { id: 'full', body: 'Rack full' }
        : { id: 'full', body: <>Rack full, <Key k="Q" t="Drop" touch={touch} /> drops the least valuable</> }
    }
    if (run.parts.drill.broken) return { id: 'noDrill', urgent: true, body: <>Press <Key k="R" t="Repair" touch={touch} /> to repair before drilling</> }
    if (speed > DRILL.maxSpeed) return { id: 'slow', body: 'Slow down to drill' }
    return { id: 'drill', body: <>Hold {action('Drill')} to drill {SAMPLE_INFO[deposit.kind].name.toLowerCase()}</> }
  }

  if (broken) {
    const key = <Key k="R" t="Repair" touch={touch} />
    const part = PART_NAME[broken].toLowerCase()
    return speed > REPAIR.maxSpeed
      ? { id: 'stopRepair', urgent: true, body: <>Stop, then press {key} to repair the {part}</> }
      : { id: 'repair', urgent: true, body: <>Press {key} to repair the {part}</> }
  }

  if (run.nearLander && (run.cargo.length > 0 || run.surfaceTime > 25)) {
    return { id: 'launch', body: <>Hold {action('Launch')} to launch</> }
  }
  if (run.gust.warning) {
    // gust.angle is where it pushes, in heading terms, so say which way to expect to slide.
    const side = Math.sin(run.gust.angle - rover.heading)
    const way = Math.abs(side) < 0.5 ? (Math.cos(run.gust.angle - rover.heading) > 0 ? 'forward' : 'back') : side > 0 ? 'right' : 'left'
    return { id: 'gust', body: `Gust coming, it will push you ${way}` }
  }
  return null
}

function hintLine(run: GameState, touch: boolean): Line | null {
  const want = (id: HintId, when: boolean, body: ReactNode): Line | null => (when && !learned.has(id) ? { id, body } : null)
  if (run.phase === 'descent') {
    return want('steer', true, touch ? <>Steer with the stick, stay over the pad</> : <>Steer with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, stay over the pad</>)
  }
  if (run.phase !== 'surface' || run.repair) return null
  const rockNear = run.deposits.some((d) => !d.taken && Math.hypot(d.x - run.rover.x, d.z - run.rover.z) < DEPOSIT_RANGE)
  return want('drive', true, touch ? <>Push the stick to drive</> : <>Drive with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></>)
    ?? want('flush', run.heat >= HEAT.critical - 20 && run.coolant >= FLUSH_COST, <>Heat only climbs. <Key k="F" t="Flush" touch={touch} /> spends coolant to drop it</>)
    ?? want('follow', rockNear && run.cargo.length === 0, 'Rocks show on the strip above. Turn until one is centred')
    ?? want('home', run.cargo.length > 0, 'Samples only pay in full at the lander. Its mark is always on the strip')
}

export function Prompt({ run, touch }: { run: GameState; touch: boolean }) {
  const homeSince = useRef(0)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let timer = 0
    const say = (text: string) => { setNotice(text); clearTimeout(timer); timer = window.setTimeout(() => setNotice(null), 2200) }
    const stop = onGameEvent((e) => {
      if (e.type === 'landed') { learn('steer'); say(e.hard ? 'Hard landing, something broke' : 'Soft landing') }
      if (e.type === 'flush') learn('flush')
      if (e.type === 'sample') { learn('follow'); say(`${SAMPLE_INFO[e.kind].name} racked, ${SAMPLE_INFO[e.kind].value} credits`) }
      if (e.type === 'dropped') say(`${SAMPLE_INFO[e.kind].name} dropped`)
      if (e.type === 'repaired') say(`${PART_NAME[e.part]} repaired`)
      if (e.type === 'launch') learn('home')
    })
    return () => { stop(); clearTimeout(timer) }
  }, [])

  // Retire hints when the player has done the thing, or has had time to read it.
  useEffect(() => {
    if (run.phase !== 'surface') return
    if (Math.hypot(run.rover.x, run.rover.z) > 12) learn('drive')
    if (run.nearDeposit !== null) learn('follow')
    if (run.cargo.length && !homeSince.current) homeSince.current = run.surfaceTime
    if (homeSince.current && run.surfaceTime - homeSince.current > 12) learn('home')
  })

  const context = contextLine(run, touch)
  const line = context?.urgent || context?.progress !== undefined ? context
    : notice && (run.phase === 'surface') && !run.repair ? { id: 'notice', body: notice }
      : context ?? hintLine(run, touch)
  if (!line) return null
  return (
    <div className={`prompt plate ${line.urgent ? 'urgent' : ''}`} role="status" key={line.id}>
      {line.progress !== undefined && <span className="prompt-progress" style={{ transform: `scaleX(${line.progress})` }} />}
      <span className="prompt-body">{line.body}</span>
    </div>
  )
}
