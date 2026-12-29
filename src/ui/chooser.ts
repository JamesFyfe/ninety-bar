// The choice at the heart, shared by keys and thumbs. Nothing is picked until the player picks it, and
// nothing is decided until it has been held.
import type { Ending } from '../game/types'

export const HOLD = 0.9 // seconds
export const chooser = { open: false, pick: null as Ending | null, held: false, progress: 0 }

export function pickChoice(pick: Ending) {
  if (chooser.pick !== pick) chooser.progress = 0
  chooser.pick = pick
}
export function resetChooser(open: boolean) {
  Object.assign(chooser, { open, pick: null, held: false, progress: 0 })
}
