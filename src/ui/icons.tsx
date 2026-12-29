import type { ReactNode } from 'react'
import type { PartId, SampleKind } from '../game/types'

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
  sulfide: <path d="M4 4h16v16H4Z" fill="currentColor" />,
  zircon: <path d="M12 2 19 8v8l-7 6-7-6V8Z" fill="currentColor" />,
  ripple: <path d="M2 8q5-5 10 0t10 0M2 16q5-5 10 0t10 0" {...line} />,
  recorder: <path d="M4 6h16v12H4ZM9 12h6" {...line} />,
  keystone: <path d="M7 3h10l4 18H3Z" {...line} />,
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
