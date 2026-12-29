import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { input, live } from '../runtime'
import type { Dir, GameState } from '../game/types'
import { DropIcon, FlushIcon, RepairIcon, ToolIcon } from './icons'
import { firstBroken, FLUSH_COST, isChoosing, TOOL_NAME } from './labels'
import { toolState } from './Tools'

const DEAD = 0.16

function Stick({ mode }: { mode: 'drive' | 'dial' | 'idle' }) {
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
    <div ref={base} className={`stick ${mode}`} role="group" aria-label="Steering stick"
      onPointerDown={(e) => { if (pointer.current !== null) return; pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {mode === 'dial' && <svg className="stick-ways" viewBox="0 0 132 132" aria-hidden="true"><path d="M24 54 12 66l12 12M108 54l12 12-12 12" /></svg>}
      <span ref={knob} className="knob" />
    </div>
  )
}

function Pad({ className = '', label, onDown, onUp, children, off, style }: {
  style?: CSSProperties
  className?: string; label: string; onDown: () => void; onUp?: () => void; children: ReactNode; off?: boolean
}) {
  return (
    <button className={`pad ${className} ${off ? 'off' : ''}`} aria-label={label} tabIndex={-1} style={style}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onDown() }}
      onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp} onContextMenu={(e) => e.preventDefault()}>
      {children}
    </button>
  )
}

const DIRS: [Dir, string][] = [['up', 'M12 4 21 15H3Z'], ['left', 'M4 12 15 3v18Z'], ['right', 'M20 12 9 3v18Z'], ['down', 'M12 20 3 9h18Z']]

/** What the big button does right now, or null when it has nothing to do. */
function mainWord(run: GameState): string | null {
  if (run.phase === 'descent') return 'Brake'
  if (run.repair) return run.repair.kind === 'clamp' ? 'Clamp' : 'Strike'
  if (run.nearCurio) return 'Take'
  if (run.nearDeposit !== null) return 'Drill'
  if (run.nearHeart && run.heart?.stage === 'sealed') return 'Open'
  return run.nearLander ? 'Launch' : null
}

export function Touch({ run }: { run: GameState }) {
  useEffect(() => () => { input.steer = input.throttle = 0; input.action = false }, [])
  if (run.phase !== 'surface' && run.phase !== 'descent') return null
  const surface = run.phase === 'surface'
  const game = run.repair?.kind
  const dial = game === 'bleed' || game === 'tune'
  const word = mainWord(run)
  if (isChoosing(run)) return <Stick mode="drive" />
  return (
    <>
      <Stick mode={dial ? 'dial' : game ? 'idle' : 'drive'} />
      <div className="pads">
        {surface && (
          <div className="pads-small">
            <Pad label="Repair" className={firstBroken(run) ? 'attention' : ''} off={!firstBroken(run)} onDown={() => { input.repairToggle = true }}><RepairIcon /><span>{run.repair ? 'Leave' : 'Repair'}</span></Pad>
            <Pad label="Flush" off={run.coolant < FLUSH_COST} onDown={() => { input.flush = true }}><FlushIcon /><span>Flush</span></Pad>
            {!game && <Pad label="Drop" off={!run.cargo.length} onDown={() => { input.drop = true }}><DropIcon /><span>Drop</span></Pad>}
          </div>
        )}
        {game === 'teeth' ? (
          <div className="dpad" role="group" aria-label="Directions">
            {DIRS.map(([d, path]) => (
              <Pad key={d} label={d} className={`dir ${d}`} onDown={() => { input.repairKey = d }}>
                <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d={path} fill="currentColor" /></svg>
              </Pad>
            ))}
          </div>
        ) : (
          <div className="pads-main">
            {surface && run.tools.length > 0 && (
              <div className="pads-tools">
                {run.tools.map((t, i) => {
                  const s = toolState(run, t)
                  return (
                    <Pad key={t.id} label={s.label} style={s.style} className={`tool-pad ${s.active ? 'active' : ''}`} off={!s.ready && !s.active} onDown={() => { input.tool = i as 0 | 1 }}>
                      <i className="sweep" /><ToolIcon id={t.id} size={24} /><span>{TOOL_NAME[t.id]}</span>
                    </Pad>
                  )
                })}
              </div>
            )}
            {!dial && (
              <Pad label={word ?? 'Drill'} className="main" off={!word}
                onDown={() => { input.action = true; if (live.run.repair) input.repairStrike = true }}
                onUp={() => { input.action = false }}>{word ?? 'Drill'}</Pad>
            )}
          </div>
        )}
      </div>
    </>
  )
}
