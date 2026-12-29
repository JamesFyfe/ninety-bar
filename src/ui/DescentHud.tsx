import { useRef } from 'react'
import { DESCENT } from '../game/config'
import { live } from '../runtime'
import type { GameState } from '../game/types'
import { clamp, useFrameLoop } from './hooks'

const MAX_FALL = 36
/** Brake by here from full speed and the landing is soft with room to spare. */
export const BRAKE_ALTITUDE = 90
const SAFE = DESCENT.hardSpeed

export function DescentHud({ run }: { run: GameState }) {
  const alt = useRef<HTMLSpanElement>(null)
  const fall = useRef<HTMLSpanElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const { craft } = run
  const speed = Math.abs(craft.vy)
  const safe = speed <= SAFE
  const late = craft.altitude < BRAKE_ALTITUDE && !safe

  useFrameLoop(() => {
    const c = live.run.craft
    if (alt.current) alt.current.style.bottom = `${clamp(c.altitude / DESCENT.startAltitude) * 100}%`
    if (fall.current) fall.current.style.bottom = `${clamp(Math.abs(c.vy) / MAX_FALL) * 100}%`
    dot.current?.setAttribute('cx', String(30 + clamp(c.x / DESCENT.maxOffset, -1, 1) * 24))
    dot.current?.setAttribute('cy', String(30 + clamp(c.z / DESCENT.maxOffset, -1, 1) * 24))
  })

  return (
    <>
      <div className="descent left plate" role="img" aria-label={`Altitude ${Math.round(craft.altitude)} metres`}>
        <div className="scale">
          <span className="scale-zone brake" style={{ height: `${(BRAKE_ALTITUDE / DESCENT.startAltitude) * 100}%` }}><b>Brake</b></span>
          <span ref={alt} className="scale-pointer" />
        </div>
        <div className="readout">
          <span className="readout-label">Altitude</span>
          <span className="readout-value">{Math.round(craft.altitude)}<small> m</small></span>
          <span className="readout-label">Over pad</span>
          <svg className="drift" viewBox="0 0 60 60" aria-hidden="true">
            <circle cx="30" cy="30" r="28" /><circle className="pad" cx="30" cy="30" r={(DESCENT.freeOffset / DESCENT.maxOffset) * 24} />
            <path d="M30 2v7M30 51v7M2 30h7M51 30h7" /><circle ref={dot} className="craft" cx="30" cy="30" r="4" />
          </svg>
        </div>
      </div>
      <div className={`descent right plate ${late ? 'late' : ''}`} role="img" aria-label={`Fall speed ${Math.round(speed)} metres a second. Safe below ${SAFE}.`}>
        <div className="readout">
          <span className="readout-label">Fall speed</span>
          <span className="readout-value">{Math.round(speed)}<small> m/s</small></span>
          <span className={`verdict ${safe ? 'safe' : ''}`}>{safe ? 'Soft landing' : late ? 'Too fast to land' : ''}</span>
        </div>
        <div className="scale">
          <span className="scale-zone soft" style={{ height: `${(SAFE / MAX_FALL) * 100}%` }}><b>Safe</b></span>
          <span ref={fall} className="scale-pointer" />
        </div>
      </div>
    </>
  )
}
