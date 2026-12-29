import type { RegionId } from '../game/types'

export type Speaker = 'marit' | 'bo' | 'noor' | 'voss' | 'mars'
export interface Line { who: Speaker; text: string }
/** A radio exchange on Perch. */
export interface Exchange { id: string; lines: Line[] }
/** A piece of the story opened by a find, shown on the results screen and kept in the log. */
export interface Chapter { id: string; act: 1 | 2 | 3 | 4; title: string; lines: string[] }
export interface CurioNote { id: string; region: RegionId; name: string; text: string }
