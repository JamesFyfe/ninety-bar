import { HEAT, REPAIR } from '../game/config'
import type { PartId } from '../game/types'

export const PART_NAME: Record<PartId, string> = { seal: 'Seal', cooler: 'Cooler', motor: 'Motor', drill: 'Drill', antenna: 'Antenna' }
export const PART_ORDER: PartId[] = REPAIR.order
export const FLUSH_COST = HEAT.flushCost
