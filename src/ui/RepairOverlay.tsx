// The frame around the five repair games. Each mechanism lives in repairs/ and draws itself every frame.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { GameState, PartId, Repair } from '../game/types'
import { onGameEvent } from '../runtime'
import { PartIcon } from './icons'
import { PART_NAME } from './labels'
import { hasLearned } from './learned'
import { Bleed } from './repairs/Bleed'
import { Clamp } from './repairs/Clamp'
import { Teeth } from './repairs/Teeth'
import { Timing } from './repairs/Timing'
import { Tune } from './repairs/Tune'

const BOW = 520 // ms the finished mechanism stays up

const Arrows = () => <><kbd>←</kbd><kbd>→</kbd></>
/** `first` is said the first time a mechanism turns up, `again` once it has been mended before. */
const HELP: Record<Repair['kind'], (touch: boolean) => { first: ReactNode; again: ReactNode }> = {
  clamp: (t) => ({ first: <>Hold {t ? <kbd>Clamp</kbd> : <kbd>Space</kbd>}, let go in the amber</>, again: t ? <>Hold, let go in the amber</> : <>Hold <kbd>Space</kbd></> }),
  bleed: (t) => ({ first: <>{t ? 'Stick:' : <Arrows />} keep the bubble in the collars</>, again: t ? 'Keep it in the collars' : <Arrows /> }),
  timing: (t) => ({ first: <>{t ? <>Tap <kbd>Strike</kbd></> : <kbd>Space</kbd>} when the cog is over the gap</>, again: t ? 'Strike over the gap' : <kbd>Space</kbd> }),
  teeth: (t) => ({ first: <>{t ? 'Tap' : 'Press'} the way each tooth points</>, again: t ? 'The way they point' : <><kbd>↑</kbd><kbd>↓</kbd><Arrows /></> }),
  tune: (t) => ({ first: <>{t ? 'Stick:' : <Arrows />} lay one wave on the other</>, again: t ? 'One wave on the other' : <Arrows /> }),
}

function Mechanism({ repair }: { repair: Repair }) {
  switch (repair.kind) {
    case 'clamp': return <Clamp repair={repair} />
    case 'bleed': return <Bleed repair={repair} />
    case 'timing': return <Timing repair={repair} />
    case 'teeth': return <Teeth repair={repair} />
    case 'tune': return <Tune repair={repair} />
  }
}

/** Keeps the finished mechanism on screen for a beat, so the last blow is seen landing. */
export function RepairStage({ run, touch }: { run: GameState; touch: boolean }) {
  const last = useRef<Repair | null>(null)
  const [done, setDone] = useState<Repair | null>(null)
  useEffect(() => { if (run.repair) last.current = run.repair })
  useEffect(() => {
    let timer = 0
    const stop = onGameEvent((e) => {
      if (e.type !== 'repaired' || !last.current) return
      setDone(last.current)
      clearTimeout(timer)
      timer = window.setTimeout(() => setDone(null), BOW)
    })
    return () => { stop(); clearTimeout(timer) }
  }, [])
  const repair = run.repair ?? done
  if (!repair || run.phase !== 'surface') return null
  return <RepairOverlay key={repair.kind + repair.part} repair={repair} touch={touch} done={!run.repair} />
}

function pips(repair: Repair, done: boolean): [number, number] | null {
  if (repair.kind !== 'clamp' && repair.kind !== 'timing') return null
  return [done ? repair.hitsNeeded : repair.hits, repair.hitsNeeded]
}

function RepairOverlay({ repair, touch, done }: { repair: Repair; touch: boolean; done: boolean }) {
  const [known] = useState(() => hasLearned(`fix-${repair.kind}`))
  const frame = useRef<HTMLDivElement>(null)
  const part: PartId = repair.part
  const count = pips(repair, done)
  const help = HELP[repair.kind](touch)

  useEffect(() => onGameEvent((e) => {
    if (e.type !== 'repairMiss' && e.type !== 'repairHit') return
    const el = frame.current
    if (!el) return
    el.classList.remove('hit', 'miss')
    void el.offsetWidth // restart the animation
    el.classList.add(e.type === 'repairHit' ? 'hit' : 'miss')
  }), [])

  return (
    <div className={`repair plate fix-${repair.kind} ${done ? 'done' : ''}`} ref={frame} role="group" aria-label={`Repairing the ${PART_NAME[part].toLowerCase()}`}>
      <div className="repair-head">
        <PartIcon id={part} size={24} />
        <strong>{PART_NAME[part]}</strong>
        {count && (
          <span className="bolts" aria-label={`${count[0]} of ${count[1]} done`}>
            {Array.from({ length: count[1] }, (_, i) => <i key={i} className={i < count[0] ? 'set' : ''} />)}
          </span>
        )}
      </div>
      <Mechanism repair={repair} />
      <p className="repair-help">
        {done ? <strong>Fixed</strong> : <>
          <span className="repair-how">{known ? help.again : help.first}</span>
          {repair.kind === 'clamp' && <strong className="repair-now">Let go</strong>}
          {!touch && <span className="repair-leave"><kbd>R</kbd> leave</span>}
        </>}
      </p>
    </div>
  )
}
