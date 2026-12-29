// Seal: a screw press. The bolt winds down into the flange; stop its collar inside the amber window.
import { useRef } from 'react'
import { fade, move, useMechanism, type RepairOf } from './shared'

const TOP = 34, DEPTH = 74, PLATE = 122
const y = (pressure: number) => TOP + pressure * DEPTH
const X = (i: number, n: number) => 200 + (i - (n - 1) / 2) * 118

export function Clamp({ repair }: { repair: RepairOf<'clamp'> }) {
  const n = repair.hitsNeeded
  const active = useRef<SVGGElement>(null)
  const facets = useRef<(SVGPathElement | null)[]>([])
  const thread = useRef<SVGPathElement>(null)
  const window_ = useRef<SVGGElement>(null)
  const steam = useRef<(SVGPathElement | null)[]>([])
  const root = useRef<SVGSVGElement>(null)

  useMechanism('clamp', (r, t, _dt, knock) => {
    const inside = r.pressure >= r.lo && r.pressure <= r.hi
    const slip = knock.hit ? 0 : fade(t, knock.at, 0.4)
    const strain = r.holding ? 0.4 + r.pressure * r.pressure * 2.6 : 0
    const x = X(Math.min(r.hits, n - 1), n)
    move(active.current, x + Math.sin(t * 83) * strain * 0.7 + Math.sin(t * 60) * slip * 9, y(r.pressure))
    // Turning is what makes a hexagon read as a bolt: its edges travel across the head.
    const turn = r.pressure * 7
    facets.current.forEach((el, i) => {
      const a = ((turn + i * (Math.PI / 3)) % Math.PI + Math.PI) % Math.PI
      el?.setAttribute('d', `M${(Math.cos(a) * 25).toFixed(1)} -27V-4`)
    })
    thread.current?.setAttribute('stroke-dashoffset', (-r.pressure * 60).toFixed(1))
    const w = window_.current
    if (w) {
      move(w, x, 0)
      const band = w.children[0], edge = w.children[1]
      band.setAttribute('y', y(r.lo).toFixed(1))
      band.setAttribute('height', (y(r.hi) - y(r.lo)).toFixed(1))
      edge.setAttribute('d', `M-50 ${y(r.lo).toFixed(1)}H50M-50 ${y(r.hi).toFixed(1)}H50`)
    }
    steam.current.forEach((el, i) => {
      if (!el) return
      const leak = i < r.hits ? 0 : i === r.hits ? 1 - r.pressure * 0.8 : 1
      el.style.opacity = String(leak * (0.55 + 0.3 * Math.sin(t * 19 + i * 2)))
      el.setAttribute('stroke-dashoffset', (-t * 90 - i * 13).toFixed(1))
    })
    if (root.current) root.current.dataset.now = inside ? 'in' : r.holding ? 'held' : ''
    const overlay = root.current?.closest<HTMLElement>('.repair')
    if (overlay) overlay.dataset.now = inside ? 'in' : ''
  })

  return (
    <svg ref={root} className="mech clamp" viewBox="0 0 400 160" aria-hidden="true">
      <clipPath id="clamp-cut"><rect x="0" y="-20" width="400" height={PLATE + 40} /></clipPath>
      {/* the window comes first, so the bolt passes in front of it */}
      <g ref={window_}>
        <rect className="m-zone" x="-50" width="100" y={y(repair.lo)} height={y(repair.hi) - y(repair.lo)} />
        <path className="m-line thick" />
        <path className="m-tick" d={Array.from({ length: 9 }, (_, i) => `M-50 ${TOP + (i / 8) * DEPTH}h${i % 4 ? 7 : 12}`).join('')} />
        <path className="m-strip" d={`M-50 ${TOP + DEPTH}H50`} />
      </g>
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <path ref={(el) => { steam.current[i] = el }} className="m-steam" d={`M${X(i, n) - 20} ${PLATE + 11}q-16-6-27 2M${X(i, n) + 20} ${PLATE + 11}q16-6 27 2`} />
          {i !== repair.hits && <g transform={`translate(${X(i, n)} ${i < repair.hits ? y((repair.lo + repair.hi) / 2) : TOP - 8})`} className={i < repair.hits ? 'm-set' : 'm-idle'}><Bolt /></g>}
        </g>
      ))}
      <g clipPath="url(#clamp-cut)">
        <g ref={active} className="m-active">
          <Bolt threadRef={thread} />
          {[0, 1, 2].map((i) => <path key={i} ref={(el) => { facets.current[i] = el }} className="m-facet" />)}
        </g>
      </g>
      <path className="m-steel" d={`M14 ${PLATE}H386V${PLATE + 9}H14Z`} />
      <path className="m-rubber" d={`M22 ${PLATE + 9}H378V${PLATE + 15}H22Z`} />
      <path className="m-steel" d={`M14 ${PLATE + 15}H386V${PLATE + 28}H14Z`} />
    </svg>
  )
}

function Bolt({ threadRef }: { threadRef?: React.Ref<SVGPathElement> }) {
  return (
    <>
      <path className="m-shank" d="M-11 0H11V60H-11Z" />
      <path ref={threadRef} className="m-thread" d="M0 4V60" strokeDasharray="3.500 4" />
      <path className="m-head" d="M-25-24q0-5 5-5H20q5 0 5 5V-4H-25Z" />
      <path className="m-collar" d="M-33-4H33V3H-33Z" />
    </>
  )
}
