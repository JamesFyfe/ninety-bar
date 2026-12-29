// Drill: five loose cutters. Press the way each one points and it drops into the bit.
import { useRef } from 'react'
import type { Dir } from '../../game/types'
import { ease, fade, move, useMechanism, type RepairOf } from './shared'

const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 }
const TOOTH = 'M0-25 22 0H10V21H-10V0H-22Z'
const X = (i: number, n: number) => 200 + (i - (n - 1) / 2) * 74

export function Teeth({ repair }: { repair: RepairOf<'teeth'> }) {
  const n = repair.sequence.length
  const teeth = useRef<(SVGGElement | null)[]>([])
  const pose = useRef(repair.sequence.map((d) => ({ y: 46, turn: TURN[d], size: 0.8 })))
  const fuse = useRef<SVGRectElement>(null)
  const spark = useRef<SVGCircleElement>(null)
  const head = useRef<SVGGElement>(null)
  const seen = useRef(repair.sequence)

  useMechanism('teeth', (r, t, dt, knock) => {
    // A new row pops up out of the sockets.
    if (seen.current !== r.sequence) {
      seen.current = r.sequence
      pose.current = r.sequence.map((d) => ({ y: 80, turn: TURN[d], size: 0.4 }))
    }
    const shake = knock.hit ? 0 : fade(t, knock.at, 0.4)
    move(head.current, Math.sin(t * 66) * shake * 9, 0)
    r.sequence.forEach((d, i) => {
      const p = pose.current[i] ??= { y: 46, turn: TURN[d], size: 0.8 }
      const done = i < r.at, now = i === r.at
      // A seated cutter turns its edge outward, the short way round.
      const upright = TURN[d] > 180 ? 360 : 0
      p.y = ease(p.y, done ? 90 : 46, done ? 22 : 14, dt)
      p.turn = done ? ease(p.turn, upright, 20, dt) : TURN[d]
      p.size = ease(p.size, done ? 0.9 : now ? 1.28 + Math.sin(t * 9) * 0.05 : 0.8, 18, dt)
      const el = teeth.current[i]
      move(el, X(i, r.sequence.length), p.y, `rotate(${p.turn.toFixed(1)}) scale(${p.size.toFixed(3)})`)
      if (el) el.dataset.state = done ? 'done' : now ? 'now' : ''
    })
    const left = Math.max(0, r.timeLeft / r.timeMax)
    fuse.current?.setAttribute('width', (left * 372).toFixed(1))
    if (spark.current) {
      spark.current.setAttribute('cx', (14 + left * 372).toFixed(1))
      spark.current.setAttribute('r', (5 + Math.sin(t * 40) * 1.6 + (left < 0.35 ? 2 : 0)).toFixed(1))
    }
  })

  return (
    <svg className="mech teeth" viewBox="0 0 400 160" aria-hidden="true">
      <g ref={head}>
        {repair.sequence.map((d, i) => (
          <g key={i} ref={(el) => { teeth.current[i] = el }} className="m-tooth" transform={`translate(${X(i, n)} 46) rotate(${TURN[d]}) scale(.8)`}><path d={TOOTH} /></g>
        ))}
        <path className="m-steel" d="M10 98H390L372 134H28Z" />
        <path className="m-groove" d="M22 122H378" />
        {repair.sequence.map((_, i) => <path key={i} className="m-socket" d={`M${X(i, n) - 15} 98h30v7h-30Z`} />)}
      </g>
      <rect className="m-hole" x="14" y="145" width="372" height="8" rx="2" />
      <rect ref={fuse} className="m-zone" x="14" y="145" width="372" height="8" rx="2" />
      <circle ref={spark} className="m-ember" cy="149" r="5" />
    </svg>
  )
}
