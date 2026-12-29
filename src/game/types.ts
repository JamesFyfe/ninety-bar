// Shared contract between the simulation, the 3D world, the UI and the story.
// Units: metres, seconds, radians. Y is up. The lander always sits at x=0, z=0.

export type Phase = 'descent' | 'surface' | 'ascent' | 'escaped' | 'lost'
export type PartId = 'seal' | 'cooler' | 'motor' | 'drill' | 'antenna'
export type RegionId = 'plains' | 'dunes' | 'highlands' | 'rift'
/** Finds that move the story on. One per run, in their own region. Worth nothing if the rover is lost. */
export type StoryKind = 'signal' | 'recorder' | 'keystone'
export type SampleKind = 'basalt' | 'glass' | 'frost' | 'sulfide' | 'zircon' | 'ripple' | StoryKind
export type UpgradeId =
  | 'insulation' | 'coolant' | 'hull' | 'motor' | 'drill' | 'cargo' | 'antenna' | 'suspension'
export type ToolId = 'foam' | 'jets' | 'flare' | 'anchor' | 'kite'
export type LossCause = 'crushed' | 'cooked' | 'impact'
export type Ending = 'answer' | 'silence'
export type Dir = 'up' | 'down' | 'left' | 'right'

export interface Vec2 { x: number; z: number }

/** Written by the UI, read by the simulation. Booleans are "held" unless noted. "Edge" = one sim step. */
export interface Input {
  /** -1..1, + = forward (descent: + = drift toward -z) */
  throttle: number
  /** -1..1, + = right. Also steers the bleed and tune repairs. */
  steer: number
  /** Context action: drill, pick up, open the heart, or launch. Descent: air brake. Repair: the clamp. */
  action: boolean
  /** Edge: open/close repair. */
  repairToggle: boolean
  /** Edge: strike in the timing repair. */
  repairStrike: boolean
  /** Edge: a direction pressed, for the teeth repair. */
  repairKey: Dir | null
  /** Edge: flush coolant for an instant temperature drop. */
  flush: boolean
  /** Edge: jettison the least valuable sample. */
  drop: boolean
  /** Edge: use the tool in slot 0 or 1. */
  tool: 0 | 1 | null
  /** Edge: the choice at the heart, once it is open. */
  choice: Ending | null
}

export interface Deposit extends Vec2 {
  id: number
  kind: SampleKind
  /** 0..1 drilling progress */
  progress: number
  taken: boolean
  /** Seconds left before a glint cools and is gone; null for ordinary deposits. Glints pay extra. */
  expires: number | null
}

/** One odd thing lying about per run. Picked up at once with ACTION; takes no rack space. */
export interface Curio extends Vec2 { id: string; taken: boolean }

export interface Vent extends Vec2 {
  id: number
  radius: number
  /** quiet -> warning (telegraph) -> erupting -> quiet */
  mode: 'quiet' | 'warning' | 'erupting'
  /** seconds left in the current mode */
  timer: number
}

/** Highlands lightning: a marked circle, then the strike. Removed once `strike` has run out. */
export interface Bolt extends Vec2 {
  id: number
  radius: number
  mode: 'warning' | 'strike'
  timer: number
}

export interface Part { id: PartId; broken: boolean }

/** Every part has its own repair game. All of them end in `repaired`, and cost hull on a mistake. */
export type Repair = { part: PartId } & (
  /** motor: a needle sweeps; strike inside the zone. */
  | { kind: 'timing'; needle: number; zoneStart: number; zoneEnd: number; hits: number; hitsNeeded: number }
  /** seal: hold ACTION to build clamp pressure, let go inside the band. Past 1 it slips. */
  | { kind: 'clamp'; pressure: number; holding: boolean; lo: number; hi: number; hits: number; hitsNeeded: number }
  /** cooler: steer to keep a wandering bubble inside the band until the line is bled. */
  | { kind: 'bleed'; bubble: number; band: number; halfWidth: number; progress: number }
  /** drill: press the shown directions in order before the time runs out. */
  | { kind: 'teeth'; sequence: Dir[]; at: number; timeLeft: number; timeMax: number }
  /** antenna: steer the dial to the station's wave and hold it there. `match` is 0..1. */
  | { kind: 'tune'; dial: number; target: number; match: number; progress: number }
)

export interface Rover extends Vec2 {
  heading: number // 0 faces -z; positive turns right (toward +x)
  speed: number
  drilling: boolean
}

export interface ToolState {
  id: ToolId
  /** uses left this run, or null when only the cooldown limits it */
  uses: number | null
  /** seconds until it can be used again */
  cooldown: number
}

export type JobKind = 'bring' | 'fast' | 'cool' | 'steady' | 'scout'
export interface Job {
  id: string
  kind: JobKind
  region: RegionId
  /** bring: how many. fast: seconds. cool: heat never above. steady: repairs without a mistake. scout: metres. */
  target: number
  /** bring only */
  sample?: SampleKind
  reward: number
}
export interface JobState { job: Job; progress: number; status: 'open' | 'done' | 'failed' }

/** The Rift only. The first light, at the far end. */
export interface Heart extends Vec2 {
  /** sealed: hold ACTION to open. waiting: input.choice decides. After that, run. */
  stage: 'sealed' | 'waiting' | 'answer' | 'silence'
  progress: number
}

export interface RunSetup { region: RegionId; job: Job | null }

export interface GameState {
  /** Low two bits are the region, see terrain.ts */
  seed: number
  region: RegionId
  phase: Phase
  /** seconds in the current phase */
  phaseTime: number
  /** seconds on the surface */
  surfaceTime: number
  /** descent/ascent craft: x,z drift offset, altitude in metres, vertical speed (+ up) */
  craft: { x: number; z: number; altitude: number; vy: number; braking: boolean }
  rover: Rover
  /** 0..100. 100 = systems cooking, hull drains fast */
  heat: number
  /** 0..maxHull. 0 = crushed */
  hull: number
  maxHull: number
  coolant: number
  maxCoolant: number
  parts: Record<PartId, Part>
  repair: Repair | null
  deposits: Deposit[]
  curio: Curio | null
  vents: Vent[]
  bolts: Bolt[]
  heart: Heart | null
  cargo: SampleKind[]
  cargoMax: number
  /** samples already sent up by kite: paid in full whatever happens */
  banked: SampleKind[]
  tools: ToolState[]
  /** seconds left of each tool's effect; flare lasts the run once lit */
  effects: { jets: number; anchor: number; flare: boolean }
  /** metres at which the strip shows ordinary deposits; 0 while the antenna is broken */
  scanRange: number
  job: JobState | null
  /** gust.angle is the heading it pushes toward. strength 0..1; warning true ~1.5s before it lands */
  gust: { angle: number; strength: number; warning: boolean }
  /** seconds of ground shaking left, 0 when still */
  quake: number
  /** deposit id in drill range, or null */
  nearDeposit: number | null
  nearCurio: boolean
  nearHeart: boolean
  nearLander: boolean
  /** 0..1 hold-to-launch progress */
  launchCharge: number
  lossCause: LossCause | null
}

export type GameEvent =
  | { type: 'landed'; hard: boolean }
  | { type: 'partBroke'; part: PartId }
  | { type: 'repairHit' | 'repairMiss' }
  | { type: 'repaired'; part: PartId }
  | { type: 'sample'; kind: SampleKind }
  | { type: 'curio'; id: string }
  | { type: 'cargoFull' }
  | { type: 'dropped'; kind: SampleKind }
  | { type: 'flush' }
  | { type: 'tool'; tool: ToolId }
  | { type: 'banked'; count: number }
  | { type: 'gustWarning' | 'gust' }
  | { type: 'eruption'; ventId: number }
  | { type: 'boltWarning' | 'bolt'; id: number; hit: boolean }
  | { type: 'quake' }
  | { type: 'glint' | 'glintGone'; depositId: number }
  | { type: 'jobDone' | 'jobFailed' }
  | { type: 'heatCritical' | 'hullCritical' }
  | { type: 'heartOpen' }
  | { type: 'choice'; choice: Ending }
  | { type: 'launch' | 'escaped' }
  | { type: 'lost'; cause: LossCause }

/** Persistent progress across runs. */
export interface Meta {
  credits: number
  upgrades: Record<UpgradeId, number> // level 0..3
  /** tools bought, and the (up to two) carried on the next run */
  tools: ToolId[]
  loadout: ToolId[]
  signalsFound: number // act 1, 0..3
  recordersFound: number // act 2, 0..3
  keystonesFound: number // act 3, 0..3
  ending: Ending | null // act 4
  /** curio ids found, in order */
  curios: string[]
  /** sample kinds ever brought home, for the field notes */
  seen: SampleKind[]
  /** ids of story radio already heard on Perch */
  heard: string[]
  jobsDone: number
  runs: number
  escapes: number
  bestHaul: number
}

export interface RunResult {
  region: RegionId
  escaped: boolean
  cause: LossCause | null
  samples: SampleKind[]
  banked: SampleKind[]
  /** everything earned, job reward included */
  credits: number
  /** the part of `credits` that is the extra price of a glint sold hot */
  glintBonus: number
  job: JobState | null
  /** the story find brought home this run, if any */
  storyFound: StoryKind | null
  /** a curio not found before */
  newCurio: string | null
  /** set on the run that ended the story */
  ending: Ending | null
  surfaceTime: number
}
