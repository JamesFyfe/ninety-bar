import { useEffect, useRef, useState } from 'react'
import { live, onGameEvent } from '../runtime'
import type { Repair as AnyRepair } from '../game/types'
import { useFrameLoop } from './hooks'
import { PartIcon } from './icons'
import { PART_NAME } from './labels'

// STAND-IN: only the timing repair exists here. The other four need their own overlays.
type Repair = Extract<AnyRepair, { kind: 'timing' }>
export function RepairOverlay({ repair, touch }: { repair: Repair; touch: boolean }) {
  const needle = useRef<HTMLSpanElement>(null)
  const zone = useRef<HTMLSpanElement>(null)
  const [strike, setStrike] = useState<{ n: number; hit: boolean } | null>(null)

  useFrameLoop(() => {
    const r = live.run.repair
    if (r?.kind !== 'timing') return
    if (needle.current) needle.current.style.left = `${r.needle * 100}%`
    if (zone.current) {
      zone.current.style.left = `${r.zoneStart * 100}%`
      zone.current.style.width = `${(r.zoneEnd - r.zoneStart) * 100}%`
    }
  })
  useEffect(() => onGameEvent((e) => {
    if (e.type === 'repairHit' || e.type === 'repairMiss') setStrike((s) => ({ n: (s?.n ?? 0) + 1, hit: e.type === 'repairHit' }))
  }), [])

  return (
    <div className="repair plate" role="group" aria-label={`Repairing the ${PART_NAME[repair.part].toLowerCase()}`}>
      <div className="repair-head">
        <PartIcon id={repair.part} size={26} />
        <strong>{PART_NAME[repair.part]}</strong>
        <span className="bolts" aria-label={`${repair.hits} of ${repair.hitsNeeded} hits`}>
          {Array.from({ length: repair.hitsNeeded }, (_, i) => <i key={i} className={i < repair.hits ? 'set' : ''} />)}
        </span>
      </div>
      <div key={strike?.n ?? 0} className={`gauge ${strike ? (strike.hit ? 'hit' : 'miss') : ''}`}>
        <span ref={zone} className="gauge-zone" />
        <span ref={needle} className="gauge-needle" />
      </div>
      <p className="repair-help">
        {touch ? <>Tap <kbd>Strike</kbd> in the amber zone</> : <><kbd>Space</kbd> in the amber zone, <kbd>R</kbd> to leave it</>}
      </p>
    </div>
  )
}
