// Everything anybody says, and when. STAND-IN: the signatures are the contract. See STORY.md.
import type { Ending, GameEvent, GameState, Meta, RegionId, RunResult } from '../game/types'

export type Speaker = 'marit' | 'bo' | 'noor' | 'voss' | 'mars'
export interface Line { who: Speaker; text: string }
/** A radio exchange on Perch. */
export interface Exchange { id: string; lines: Line[] }
/** A piece of the story opened by a find, shown on the results screen and kept in the log. */
export interface Chapter { id: string; act: 1 | 2 | 3 | 4; title: string; lines: string[] }
export interface CurioNote { id: string; region: RegionId; name: string; text: string }

export const CAST: Record<Speaker, { name: string; role: string }> = {
  marit: { name: 'Marit', role: 'Station lead' },
  bo: { name: 'Bo', role: 'Engineer' },
  noor: { name: 'Noor', role: 'Geologist' },
  voss: { name: 'Voss', role: 'Lantern' },
  mars: { name: 'Mars', role: 'Relay' },
}
export const ACT_TITLE = { 1: 'The Count', 2: 'The Lantern', 3: 'The Shoreline', 4: 'The Door' } as const
export const REGION_INFO: Record<RegionId, { name: string; blurb: string; danger: string }> = {
  plains: { name: 'Basalt Plains', blurb: '', danger: '' },
  dunes: { name: 'Ash Dunes', blurb: '', danger: '' },
  highlands: { name: 'Frost Highlands', blurb: '', danger: '' },
  rift: { name: 'The Rift', blurb: '', danger: '' },
}

/** The most important exchange not yet in meta.heard, or null. Marking it heard is the caller's job. */
export function nextExchange(meta: Meta): Exchange | null { void meta; return null }
/** The chapter a finished run opened, if it brought a story find home or ended the story. */
export function chapterFor(result: RunResult, meta: Meta): Chapter | null { void result; void meta; return null }
/** Every chapter opened so far, oldest first, for the log. */
export function chaptersFound(meta: Meta): Chapter[] { void meta; return [] }
/** What the heart asks, and the two answers. */
export const HEART: { question: string[]; choices: Record<Ending, { label: string; text: string }> } = {
  question: ['Is the sea back yet?'],
  choices: { answer: { label: 'Answer', text: '' }, silence: { label: 'Put it out', text: '' } },
}
export const CURIOS: CurioNote[] = []

/** One radio voice for one run. Feed it every event and call tick about 12 times a second; it returns a line when
 *  somebody has something worth saying, and keeps itself from talking too much. */
export function createRadio(meta: Meta): {
  onEvent: (event: GameEvent, run: GameState) => Line | null
  tick: (run: GameState) => Line | null
} {
  void meta
  return { onEvent: () => null, tick: () => null }
}
