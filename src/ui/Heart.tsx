// The question at the end of the Rift, and the run home after it.
import { useEffect, useRef } from 'react'
import type { Ending, GameState } from '../game/types'
import { input, live } from '../runtime'
import { HEART } from '../story'
import { playPick } from './audio'
import { chooser, HOLD, pickChoice, resetChooser } from './chooser'
import { useFrameLoop } from './hooks'
import { refreshInput } from './input'

const ORDER: Ending[] = ['answer', 'silence']

export function Question({ touch }: { touch: boolean }) {
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  const last = useRef<Ending | null>(null)
  useEffect(() => {
    resetChooser(true)
    refreshInput()
    return () => { resetChooser(false); refreshInput() }
  }, [])
  useFrameLoop((_, dt) => {
    if (last.current !== chooser.pick) { last.current = chooser.pick; if (chooser.pick) playPick() }
    chooser.progress = chooser.held && chooser.pick ? Math.min(1, chooser.progress + dt / HOLD) : Math.max(0, chooser.progress - dt * 3)
    ORDER.forEach((id, i) => {
      const el = cards.current[i]
      el?.classList.toggle('picked', chooser.pick === id)
      el?.style.setProperty('--hold', String(chooser.pick === id ? chooser.progress : 0))
    })
    if (chooser.progress >= 1) input.choice = chooser.pick
  })
  const release = () => { chooser.held = false }
  return (
    <div className="question" role="group" aria-label="The heart is asking">
      <p className="question-text plate">{HEART.question.map((line) => <span key={line}>{line}</span>)}</p>
      <div className="answers">
        {ORDER.map((id, i) => (
          <button key={id} ref={(el) => { cards.current[i] = el }} className="answer plate" tabIndex={-1}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pickChoice(id); chooser.held = true }}
            onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} onContextMenu={(e) => e.preventDefault()}>
            <i className="answer-hold" />
            <strong>{!touch && <kbd>{i ? '→' : '←'}</kbd>}{HEART.choices[id].label}</strong>
            <span>{HEART.choices[id].text}</span>
          </button>
        ))}
      </div>
      <p className="question-help plate">{touch ? 'Hold one to choose' : <><kbd>←</kbd><kbd>→</kbd> then hold <kbd>Space</kbd></>}</p>
    </div>
  )
}

/** Home, in the largest letters on the screen, and which way it is. */
export function EscapeBanner({ run }: { run: GameState }) {
  const arrow = useRef<SVGSVGElement>(null)
  const metres = useRef<HTMLSpanElement>(null)
  useFrameLoop(() => {
    const { rover } = live.run
    const turn = Math.atan2(-rover.x, rover.z) - rover.heading
    if (arrow.current) arrow.current.style.transform = `rotate(${turn}rad)`
    if (metres.current) metres.current.textContent = `${Math.round(Math.hypot(rover.x, rover.z))} m`
  })
  return (
    <div className="escape" role="status" aria-label="Get to the lander">
      <svg ref={arrow} width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500 22 13h-6v9H8v-9H2Z" fill="currentColor" /></svg>
      <span ref={metres} className="escape-metres" />
      <span className="escape-word">{run.nearLander ? 'Launch' : 'Get home'}</span>
    </div>
  )
}
