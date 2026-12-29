// What the player has already been shown. Hints retire once the thing has been done.
import { readPref, writePref } from './prefs'

const learned = new Set((readPref('learned') ?? '').split(',').filter(Boolean))
export const hasLearned = (id: string) => learned.has(id)
export function learn(id: string) {
  if (learned.has(id)) return
  learned.add(id)
  writePref('learned', [...learned].join(','))
}
