// Motor: a cog rolls along a toothed rack. Drop it when it is over the gap.
import { useRef } from 'react'
import { fade, move, useMechanism, type RepairOf } from './shared'

const LEFT = 26, SPAN = 348, RACK = 112
const X = (v: number) => LEFT + v * SPAN
const PITCH = 17.4
const RACK_PATH = `M8 154V${RACK + 16}` + Array.from({ length: 22 }, (_, i) => {
  const x = 8 + i * PITCH
  return `L${x.toFixed(1)} ${RACK + 16}l4 -16h5.400l4 16`
}).join('') + `H392V154Z`

export const cog = (teeth: number, inner: number, outer: number) => Array.from({ length: teeth }, (_, i) => {
  const step = (Math.PI * 2) / teeth, a = i * step
  const p = (angle: number, r: number) => `${(Math.sin(angle) * r).toFixed(2)} ${(-Math.cos(angle) * r).toFixed(2)}`
  return `${i ? 'L' : 'M'}${p(a - step * 0.3, inner)}L${p(a - step * 0.17, outer)}L${p(a + step * 0.17, outer)}L${p(a + step * 0.3, inner)}`
}).join('') + 'Z'
const COG = cog(11, 24, 32)

export function Timing({ repair }: { repair: RepairOf<'timing'> }) {
  const carriage = useRef<SVGGElement>(null)
  const wheel = useRef<SVGGElement>(null)
  const zone = useRef<SVGGElement>(null)
  const rack = useRef<SVGGElement>(null)
  const sparks = useRef<SVGPathElement>(null)
  const struck = useRef(repair.needle)
  const last = useRef(-10)

  useMechanism('timing', (r, t, _dt, knock) => {
    if (knock.at !== last.current) { last.current = knock.at; struck.current = r.needle }
    const drop = fade(t, knock.at, 0.22)
    const x = X(r.needle)
    move(carriage.current, x, 52 + drop * (knock.hit ? 24 : 11))
    // Rolling without slipping: the angle is the distance over the radius.
    wheel.current?.setAttribute('transform', `rotate(${((x - LEFT) / 28 * 57.3).toFixed(1)})`)
    move(rack.current, knock.hit ? 0 : Math.sin(t * 75) * drop * 7, knock.hit ? drop * 3 : 0)
    const flash = fade(t, knock.at, 0.3)
    if (sparks.current) {
      sparks.current.style.opacity = String(flash)
      move(sparks.current, X(struck.current), RACK - 2, `scale(${(1.7 - flash * 0.9).toFixed(2)})`)
    }
    const z = zone.current
    if (z) {
      const a = X(r.zoneStart), b = X(r.zoneEnd)
      z.children[0].setAttribute('x', a.toFixed(1)); z.children[0].setAttribute('width', (b - a).toFixed(1))
      z.children[1].setAttribute('x', a.toFixed(1)); z.children[1].setAttribute('width', (b - a).toFixed(1))
      z.classList.toggle('lit', r.needle >= r.zoneStart && r.needle <= r.zoneEnd)
    }
  })

  return (
    <svg className="mech timing" viewBox="0 0 400 160" aria-hidden="true">
      <path className="m-rail" d="M8 52H392" />
      <g ref={rack}>
        <path className="m-steel" d={RACK_PATH} />
        <g ref={zone} className="m-gap">
          <rect className="m-hole" y={RACK - 3} height="24" />
          <rect className="m-zone" y={RACK + 13} height="22" />
        </g>
      </g>
      <path ref={sparks} className="m-spark" d="M-10-6-22-16M10-6 22-16M0-10V-24M-15 0H-28M15 0H28" />
      <g ref={carriage} className="m-cog">
        <path className="m-pin" d="M-3 8H3V58L0 64-3 58Z" />
        <g ref={wheel}><path d={COG} /><circle className="m-cut" r="13" /><path className="m-spokes" d="M0-24V24M-20.800-12 20.800 12M-20.800 12 20.800-12" /></g>
        <circle className="m-hub" r="6" />
      </g>
    </svg>
  )
}
