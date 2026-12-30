// Which controls the player has in their hands, so every hint names a button they can see.
import { useSyncExternalStore } from 'react'
import { useCoarse } from './hooks'

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'back' | 'start'
/** By position, as the standard layout numbers them: `a` is always the bottom button, whatever is printed on it. */
const PRINTED: Record<'xbox' | 'sony' | 'nintendo', Record<PadButton, string>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu' },
  sony: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options' },
  nintendo: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', back: '−', start: '+' },
}
type Make = keyof typeof PRINTED
const makeOf = (id: string): Make =>
  /054c|sony|playstation|dualshock|dualsense/i.test(id) ? 'sony' : /057e|nintendo|joy-con|^pro controller/i.test(id) ? 'nintendo' : 'xbox'

/** The make of the controller in use, or null while keys or touch are. */
let current: Make | null = null
const listeners = new Set<() => void>()
export const padInUse = () => current
/** Call with the controller's id when it is used, or null when anything else is. */
export function setPadInUse(id: string | null) {
  const next = id === null ? null : makeOf(id)
  if (next === current) return
  current = next
  listeners.forEach((fn) => fn())
}

/** What is printed on each button of the controller in use, or null when there is none. */
export function usePadNames() {
  const make = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, padInUse)
  return make && PRINTED[make]
}
/** Thumbs on glass: a touch device whose player has not picked up a controller. */
export function useTouch() {
  const coarse = useCoarse()
  return !usePadNames() && coarse
}

/** The controller button that does what a key does. */
export const PAD_FOR: Record<string, PadButton> = { Space: 'a', R: 'x', F: 'y', Q: 'b', 1: 'lb', 2: 'rb', Esc: 'start', G: 'start', M: 'back' }
