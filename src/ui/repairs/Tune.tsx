// Antenna: a scope and a dial. Your wave stretches as you turn; lay it over the station's and hold still.
import { useRef } from 'react'
import { input } from '../../runtime'
import { ease, useMechanism, type RepairOf } from './shared'

const W = 262, MID = 78, N = 76
const RING = 'M0-50A50 50 0 1 1-.01-50'
/** Both waves are pinned at the left edge, so a wrong pitch drifts apart like two clocks. */
function wave(pitch: number, t: number, rough: number) {
  const cycles = 1.5 + pitch * 4.2
  let d = ''
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const y = MID + Math.sin(u * cycles * Math.PI * 2 - 1.2) * (38 + 5 * Math.sin(t * 1.3)) + (rough ? (Math.random() - 0.5) * rough : 0)
    d += `${i ? 'L' : 'M'}${(14 + u * W).toFixed(1)} ${y.toFixed(1)}`
  }
  return d
}

export function Tune({ repair }: { repair: RepairOf<'tune'> }) {
  const theirs = useRef<SVGPathElement>(null)
  const mine = useRef<SVGPathElement>(null)
  const knob = useRef<SVGGElement>(null)
  const ring = useRef<SVGPathElement>(null)
  const push = useRef<SVGGElement>(null)
  const root = useRef<SVGSVGElement>(null)
  const turn = useRef(repair.dial)

  useMechanism('tune', (r, t, dt) => {
    const off = 1 - Math.max(0, Math.min(1, r.match))
    theirs.current?.setAttribute('d', wave(r.target, t, 0))
    mine.current?.setAttribute('d', wave(r.dial, t, off * 5))
    turn.current = ease(turn.current, r.dial, 24, dt)
    knob.current?.setAttribute('transform', `rotate(${(-135 + turn.current * 270).toFixed(1)})`)
    ring.current?.setAttribute('stroke-dasharray', `${(Math.max(0, Math.min(1, r.progress)) * 100).toFixed(1)} 200`)
    push.current?.setAttribute('data-way', input.steer < -0.05 ? 'left' : input.steer > 0.05 ? 'right' : '')
    root.current?.classList.toggle('locked', r.match > 0.85)
  })

  return (
    <svg ref={root} className="mech tune" viewBox="0 0 400 160" aria-hidden="true">
      <rect className="m-screen" x="8" y="12" width="274" height="134" rx="10" />
      <path className="m-grid" d={Array.from({ length: 7 }, (_, i) => `M${8 + (i + 1) * 34.25} 13V145`).join('') + [45, 78, 111].map((v) => `M9 ${v}H281`).join('')} />
      <path ref={theirs} className="m-theirs" />
      <path ref={mine} className="m-mine" />
      <g transform="translate(341 78)">
        <path className="m-ring" d={RING} />
        <path ref={ring} className="m-ring-fill" d={RING} pathLength={100} strokeDasharray="0 200" />
        <g ref={knob}>
          <path className="m-knob" d={Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 36 : 39; return `${i ? 'L' : 'M'}${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}` }).join('') + 'Z'} />
          <path className="m-mark" d="M0-33V-12" />
        </g>
        <g ref={push} className="m-push"><path className="to-left" d="M-34 60-46 66l12 6" /><path className="to-right" d="M34 60 46 66l-12 6" /></g>
      </g>
    </svg>
  )
}
