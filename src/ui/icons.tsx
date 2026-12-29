import type { ReactNode } from 'react'
import type { JobKind, PartId, SampleKind, ToolId } from '../game/types'

function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{children}</svg>
}
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** Shapes differ in outline as well as tone, so kinds read without colour. */
export const SAMPLE_SHAPE: Record<SampleKind, ReactNode> = {
  // a hexagonal basalt column
  basalt: <><path d="M12 2.5 20 7v10l-8 4.5L4 17V7Z" fill="currentColor" /><path d="M4.5 7.3 12 11.5l7.5-4.2M12 11.5V21" fill="none" stroke="#17100b" strokeWidth="1.6" /></>,
  // a conchoidal shard
  glass: <><path d="M14.5 1.5 20 13l-7.5 9.5L4 15Z" fill="currentColor" /><path d="M14.5 1.5 11 13l1.5 9.5M11 13 4 15M11 13l9 0" fill="none" stroke="#17100b" strokeWidth="1.4" /></>,
  // a six-armed crystal
  frost: <path d="M12 2v20M3.4 7l17.2 10M20.6 7 3.4 17M9 3.8l3 2.6 3-2.6M9 20.2l3-2.6 3 2.6" {...line} />,
  // two pyrite cubes grown into each other
  sulfide: <><path d="M3 9h11v11H3Z" fill="currentColor" /><path d="M10 3h11v11H10Z" fill="currentColor" stroke="#17100b" strokeWidth="1.6" /><path d="M13 6.500h5M13 10h5M6 17h4.500" stroke="#17100b" strokeWidth="1.4" fill="none" /></>,
  // a long prism with pointed ends
  zircon: <><path d="M12 1 17.500 7v10L12 23 6.500 17V7Z" fill="currentColor" /><path d="M6.500 7h11M6.500 17h11M12 1v22" stroke="#17100b" strokeWidth="1.4" fill="none" /></>,
  // a slab with a tide in it
  ripple: <><path d="M2 5h20v14H2Z" fill="currentColor" /><path d="M3 9.500q3-3 6 0t6 0 6 0M3 14.500q3-3 6 0t6 0 6 0" fill="none" stroke="#17100b" strokeWidth="1.8" /></>,
  // two reels in a case
  recorder: <><path d="M2.500 5h19v14h-19Z" {...line} /><circle cx="8" cy="11" r="2.300" fill="currentColor" /><circle cx="16" cy="11" r="2.300" fill="currentColor" /><path d="M8 15.500h8" {...line} strokeWidth={1.800} /></>,
  // a wedge with growth rings
  keystone: <><path d="M4 3h16l-4 18H8Z" {...line} /><path d="M7.500 8.500q4.500 3 9 0M8.700 13.500q3.300 2.400 6.600 0" {...line} strokeWidth={1.800} /></>,
  // three open rings with something off-centre inside
  signal: <><path d="M12 2a10 10 0 1 1-7.1 2.9" {...line} /><path d="M12.5 6.8a5.6 5.6 0 1 1-5 3" {...line} /><circle cx="13.4" cy="12.6" r="2" fill="currentColor" /></>,
}

export function SampleIcon({ kind, size }: { kind: SampleKind; size?: number }) {
  return <Svg size={size}><g className={`kind-${kind}`}>{SAMPLE_SHAPE[kind]}</g></Svg>
}

const PART_SHAPE: Record<PartId, ReactNode> = {
  seal: <><circle cx="12" cy="12" r="8.5" {...line} /><circle cx="12" cy="12" r="4" {...line} /></>,
  cooler: <path d="M3 6h15a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h15" {...line} />,
  motor: <><circle cx="12" cy="12" r="5" {...line} /><path d="M12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5M5.3 5.3l3.1 3.1M15.6 15.6l3.1 3.1M18.7 5.3l-3.1 3.1M8.4 15.6l-3.1 3.1" {...line} /></>,
  antenna: <path d="M12 10v11M5 3l7 7 7-7M8 21h8" {...line} />,
  drill: <path d="M7 3h10v5H7ZM8.5 8 10 14h4l1.5-6M10 14l2 7.5L14 14M9.5 11h5" {...line} />,
}
export function PartIcon({ id, size }: { id: PartId; size?: number }) {
  return <Svg size={size}>{PART_SHAPE[id]}</Svg>
}

export const PauseIcon = () => <Svg><path d="M8 5v14M16 5v14" {...line} strokeWidth={3.4} /></Svg>
export const SoundIcon = ({ muted }: { muted: boolean }) => (
  <Svg><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" />
    {muted ? <path d="m15.5 9.5 5 5m0-5-5 5" {...line} /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" {...line} />}
  </Svg>
)
export const FlushIcon = () => <Svg size={24}><path d="M12 3c4 5 6 7.700 6 11a6 6 0 0 1-12 0c0-3.300 2-6 6-11Z" {...line} /><path d="M12 10v7m-3-3 3 3 3-3" {...line} /></Svg>
export const RepairIcon = () => <Svg size={24}><path d="M20.500 7.500a5 5 0 0 1-6.700 5.600L7 20a2.100 2.100 0 0 1-3-3l6.900-6.800a5 5 0 0 1 5.600-6.700L13.700 6.300l.6 3.400 3.400.6Z" {...line} /></Svg>
export const DropIcon = () => <Svg size={24}><path d="M4 9V4h16v5M12 8v12m-5-5 5 5 5-5" {...line} /></Svg>

/** Marks used on the strip, drawn in a 24 box like the samples. */
export const CURIO_SHAPE = <><circle cx="12" cy="12" r="4" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" {...line} /></>
export const BOLT_SHAPE = <path d="M14 1 5 13.500h5.500L9 23l10-13.500h-6Z" fill="currentColor" />
export const HEART_SHAPE = <><circle cx="12" cy="12" r="10" {...line} /><path d="M12 5.500q5 6.500 0 13-5-6.500 0-13Z" fill="currentColor" /></>

const TOOL_SHAPE: Record<ToolId, ReactNode> = {
  // a nozzle and a rising blob
  foam: <><path d="M3 20h7v-6l3-3M5 14h5" {...line} /><circle cx="16" cy="7" r="4" {...line} /><circle cx="20" cy="13" r="2" fill="currentColor" /><circle cx="10.500" cy="4.500" r="1.800" fill="currentColor" /></>,
  jets: <path d="M4 5l7 7-7 7M12.500 5l7 7-7 7" {...line} strokeWidth={2.800} />,
  flare: <><path d="M12 21v-8" {...line} /><circle cx="12" cy="8.500" r="2.600" fill="currentColor" /><path d="M12 1.500v2M5 8.500h2M17 8.500h2M7 3.500l1.500 1.500M17 3.500 15.500 5M8 21h8" {...line} /></>,
  anchor: <path d="M12 7.500V21M12 7.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM7.500 11h9M4 14q1 7 8 7t8-7" {...line} />,
  kite: <><path d="M13 2 20 9l-9 6-2-8Z" {...line} /><path d="M11 15q-5 0-4 3.500T3 22M13 2l-2 13M20 9 9 7" {...line} strokeWidth={1.700} /></>,
}
export function ToolIcon({ id, size }: { id: ToolId; size?: number }) {
  return <Svg size={size}>{TOOL_SHAPE[id]}</Svg>
}

const JOB_SHAPE: Record<JobKind, ReactNode> = {
  bring: <path d="M4 9V20h16V9M12 2v11m-4.500-4.500L12 13l4.500-4.500" {...line} />,
  fast: <><circle cx="12" cy="13.500" r="8" {...line} /><path d="M12 13.500V9M9 2h6" {...line} /></>,
  cool: <path d="M9.500 14V5a2.500 2.500 0 0 1 5 0v9a4.500 4.500 0 1 1-5 0ZM12 9v8" {...line} />,
  steady: <path d="M20.500 7.500a5 5 0 0 1-6.700 5.600L7 20a2.100 2.100 0 0 1-3-3l6.900-6.800a5 5 0 0 1 5.600-6.700L13.700 6.300l.6 3.400 3.400.6Z" {...line} />,
  scout: <path d="M5 22V3l14 4.500L5 12" {...line} />,
}
export function JobIcon({ kind, size }: { kind: JobKind; size?: number }) {
  return <Svg size={size}>{JOB_SHAPE[kind]}</Svg>
}
