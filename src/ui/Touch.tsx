import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { input, live } from '../runtime'
import type { GameState } from '../game/types'
import { DropIcon, FlushIcon, RepairIcon } from './icons'
import { FLUSH_COST } from './labels'
import { firstBroken } from './Prompt'

const DEAD = 0.16

function Stick() {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const pointer = useRef<number | null>(null)

  const move = (e: PointerEvent) => {
    if (pointer.current !== e.pointerId || !base.current) return
    const box = base.current.getBoundingClientRect()
    const r = box.width / 2
    let x = (e.clientX - box.left - r) / (r * 0.72)
    let y = (e.clientY - box.top - r) / (r * 0.72)
    const len = Math.hypot(x, y)
    if (len > 1) { x /= len; y /= len }
    const ease = (v: number) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD))
    input.steer = ease(x)
    input.throttle = -ease(y)
    if (knob.current) knob.current.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`
  }
  const end = (e: PointerEvent) => {
    if (pointer.current !== e.pointerId) return
    pointer.current = null
    input.steer = input.throttle = 0
    if (knob.current) knob.current.style.transform = ''
  }
  return (
    <div ref={base} className="stick" role="group" aria-label="Steering stick"
      onPointerDown={(e) => { if (pointer.current !== null) return; pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span ref={knob} className="knob" />
    </div>
  )
}

function Pad({ className = '', label, onDown, onUp, children, off }: {
  className?: string; label: string; onDown: () => void; onUp?: () => void; children: ReactNode; off?: boolean
}) {
  return (
    <button className={`pad ${className} ${off ? 'off' : ''}`} aria-label={label} tabIndex={-1}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onDown() }}
      onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  )
}

export function Touch({ run }: { run: GameState }) {
  useEffect(() => () => { input.steer = input.throttle = 0; input.action = false }, [])
  if (run.phase !== 'surface' && run.phase !== 'descent') return null
  const surface = run.phase === 'surface'
  const word = !surface ? 'Brake' : run.repair ? 'Strike' : run.nearDeposit !== null ? 'Drill' : run.nearLander ? 'Launch' : 'Drill'
  const idle = surface && !run.repair && run.nearDeposit === null && !run.nearLander
  return (
    <>
      <Stick />
      <div className="pads">
        {surface && (
          <div className="pads-small">
            <Pad label="Repair" className={firstBroken(run) ? 'attention' : ''} off={!firstBroken(run)} onDown={() => { input.repairToggle = true }}><RepairIcon /><span>{run.repair ? 'Leave' : 'Repair'}</span></Pad>
            <Pad label="Flush" off={run.coolant < FLUSH_COST} onDown={() => { input.flush = true }}><FlushIcon /><span>Flush</span></Pad>
            <Pad label="Drop" off={!run.cargo.length} onDown={() => { input.drop = true }}><DropIcon /><span>Drop</span></Pad>
          </div>
        )}
        <Pad label={word} className="main" off={idle}
          onDown={() => { input.action = true; if (live.run.repair) input.repairStrike = true }}
          onUp={() => { input.action = false }}>{word}</Pad>
      </div>
    </>
  )
}
