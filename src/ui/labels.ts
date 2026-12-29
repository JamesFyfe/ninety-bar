import { HEAT, REPAIR } from '../game/config'
import type { GameState, PartId, ToolId } from '../game/types'

export const PART_NAME: Record<PartId, string> = { seal: 'Seal', cooler: 'Cooler', motor: 'Motor', drill: 'Drill', antenna: 'Antenna' }
export const PART_ORDER: PartId[] = REPAIR.order
export const FLUSH_COST = HEAT.flushCost
/** Short enough for a thumb button. */
export const TOOL_NAME: Record<ToolId, string> = { foam: 'Foam', jets: 'Jets', flare: 'Flare', anchor: 'Anchor', kite: 'Kite' }

export const firstBroken = (run: GameState): PartId | undefined => PART_ORDER.find((id) => run.parts[id].broken)
/** The heart is open and the player is beside it: the question is on screen. */
export const isChoosing = (run: GameState) => run.phase === 'surface' && run.heart?.stage === 'waiting' && run.nearHeart && !run.repair
/** The choice is made and the canyon is coming apart. */
export const isEscaping = (run: GameState) =>
  run.phase === 'surface' && (run.heart?.stage === 'answer' || run.heart?.stage === 'silence')
