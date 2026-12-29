// Cooler: a sight glass. Lean the bubble back between the brass collars and the line above runs clear.
import { useRef } from 'react'
import { input } from '../../runtime'
import { ease, move, useMechanism, type RepairOf } from './shared'

const LEFT = 48, SPAN = 304, MID = 112
const X = (v: number) => LEFT + v * SPAN
const COIL = 'M14 22H352a11 11 0 0 1 0 22H34a11 11 0 0 0 0 22H386'

export function Bleed({ repair }: { repair: RepairOf<'bleed'> }) {
  const glass = useRef<SVGGElement>(null)
  const bubble = useRef<SVGGElement>(null)
  const body = useRef<SVGEllipseElement>(null)
  const small = useRef<(SVGCircleElement | null)[]>([])
  const collars = useRef<SVGGElement>(null)
  const left = useRef<SVGGElement>(null)
  const right = useRef<SVGGElement>(null)
  const rails = useRef<SVGPathElement>(null)
  const line = useRef<SVGPathElement>(null)
  const air = useRef<SVGPathElement>(null)
  const push = useRef<SVGGElement>(null)
  const s = useRef({ tilt: 0, last: repair.bubble, v: 0 })

  useMechanism('bleed', (r, t, dt, knock) => {
    const inside = Math.abs(r.bubble - r.band) <= r.halfWidth
    const m = s.current
    m.tilt = ease(m.tilt, input.steer, 9, dt)
    m.v = ease(m.v, dt > 0 ? (r.bubble - m.last) / dt : 0, 12, dt)
    m.last = r.bubble
    const bang = t - knock.at < 0.35 && !knock.hit ? Math.sin(t * 70) * 5 : 0
    // The end you lean away from rises, and the bubble goes there.
    glass.current?.setAttribute('transform', `rotate(${(-m.tilt * 3.2).toFixed(2)} 200 ${MID}) translate(${bang.toFixed(1)} 0)`)
    move(bubble.current, X(r.bubble), MID - 2 + Math.sin(t * 5) * 1.2)
    const stretch = Math.min(9, Math.abs(m.v) * 13)
    body.current?.setAttribute('rx', (17 + stretch + Math.sin(t * 9) * 0.9).toFixed(2))
    body.current?.setAttribute('ry', (13.5 - stretch * 0.4 + Math.sin(t * 9 + 2) * 0.9).toFixed(2))
    small.current.forEach((el, i) => {
      const lag = (i + 1) * 13
      el?.setAttribute('cx', (-Math.sign(m.v || 1) * (14 + lag * Math.min(1, Math.abs(m.v) * 3))).toFixed(1))
      el?.setAttribute('cy', (Math.sin(t * 6 + i * 2) * 5).toFixed(1))
    })
    const a = X(r.band - r.halfWidth), b = X(r.band + r.halfWidth)
    move(left.current, a, MID); move(right.current, b, MID)
    rails.current?.setAttribute('d', `M${a.toFixed(1)} ${MID - 32}H${b.toFixed(1)}M${a.toFixed(1)} ${MID + 32}H${b.toFixed(1)}`)
    collars.current?.classList.toggle('lit', inside)
    const p = Math.max(0, Math.min(1, r.progress))
    line.current?.setAttribute('stroke-dasharray', `${(p * 100).toFixed(2)} 200`)
    air.current?.setAttribute('stroke-dashoffset', (-t * (inside ? 26 : 7)).toFixed(1))
    push.current?.setAttribute('data-way', input.steer < -0.05 ? 'left' : input.steer > 0.05 ? 'right' : '')
  })

  return (
    <svg className="mech bleed" viewBox="0 0 400 160" aria-hidden="true">
      <path className="m-pipe" d={COIL} />
      <path ref={air} className="m-air" d={COIL} strokeDasharray="1 11" />
      <path ref={line} className="m-coolant" d={COIL} pathLength={100} strokeDasharray="0 200" />
      <g ref={glass}>
        <rect className="m-steel" x="14" y={MID - 26} width="372" height="52" rx="6" />
        <rect className="m-glass" x="30" y={MID - 19} width="340" height="38" rx="19" />
        <path className="m-stop" d={`M31 ${MID}a19 19 0 0 1 12-17v34a19 19 0 0 1-12-17ZM369 ${MID}a19 19 0 0 0-12-17v34a19 19 0 0 0 12-17Z`} />
        <g ref={bubble} className="m-bubble">
          {[0, 1].map((i) => <circle key={i} ref={(el) => { small.current[i] = el }} r={4 - i * 1.4} />)}
          <ellipse ref={body} rx="17" ry="13.500" />
          <path d="M-8-5q4-4 9-3.500" />
        </g>
        <path className="m-shine" d={`M46 ${MID - 13}H354`} />
        <g ref={collars} className="m-collars">
          <path ref={rails} />
          <g ref={left}><rect x="-5" y="-32" width="10" height="64" rx="2" /></g>
          <g ref={right}><rect x="-5" y="-32" width="10" height="64" rx="2" /></g>
        </g>
      </g>
      <g ref={push} className="m-push"><path className="to-left" d={`M10 ${MID - 9} 2 ${MID}l8 9`} /><path className="to-right" d={`M390 ${MID - 9}l8 9-8 9`} /></g>
    </svg>
  )
}
