// Shared contract between the simulation, the 3D world and the UI.
// Units: metres, seconds, radians. Y is up. The lander always sits at x=0, z=0.

export type Phase = 'descent' | 'surface' | 'ascent' | 'escaped' | 'lost'
export type PartId = 'seal' | 'cooler' | 'motor' | 'drill'
export type SampleKind = 'basalt' | 'glass' | 'frost' | 'signal'
export type UpgradeId = 'insulation' | 'coolant' | 'hull' | 'motor' | 'drill' | 'cargo'
export type LossCause = 'crushed' | 'cooked' | 'impact'

export interface Vec2 { x: number; z: number }

/** Written by the UI, read by the simulation. Booleans are "held" unless noted. */
export interface Input {
  /** -1..1, + = forward (descent: + = drift toward -z) */
  throttle: number
  /** -1..1, + = right */
  steer: number
  /** Context action: drill a deposit, or launch when beside the lander. Descent: air brake. */
  action: boolean
  /** Edge: open/close repair. True for exactly one sim step. */
  repairToggle: boolean
  /** Edge: strike in the repair minigame. True for exactly one sim step. */
  repairStrike: boolean
  /** Edge: flush coolant for an instant temperature drop. */
  flush: boolean
  /** Edge: jettison the least valuable sample. */
  drop: boolean
}

export interface Deposit extends Vec2 {
  id: number
  kind: SampleKind
  /** 0..1 drilling progress */
  progress: number
  taken: boolean
}

export interface Vent extends Vec2 {
  id: number
  radius: number
  /** quiet -> warning (telegraph) -> erupting -> quiet */
  mode: 'quiet' | 'warning' | 'erupting'
  /** seconds left in the current mode */
  timer: number
}

export interface Part { id: PartId; broken: boolean }

export interface Repair {
  part: PartId
  /** needle position 0..1, sweeping back and forth */
  needle: number
  zoneStart: number
  zoneEnd: number
  hits: number
  hitsNeeded: number
}

export interface Rover extends Vec2 {
  heading: number // 0 faces -z; positive turns right (toward +x)
  speed: number
  drilling: boolean
}

export interface GameState {
  seed: number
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
  vents: Vent[]
  cargo: SampleKind[]
  cargoMax: number
  /** dense-air gust. strength 0..1; warning true ~1.5s before it lands */
  gust: { angle: number; strength: number; warning: boolean }
  /** deposit id in drill range, or null */
  nearDeposit: number | null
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
  | { type: 'cargoFull' }
  | { type: 'dropped'; kind: SampleKind }
  | { type: 'flush' }
  | { type: 'gustWarning' | 'gust' }
  | { type: 'eruption'; ventId: number }
  | { type: 'heatCritical' | 'hullCritical' }
  | { type: 'launch' | 'escaped' }
  | { type: 'lost'; cause: LossCause }

/** Persistent progress across runs. */
export interface Meta {
  credits: number
  upgrades: Record<UpgradeId, number> // level 0..3
  signalsFound: number // 0..3; 3 = story complete
  runs: number
  escapes: number
  bestHaul: number
}

export interface RunResult {
  escaped: boolean
  cause: LossCause | null
  samples: SampleKind[]
  credits: number
  signalRecovered: boolean
  surfaceTime: number
}
