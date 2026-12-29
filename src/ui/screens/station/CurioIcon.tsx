import type { ReactNode } from 'react'

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const cut = { fill: 'none', stroke: '#17100b', strokeWidth: 1.5 } as const

/** Drawn in a 24 box, like the samples. */
const SHAPE: Record<string, ReactNode> = {
  'probe-lens': <><ellipse cx="12" cy="12" rx="9" ry="8" {...line} /><path d="M7 14q4 3 8-1t2-5" {...line} /></>,
  'melted-coin': <><path d="M4 9a8 7 0 0 1 16 0c1 4-2 5-2 9 0 3-3 3-3 0 0-2-2-2-2 0 0 4-4 4-4 0 0-3-6-5-5-9Z" fill="currentColor" /><path d="M9 9.500h6" {...cut} /></>,
  'round-stone': <circle cx="12" cy="12" r="8" fill="currentColor" />,
  'old-parachute-ring': <><circle cx="12" cy="14" r="7" {...line} /><circle cx="12" cy="14" r="3.500" {...line} strokeWidth={1.500} /><path d="M12 7V2" {...line} /></>,
  'chess-piece': <><path d="M12 2c4 4 5 7 2 11l1.500 5h-7L10 13C7 9 8 6 12 2ZM6 19h12v3H6Z" fill="currentColor" /><path d="m12 6 2.500 3" {...cut} /></>,
  'lantern-mug': <><path d="M4 5h11v15H4Z" fill="currentColor" /><path d="M15 9h3.500a1.500 1.500 0 0 1 1.500 1.500v3a1.500 1.500 0 0 1-1.500 1.500H15" {...line} /></>,
  glove: <path d="M7 21v-6l-4-4 2-2 3 2.500V5a1.500 1.500 0 0 1 3 0v-1a1.500 1.500 0 0 1 3 0v1a1.500 1.500 0 0 1 3 0v2a1.500 1.500 0 0 1 2.500 1v7L17 21Z" fill="currentColor" />,
  'birthday-tape': <><path d="M2 6h20v13H2Z" {...line} /><circle cx="8" cy="12" r="2" fill="currentColor" /><circle cx="16" cy="12" r="2" fill="currentColor" /><path d="M7 19l1.500-3h7L17 19" {...line} strokeWidth={1.500} /></>,
  'tide-stone': <><path d="M3 6l17-2 1 14-18 2Z" fill="currentColor" /><path d="M3 9l17.500-2M3 12l17.500-2M3 15l18-2" {...cut} /></>,
  tooth: <path d="M6 3c9-1 13 7 12 18-2-6-5-9-12-10Z" fill="currentColor" />,
  'mirror-frost': <><path d="M4 20C4 9 10 3 20 4" {...line} strokeWidth={3} /><path d="M10 20c0-6 3-10 10-10M16 20c0-3 1-4 4-4" {...line} strokeWidth={1.500} /></>,
  'survey-stake': <path d="M11 22V2l9 4-9 4M7 22h8" {...line} />,
  'voss-tag': <><path d="M3 9h18v11H3Z" fill="currentColor" /><path d="M8 9 12 2l4 7" {...line} /><path d="M6.500 13h11M6.500 16.500h6" {...cut} /></>,
  'small-casing': <><path d="M12 5c5 0 8 3 7 8s-4 6-8 6-7-3-6-8 3-6 7-6Z" {...line} /><path d="M12 9c3 0 4 2 3.500 4.500S13 16 11.500 16 9 14.500 9 12.500 10 9 12 9Z" {...line} strokeWidth={1.500} /></>,
  'warm-stone': <><path d="M5 17c-1-5 3-8 7-8s8 3 7 8Z" fill="currentColor" /><path d="M8 5q-1-1.500 0-3M12 5q-1-1.500 0-3M16 5q-1-1.500 0-3M4 21h16" {...line} strokeWidth={1.600} /></>,
  'fourth-chair': <path d="M7 2v12h10v8M7 14v8M7 6h1M17 14V9" {...line} strokeWidth={2.400} />,
}
export function CurioIcon({ id, size = 24 }: { id: string; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{SHAPE[id] ?? <circle cx="12" cy="12" r="5" {...line} />}</svg>
}
