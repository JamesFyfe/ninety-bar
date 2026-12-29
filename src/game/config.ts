// Every tuning number in the game lives here.
// Units: metres, seconds, radians. Heat is 0..100. Hull and coolant are points.
// `Levels` arrays are indexed by upgrade level 0..3.
import type { PartId, SampleKind, UpgradeId } from './types'

type Levels = readonly [number, number, number, number]

/** What each upgrade does. Level 0 is the stock rover. The workshop text is built from these. */
export const UPGRADE_EFFECTS = {
  /** multiplies ambient heating */
  insulationHeat: [1, 0.87, 0.6, 0.26] as Levels,
  /** tank size */
  coolantMax: [100, 130, 160, 200] as Levels,
  /** hull points */
  hullMax: [100, 110, 130, 160] as Levels,
  /** multiplies all pressure damage */
  hullDrain: [1, 0.92, 0.65, 0.2] as Levels,
  /** multiplies the time between breakdowns */
  hullBreakInterval: [1, 1.15, 1.35, 1.6] as Levels,
  /** multiplies top speed */
  motorSpeed: [1, 1.08, 1.16, 1.25] as Levels,
  /** multiplies acceleration */
  motorAccel: [1, 1.12, 1.25, 1.4] as Levels,
  /** multiplies drilling time */
  drillTime: [1, 0.85, 0.68, 0.5] as Levels,
  /** sample slots */
  cargoMax: [3, 4, 5, 6] as Levels,
  /** metres at which the strip shows ordinary deposits */
  scanRange: [45, 60, 80, 110] as Levels,
  /** multiplies slope and gust trouble */
  suspension: [1, 0.8, 0.6, 0.4] as Levels,
}

export const ECONOMY = {
  sampleValue: { basalt: 40, glass: 90, frost: 180, sulfide: 110, zircon: 220, ripple: 320, signal: 300, recorder: 350, keystone: 400 } as Record<SampleKind, number>,
  /** share of (non-signal) sample value paid when the rover is lost */
  lostPayout: 0.25,
  signalsToWin: 3,
  /** cost of levels 1, 2, 3 */
  upgradeCosts: {
    insulation: [120, 300, 600],
    coolant: [70, 220, 480],
    hull: [140, 340, 680],
    motor: [100, 260, 520],
    drill: [70, 220, 480],
    cargo: [120, 300, 600],
    antenna: [90, 240, 500],
    suspension: [100, 260, 520],
  } as Record<UpgradeId, [number, number, number]>,
}

export const DESCENT = {
  startAltitude: 300,
  startSpeed: 30,
  /** terminal fall speeds at the start altitude and at the ground (the air thickens on the way) */
  fallHigh: 34, fallLow: 23,
  brakeHigh: 18, brakeLow: 5.5,
  /** how fast the craft settles to terminal speed, per second */
  response: 0.95,
  /** sideways steering acceleration, wind acceleration, sideways air drag */
  steerAccel: 9, windAccel: 3.2, lateralDrag: 0.8, maxOffset: 30,
  /** below this altitude the craft is guided back over the pad, so it always lands at (0,0) */
  guideAltitude: 45,
  /** offset beyond `freeOffset` adds to impact speed; alone it can never cause a hard landing */
  freeOffset: 8, offsetPenalty: 0.15, maxOffsetPenalty: 3,
  /** impact speed above this is a hard landing */
  hardSpeed: 9.5,
  hardDamage: 14, hardDamagePerSpeed: 0.7, hardDamageMax: 26,
  /** braking all the way down soaks up heat: per second beyond `soakAfter` */
  soakAfter: 14, soakRate: 0.8, soakMax: 12,
}

export const DRIVE = {
  topSpeed: 9,
  accel: 6.5,
  reverse: 0.5, // share of forward thrust
  brake: 9, // extra deceleration when throttle opposes motion, or when ACTION/repair stops the rover
  coast: 2.2, // rolling resistance with no throttle
  /** steering: pivot rate at rest, best rate at `turnBestSpeed`, rate at top speed */
  turnRest: 1.5, turnBest: 2.1, turnFast: 1.35, turnBestSpeed: 3.5,
  turnResponse: 9,
  slopeProbe: 1.2,
  slopePull: 3.4, // acceleration per unit of slope along the heading
  slopeSlow: 0.45, // thrust lost per unit of steepness
  slopeSlowMax: 0.4,
  brokenMotorSpeed: 0.5, brokenMotorAccel: 0.6,
  cargoSlow: 0.03, // top speed lost per sample
  roverRadius: 1.2, landerRadius: 2.5,
  spawnZ: -9, // clear of the lander, so the camera has room behind the rover
  /** soft edge: starts this far inside WORLD_RADIUS, hard stop this far outside it */
  edgeInside: 6, edgeOutside: 5, edgePush: 7,
}

export const GUST = {
  first: [9, 14], interval: [10, 19],
  warning: 1.5, duration: 2,
  minStrength: 0.45,
  push: 3.6, // m/s of drift at strength 1
  response: 3,
  parked: 0.4, anchored: 0.15, // push multipliers: standing still; drilling or repairing
}

export const HEAT = {
  start: 20,
  ambient: 2, // per second with no cooling
  cooledShare: 0.3, // share of ambient that still gets in while the cooler runs
  coolantUse: 0.85, // per second while the cooler runs
  drilling: 1.6,
  vent: 15,
  flushCost: 25, flushDrop: 30,
  critical: 80, criticalReset: 68,
  cookedDrain: 3.5, // hull per second at 100 heat
}

export const HULL = {
  drain: 0.45, // per second at touchdown
  drainGrowth: 0.0135, // added to the drain every second
  sealMultiplier: 1.4,
  critical: 0.3, // share of max hull
}

export const BREAKS = {
  graceTime: 12, // nothing breaks this early
  minGap: 8, // nor this soon after the last break
  interval: [13, 23], // seconds between breaks when cool
  hotFrom: 50, hotRate: 1, // wear runs up to (1 + hotRate) times faster between `hotFrom` and 100 heat
  weights: { seal: 1, cooler: 1, motor: 1, drill: 1, antenna: 0 } as Record<PartId, number>,
}

export const REPAIR = {
  order: ['seal', 'cooler', 'motor', 'drill', 'antenna'] as PartId[], // most urgent first
  maxSpeed: 1.5, // must be slower than this to start
  hits: 3,
  sweep: 0.95, // needle travels the full bar this many times a second
  zoneWidth: 0.24,
  missDamage: 3,
}

export const DRILL = {
  range: 3.2,
  maxSpeed: 1.2,
  time: { basalt: 4, glass: 7, frost: 11, sulfide: 8, zircon: 13, ripple: 16, signal: 36, recorder: 30, keystone: 36 } as Record<SampleKind, number>,
}

export const LAUNCH = {
  range: 7,
  hold: 2, decay: 1.5, // seconds to charge; charge lost per second when released
  duration: 5, climbSpeed: 34, climbResponse: 0.45,
}

export const SITES = {
  count: { basalt: 6, glass: 5, frost: 4, signal: 1 } as Partial<Record<SampleKind, number>> & { basalt: number; glass: number; frost: number },
  range: { basalt: [13, 45], glass: [35, 80], frost: [70, 115], signal: [95, 119] } as unknown as Record<SampleKind, [number, number]>,
  spacing: 9, // between deposits
  frostCandidates: 14, // frost takes the highest of this many spots
}

export const VENTS = {
  count: 9,
  radius: [3.5, 6],
  range: [20, 112],
  landerGap: 10, // clear ground between a vent's edge and the lander
  depositGap: 1.2, // clear ground between a vent's edge and any deposit
  nearDepositChance: 0.6, // share of vents placed right beside a deposit
  spacing: 3, // between vent edges
  quiet: [5, 13], warning: 2, erupting: 3,
}
