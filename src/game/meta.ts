// Progress between runs: scoring, the workshop and saving.
import { ECONOMY, UPGRADE_EFFECTS } from './config'
import type { GameState, Meta, RunResult, SampleKind, UpgradeId } from './types'

const value = ECONOMY.sampleValue
export const SAMPLE_INFO: Record<SampleKind, { name: string; value: number; blurb: string }> = {
  basalt: { name: 'Basalt core', value: value.basalt, blurb: 'Dark lava rock, baked for ages under carbon dioxide so dense it is no longer quite a gas.' },
  glass: { name: 'Volcanic glass', value: value.glass, blurb: 'Lava that froze too fast to form crystals, still sharp enough to cut a glove.' },
  frost: { name: 'Metal frost', value: value.frost, blurb: 'A glittering metallic snow that condenses out of the hot air on high ground.' },
  signal: { name: 'Buried signal', value: value.signal, blurb: 'Something under the rock is ticking, and nobody on Earth put it there.' },
}

const fx = UPGRADE_EFFECTS
const percent = (levels: readonly number[]) =>
  levels.slice(1).map((v) => `${Math.round(Math.abs(v - levels[0]) / levels[0] * 100)}%`).join(' / ')
const list = (levels: readonly number[]) => levels.slice(1).join(' / ')
const costs = ECONOMY.upgradeCosts

/** Blurbs list the effect at levels 1 / 2 / 3, taken from the config so they cannot drift. */
export const UPGRADES: Record<UpgradeId, { name: string; blurb: string; costs: [number, number, number] }> = {
  insulation: { name: 'Insulation', blurb: `Thicker blankets cut the heat leaking in by ${percent(fx.insulationHeat)}.`, costs: costs.insulation },
  coolant: { name: 'Coolant tank', blurb: `A bigger tank carries ${list(fx.coolantMax)} coolant for longer cooling and more flushes.`, costs: costs.coolant },
  hull: { name: 'Pressure hull', blurb: `Heavier plates give ${list(fx.hullMax)} hull, cut damage by ${percent(fx.hullDrain)} and delay breakdowns.`, costs: costs.hull },
  motor: { name: 'Drive motor', blurb: `A stronger motor raises top speed by ${percent(fx.motorSpeed)} and pulls away harder.`, costs: costs.motor },
  drill: { name: 'Drill head', blurb: `A harder bit cuts drilling time by ${percent(fx.drillTime)}.`, costs: costs.drill },
  cargo: { name: 'Sample rack', blurb: `Extra slots let you carry ${list(fx.cargoMax)} samples.`, costs: costs.cargo },
}
const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[]

export function newMeta(): Meta {
  return {
    credits: 0, signalsFound: 0, runs: 0, escapes: 0, bestHaul: 0,
    upgrades: { insulation: 0, coolant: 0, hull: 0, motor: 0, drill: 0, cargo: 0 },
  }
}

const SAVE_KEY = 'ninety-bar/save'
const SAVE_VERSION = 1

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const count = (v: unknown, max = 1e9) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0

export function loadMeta(): Meta {
  const meta = newMeta()
  try {
    const save: unknown = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')
    if (!isObject(save) || save.version !== SAVE_VERSION || !isObject(save.meta)) return meta
    const m = save.meta
    meta.credits = count(m.credits)
    meta.signalsFound = count(m.signalsFound, ECONOMY.signalsToWin)
    meta.runs = count(m.runs)
    meta.escapes = count(m.escapes, meta.runs)
    meta.bestHaul = count(m.bestHaul)
    if (isObject(m.upgrades)) for (const id of UPGRADE_IDS) meta.upgrades[id] = count(m.upgrades[id], 3)
    return meta
  } catch {
    return newMeta() // no storage, or a damaged save
  }
}

export function saveMeta(meta: Meta): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, meta }))
  } catch {
    // Storage is full or blocked: the game still plays, progress just lasts for this session.
  }
}

/** Cost of the next level, or null when maxed. */
export function nextCost(meta: Meta, id: UpgradeId): number | null {
  return UPGRADES[id].costs[meta.upgrades[id]] ?? null
}

/** Returns new meta, or the same object if it cannot be bought. */
export function buyUpgrade(meta: Meta, id: UpgradeId): Meta {
  const cost = nextCost(meta, id)
  if (cost === null || cost > meta.credits) return meta
  return {
    ...meta,
    credits: meta.credits - cost,
    upgrades: { ...meta.upgrades, [id]: meta.upgrades[id] + 1 },
  }
}

/** Scores a finished run and returns the updated meta. */
export function finishRun(meta: Meta, state: GameState): { meta: Meta; result: RunResult } {
  const escaped = state.phase === 'escaped'
  const paid = escaped ? state.cargo : state.cargo.filter((kind) => kind !== 'signal')
  const total = paid.reduce((sum, kind) => sum + value[kind], 0)
  const credits = escaped ? total : Math.floor(total * ECONOMY.lostPayout)
  const signalRecovered = escaped && state.cargo.includes('signal') && meta.signalsFound < ECONOMY.signalsToWin
  return {
    meta: {
      ...meta,
      upgrades: { ...meta.upgrades },
      credits: meta.credits + credits,
      signalsFound: meta.signalsFound + (signalRecovered ? 1 : 0),
      runs: meta.runs + 1,
      escapes: meta.escapes + (escaped ? 1 : 0),
      bestHaul: Math.max(meta.bestHaul, credits),
    },
    result: {
      escaped, cause: state.lossCause, samples: [...state.cargo], credits, signalRecovered,
      surfaceTime: state.surfaceTime,
    },
  }
}
