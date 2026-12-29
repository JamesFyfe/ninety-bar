// Progress between runs: scoring, the workshop and saving.
import { ECONOMY, TOOL_COSTS, TOOL_EFFECTS, TOOL_RULES, UPGRADE_EFFECTS } from './config'
import type { SimState } from './internal'
import { CURIO_IDS, STORY_KIND, actOf, isStory, storyFoundIn } from './regions'
import type { Ending, GameState, Meta, RunResult, SampleKind, ToolId, UpgradeId } from './types'

const value = ECONOMY.sampleValue
export const SAMPLE_INFO: Record<SampleKind, { name: string; value: number; blurb: string }> = {
  basalt: { name: 'Basalt core', value: value.basalt, blurb: 'Dark lava rock, baked for ages under carbon dioxide so dense it is no longer quite a gas.' },
  glass: { name: 'Volcanic glass', value: value.glass, blurb: 'Lava that froze too fast to form crystals, still sharp enough to cut a glove.' },
  frost: { name: 'Metal frost', value: value.frost, blurb: 'A glittering metallic snow that condenses out of the hot air on high ground.' },
  sulfide: { name: 'Fool\'s gold', value: value.sulfide, blurb: 'Pyrite, bright as brass, which on Earth would rust away in a year of rain.' },
  zircon: { name: 'Zircon', value: value.zircon, blurb: 'A crystal tough enough to outlast its own mountain, and on Earth the oldest evidence we have of water.' },
  ripple: { name: 'Ripple stone', value: value.ripple, blurb: 'Small, even ridges pressed into stone, the kind that waves leave on a shallow bed.' },
  recorder: { name: 'Lantern recorder', value: value.recorder, blurb: 'A flight recorder from a dead rover, scorched outside and still holding a voice.' },
  keystone: { name: 'Keystone', value: value.keystone, blurb: 'Smooth and heavy, with growth rings like a shell, and warm on one side.' },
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
  antenna: { name: 'Antenna', blurb: `A taller mast shows samples on the strip from ${list(fx.scanRange)} m.`, costs: costs.antenna },
  suspension: { name: 'Suspension', blurb: `Longer legs cut trouble from slopes and gusts by ${percent(fx.suspension)}.`, costs: costs.suspension },
}
const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[]

export function newMeta(): Meta {
  return {
    credits: 0, signalsFound: 0, recordersFound: 0, keystonesFound: 0, ending: null,
    tools: [], loadout: [], curios: [], seen: [], heard: [], jobsDone: 0,
    runs: 0, escapes: 0, bestHaul: 0,
    upgrades: { insulation: 0, coolant: 0, hull: 0, motor: 0, drill: 0, cargo: 0, antenna: 0, suspension: 0 },
  }
}

const SAVE_KEY = 'ninety-bar/save-2'
const SAVE_VERSION = 2
/** The first release's save. Read once to carry progress over, never written. */
const OLD_KEY = 'ninety-bar/save'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const count = (v: unknown, max = 1e9) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0
/** The entries of a saved list that are known, once each, in order. */
const known = <T extends string>(v: unknown, all: readonly T[]): T[] =>
  Array.isArray(v) ? [...new Set(v)].filter((x): x is T => all.includes(x)) : []

function readSave(key: string): Meta | null {
  try {
    const save: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!isObject(save) || (save.version !== SAVE_VERSION && save.version !== 1) || !isObject(save.meta)) return null
    const m = save.meta, meta = newMeta(), max = ECONOMY.storyFinds
    meta.credits = count(m.credits)
    meta.runs = count(m.runs)
    meta.escapes = count(m.escapes, meta.runs)
    meta.jobsDone = count(m.jobsDone, meta.escapes)
    meta.bestHaul = count(m.bestHaul)
    // Each act needs the one before it
    meta.signalsFound = count(m.signalsFound, max)
    if (meta.signalsFound === max) meta.recordersFound = count(m.recordersFound, max)
    if (meta.recordersFound === max) meta.keystonesFound = count(m.keystonesFound, max)
    if (meta.keystonesFound === max && (m.ending === 'answer' || m.ending === 'silence')) meta.ending = m.ending
    if (isObject(m.upgrades)) for (const id of UPGRADE_IDS) meta.upgrades[id] = count(m.upgrades[id], 3)
    meta.tools = known(m.tools, TOOL_IDS)
    meta.loadout = known(m.loadout, meta.tools).slice(0, LOADOUT_SLOTS)
    meta.curios = known(m.curios, Object.values(CURIO_IDS).flat())
    meta.seen = known(m.seen, Object.keys(SAMPLE_INFO) as SampleKind[])
    if (Array.isArray(m.heard)) {
      meta.heard = [...new Set(m.heard)].filter((x): x is string => typeof x === 'string' && x.length <= 80).slice(0, 500)
    }
    return meta
  } catch {
    return null // no storage, or a damaged save
  }
}
export const loadMeta = (): Meta => readSave(SAVE_KEY) ?? readSave(OLD_KEY) ?? newMeta()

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

/** What a rack is worth at the station. A glint pays extra, which the kinds alone cannot show. */
function worth(kinds: SampleKind[], glint: boolean) {
  const total = kinds.reduce((sum, kind) => sum + value[kind], 0)
  return total + (glint && kinds.includes('glass') ? value.glass * (ECONOMY.glintValue - 1) : 0)
}
/** Credits for everything aboard now, for the HUD. Counts the glint's extra pay; leaves out what the kite took. */
export const rackValue = (state: GameState) => worth(state.cargo, (state as SimState).sim.glint === 'cargo')

/** Scores a finished run and returns the updated meta. */
export function finishRun(meta: Meta, state: GameState): { meta: Meta; result: RunResult } {
  const escaped = state.phase === 'escaped'
  const { glint } = (state as SimState).sim
  const cargo = escaped ? state.cargo : state.cargo.filter((kind) => !isStory(kind))
  const jobPaid = escaped && state.job?.status === 'done'
  const sold = (hot: boolean) =>
    Math.floor(worth(cargo, hot && glint === 'cargo') * (escaped ? 1 : ECONOMY.lostPayout)) + worth(state.banked, hot && glint === 'banked')
  const glintBonus = sold(true) - sold(false)
  const credits = sold(true) + (jobPaid ? state.job!.job.reward : 0)

  const home = [...state.banked, ...(escaped ? state.cargo : [])]
  const kind = STORY_KIND[state.region]
  const storyFound = kind && home.includes(kind) && storyFoundIn(meta, state.region) < ECONOMY.storyFinds ? kind : null
  const curio = state.curio?.taken ? state.curio.id : null
  const newCurio = curio && !meta.curios.includes(curio) ? curio : null
  const stage = state.heart?.stage
  const ending: Ending | null = escaped && !meta.ending && (stage === 'answer' || stage === 'silence') ? stage : null
  return {
    meta: {
      ...meta,
      upgrades: { ...meta.upgrades },
      credits: meta.credits + credits,
      signalsFound: meta.signalsFound + (storyFound === 'signal' ? 1 : 0),
      recordersFound: meta.recordersFound + (storyFound === 'recorder' ? 1 : 0),
      keystonesFound: meta.keystonesFound + (storyFound === 'keystone' ? 1 : 0),
      ending: meta.ending ?? ending,
      curios: newCurio ? [...meta.curios, newCurio] : meta.curios,
      seen: [...new Set([...meta.seen, ...home])],
      jobsDone: meta.jobsDone + (jobPaid ? 1 : 0),
      runs: meta.runs + 1,
      escapes: meta.escapes + (escaped ? 1 : 0),
      bestHaul: Math.max(meta.bestHaul, credits),
    },
    result: {
      region: state.region, escaped, cause: state.lossCause,
      samples: [...state.cargo], banked: [...state.banked], credits, glintBonus, job: state.job,
      storyFound, newCurio, ending, surfaceTime: state.surfaceTime,
    },
  }
}

const tx = TOOL_EFFECTS
/** Tools are bought once and used in runs. `act` is the first act in which one is for sale. */
export const TOOLS: Record<ToolId, { name: string; blurb: string; cost: number; act: 1 | 2 | 3 | 4 }> = {
  foam: { name: 'Patch foam', blurb: `Seals cracks and restores ${tx.foamHull} hull, once a run.`, cost: TOOL_COSTS.foam, act: 1 },
  jets: { name: 'Jets', blurb: `Throw the rover forward for ${tx.jetsTime} s, ready again after ${TOOL_RULES.jets.cooldown} s.`, cost: TOOL_COSTS.jets, act: 1 },
  flare: { name: 'Survey flare', blurb: 'Shows every sample on the strip for the rest of the run, once a run.', cost: TOOL_COSTS.flare, act: 2 },
  anchor: { name: 'Ground anchor', blurb: `Ignores gusts and quakes and halves lightning for ${tx.anchorTime} s, ready again after ${TOOL_RULES.anchor.cooldown} s.`, cost: TOOL_COSTS.anchor, act: 2 },
  kite: { name: 'Courier kite', blurb: 'Sends the whole rack up at once, paid in full even if the rover is lost, once a run.', cost: TOOL_COSTS.kite, act: 3 },
}
const TOOL_IDS = Object.keys(TOOLS) as ToolId[]
export const LOADOUT_SLOTS = 2

/** Buys a tool, and puts it in a free slot if there is one. Same object if it cannot be bought. */
export function buyTool(meta: Meta, id: ToolId): Meta {
  const { cost, act } = TOOLS[id]
  if (meta.tools.includes(id) || cost > meta.credits || act > actOf(meta)) return meta
  return {
    ...meta,
    credits: meta.credits - cost,
    tools: [...meta.tools, id],
    loadout: meta.loadout.length < LOADOUT_SLOTS ? [...meta.loadout, id] : meta.loadout,
  }
}
/** Puts an owned tool in or out of the two-slot loadout. Same object if it is not owned or both slots are full. */
export function toggleTool(meta: Meta, id: ToolId): Meta {
  if (!meta.tools.includes(id)) return meta
  if (meta.loadout.includes(id)) return { ...meta, loadout: meta.loadout.filter((other) => other !== id) }
  return meta.loadout.length < LOADOUT_SLOTS ? { ...meta, loadout: [...meta.loadout, id] } : meta
}
