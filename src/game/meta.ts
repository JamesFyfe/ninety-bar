import type { GameState, Meta, RunResult, SampleKind, UpgradeId } from './types'

// STUB: replaced by the simulation work. Signatures are the contract.
export const SAMPLE_INFO: Record<SampleKind, { name: string; value: number; blurb: string }> = {
  basalt: { name: 'Basalt core', value: 40, blurb: '' },
  glass: { name: 'Volcanic glass', value: 90, blurb: '' },
  frost: { name: 'Metal frost', value: 180, blurb: '' },
  signal: { name: 'Buried signal', value: 300, blurb: '' },
}
export const UPGRADES: Record<UpgradeId, { name: string; blurb: string; costs: [number, number, number] }> = {
  insulation: { name: 'Insulation', blurb: '', costs: [150, 350, 700] },
  coolant: { name: 'Coolant tank', blurb: '', costs: [150, 350, 700] },
  hull: { name: 'Pressure hull', blurb: '', costs: [150, 350, 700] },
  motor: { name: 'Drive motor', blurb: '', costs: [150, 350, 700] },
  drill: { name: 'Drill head', blurb: '', costs: [150, 350, 700] },
  cargo: { name: 'Sample rack', blurb: '', costs: [150, 350, 700] },
}
export function newMeta(): Meta {
  return {
    credits: 0, signalsFound: 0, runs: 0, escapes: 0, bestHaul: 0,
    upgrades: { insulation: 0, coolant: 0, hull: 0, motor: 0, drill: 0, cargo: 0 },
  }
}
export function loadMeta(): Meta { return newMeta() }
export function saveMeta(meta: Meta): void { void meta }
/** Cost of the next level, or null when maxed. */
export function nextCost(meta: Meta, id: UpgradeId): number | null {
  return UPGRADES[id].costs[meta.upgrades[id]] ?? null
}
/** Returns new meta, or the same object if it cannot be bought. */
export function buyUpgrade(meta: Meta, id: UpgradeId): Meta { void id; return meta }
/** Scores a finished run and returns the updated meta. */
export function finishRun(meta: Meta, state: GameState): { meta: Meta; result: RunResult } {
  return { meta, result: { escaped: state.phase === 'escaped', cause: state.lossCause, samples: state.cargo, credits: 0, signalRecovered: false, surfaceTime: state.surfaceTime } }
}
