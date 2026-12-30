import { useRef, useState } from 'react'
import { useApp } from '../../runtime'
import { useFrameLoop, useReducedMotion } from '../hooks'
import { REGIONS, actOf } from '../../game/regions'
import { useMenuKeys } from './nav'
import { actName, Button, Controls, MuteButton, StoryCount } from './shared'

// Mounted turned, so the part of the scale that matters is the part you can see.
const START = -270
const point = (bar: number, r: number) => {
  const a = ((START + bar * 2.6) * Math.PI) / 180
  return [500 + Math.sin(a) * r, 500 - Math.cos(a) * r]
}

/** The name of the game, as an instrument: a gauge that tops out at 100 bar, reading 92. */
function BigGauge() {
  const needle = useRef<SVGGElement>(null)
  const still = useReducedMotion()
  const from = useRef<number | null>(null)
  useFrameLoop((t) => {
    from.current ??= t
    const age = still ? 99 : t - from.current
    const settle = 92 * (1 - Math.exp(-age * 2.4) * Math.cos(age * 5))
    const shake = still ? 0 : (Math.sin(t * 31) + Math.sin(t * 53)) * 0.18
    needle.current?.setAttribute('transform', `rotate(${START + (settle + shake) * 2.6} 500 500)`)
  })
  return (
    <svg className="big-gauge" viewBox="0 0 1000 1000" aria-hidden="true">
      <circle cx="500" cy="500" r="492" className="g-face" />
      <circle cx="500" cy="500" r="478" className="g-ring" />
      {Array.from({ length: 101 }, (_, i) => {
        const major = i % 10 === 0
        const [x1, y1] = point(i, 446)
        const [x2, y2] = point(i, major ? 386 : i % 5 === 0 ? 410 : 424)
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? 'g-major' : 'g-tick'} />
      })}
      {Array.from({ length: 11 }, (_, i) => {
        const [x, y] = point(i * 10, 332)
        return <text key={i} x={x} y={y + 20} textAnchor="middle" className="g-num">{i * 10}</text>
      })}
      <text x="330" y="690" textAnchor="middle" className="g-unit">bar</text>
      <g ref={needle}><path d="M484 590 496 222h8l12 368Z" className="g-needle" /></g>
      <circle cx="500" cy="500" r="42" className="g-hub" />
    </svg>
  )
}

export function Title({ touch }: { touch: boolean }) {
  const { setScreen, meta, resetProgress } = useApp()
  const [confirming, setConfirming] = useState(false)
  const played = meta.runs > 0 || meta.credits > 0
  const region = REGIONS[Math.min(actOf(meta), 4) - 1]
  useMenuKeys((code) => {
    if (code !== 'Escape' || !confirming) return false
    setConfirming(false)
    return true
  })
  return (
    <main className="screen title">
      <BigGauge />
      <div className="title-body">
        <h1>Ninety Bar</h1>
        <p className="premise">Venus is crushing your rover, and something under the rocks is ticking.</p>
        {played && (
          <div className="progress">
            <strong>{actName(meta)}</strong>
            {meta.ending ? <span>Perch is still flying</span> : <StoryCount meta={meta} region={region} />}
          </div>
        )}
        <div className="menu">
          <Button primary onClick={() => setScreen('station')}>{played ? 'Continue' : 'Start'}</Button>
          <MuteButton />
        </div>
        <Controls touch={touch} />
        {played && (
          <div className="record">
            <span>{meta.escapes} of {meta.runs} runs home</span>
            <span>{meta.curios.length} of 16 curios</span>
            <span>Best haul {meta.bestHaul} cr</span>
            {confirming ? (
              <span className="confirm" role="alertdialog" aria-label="Erase progress?">
                Erase everything and start the story again?
                <Button quiet onClick={() => { resetProgress(); setConfirming(false) }}>Erase</Button>
                <Button quiet focus onClick={() => setConfirming(false)}>Keep</Button>
              </span>
            ) : <Button quiet onClick={() => setConfirming(true)}>Reset progress</Button>}
          </div>
        )}
      </div>
    </main>
  )
}
