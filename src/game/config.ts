// Every tuning number in the game lives here.
// Units: metres, seconds, radians. Heat is 0..100. Hull and coolant are points.
// `Levels` arrays are indexed by upgrade level 0..3.
import type { JobKind, PartId, RegionId, SampleKind, ToolId, UpgradeId } from './types'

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
  hullDrain: [1, 0.88, 0.55, 0.25] as Levels,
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
  /** multiplies the pull and drag of slopes, and the push of gusts */
  suspension: [1, 0.8, 0.6, 0.4] as Levels,
}

export const ECONOMY = {
  sampleValue: { basalt: 40, glass: 90, frost: 180, sulfide: 110, zircon: 220, ripple: 320, signal: 300, recorder: 350, keystone: 400 } as Record<SampleKind, number>,
  /** share of ordinary sample value paid when the rover is lost */
  lostPayout: 0.25,
  /** finds that complete a region */
  storyFinds: 3,
  /** a glint pays this many times the price of glass */
  glintValue: 3,
  /** cost of levels 1, 2, 3 */
  upgradeCosts: {
    insulation: [130, 540, 1325],
    coolant: [70, 400, 1035],
    hull: [145, 610, 1495],
    motor: [110, 460, 1150],
    drill: [70, 400, 1035],
    cargo: [130, 540, 1325],
    antenna: [80, 355, 920],
    suspension: [95, 425, 1095],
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
  first: [9, 14], // interval, least strength and push are set per region
  warning: 1.5, duration: 2,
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
  cookedDrain: 3, // hull per second at 100 heat
}

export const HULL = {
  drain: 0.45, // per second at touchdown
  drainGrowth: 0.0142, // added to the drain every second
  sealMultiplier: 1.35,
  critical: 0.3, // share of max hull
}

export const BREAKS = {
  graceTime: 12, // nothing breaks this early
  minGap: 8, // nor this soon after the last break
  interval: [24, 42], // seconds between breaks when cool
  hotFrom: 50, hotRate: 1, // wear runs up to (1 + hotRate) times faster between `hotFrom` and 100 heat
  weights: { seal: 1, cooler: 1, motor: 1, drill: 1, antenna: 0.7 } as Record<PartId, number>,
}

export const REPAIR = {
  order: ['seal', 'cooler', 'motor', 'drill', 'antenna'] as PartId[], // most urgent first
  maxSpeed: 1.5, // must be slower than this to start
  missDamage: 3,
  /** Motor: strike as the needle crosses the zone. Sweeps are full bars per second, one per hit. */
  timing: { sweeps: [0.6, 0.72, 0.85], zoneWidth: 0.22 },
  /** Seal: hold to build pressure (bars per second, one per bolt), let go inside the band. Past 1 it slips. */
  clamp: { rates: [0.65, 0.8, 0.95], bandWidth: 0.24, lo: [0.5, 0.68], fall: 4, ignoreBelow: 0.08 },
  /** Cooler: bubble and band both live on 0..1, 0 = left. Seconds inside to finish; share lost per second outside. */
  bleed: {
    time: 2.9, loss: 0.3, halfWidth: 0.12, steer: 0.85, response: 6,
    wander: 0.42, bandRange: [0.24, 0.76], bandSpeed: 0.17,
  },
  /** Drill: a wrong key also costs time. When time runs out a new row is shown. */
  teeth: { length: 5, time: 6, wrongTime: 0.8 },
  /** Antenna: dial and target on 0..1. `reach` is the distance at which the match falls to 0. */
  tune: { time: 2.1, loss: 0.5, reach: 0.4, lockAt: 0.85, steer: 0.5, response: 6, minOffset: 0.35 },
}

export const DRILL = {
  range: 3.2,
  maxSpeed: 1.2,
  time: { basalt: 4, glass: 7, frost: 11, sulfide: 8, zircon: 13, ripple: 16, signal: 36, recorder: 30, keystone: 42 } as Record<SampleKind, number>,
}

export const LAUNCH = {
  range: 7,
  hold: 2, decay: 1.5, // seconds to charge; charge lost per second when released
  duration: 5, climbSpeed: 34, climbResponse: 0.45,
}

type Range = readonly [number, number]
export interface RegionRules {
  /** multiplies ambient heating */
  heat: number
  /** multiplies pressure damage */
  pressure: number
  /** push: m/s of drift at strength 1 */
  gust: { interval: Range; minStrength: number; push: number }
  vents: { count: number; quiet: Range }
  /** seconds between lightning warnings, or null for none */
  lightning: Range | null
  /** chance that a run has one */
  quakeChance: number
  glintChance: number
  /** ordinary finds: how many, and how far from the lander (the Rift measures along the canyon) */
  finds: { kind: SampleKind; count: number; range: Range }[]
}

/** The four regions, each about one upgrade level harder than the one before. */
export const REGION_RULES: Record<RegionId, RegionRules> = {
  plains: {
    heat: 1, pressure: 1,
    gust: { interval: [10, 19], minStrength: 0.45, push: 3.6 },
    vents: { count: 9, quiet: [5, 13] },
    lightning: null, quakeChance: 0.35, glintChance: 0.45,
    finds: [
      { kind: 'frost', count: 4, range: [70, 115] },
      { kind: 'glass', count: 5, range: [35, 80] },
      { kind: 'basalt', count: 6, range: [13, 45] },
    ],
  },
  dunes: {
    heat: 1.25, pressure: 1.5,
    gust: { interval: [5, 11], minStrength: 0.7, push: 5 },
    vents: { count: 7, quiet: [5, 13] },
    lightning: null, quakeChance: 0.35, glintChance: 0.5,
    finds: [
      { kind: 'sulfide', count: 7, range: [40, 105] },
      { kind: 'glass', count: 5, range: [25, 80] },
      { kind: 'basalt', count: 4, range: [13, 45] },
    ],
  },
  highlands: {
    heat: 0.95, pressure: 1.15,
    gust: { interval: [10, 19], minStrength: 0.45, push: 3.6 },
    vents: { count: 5, quiet: [6, 14] },
    lightning: [5, 10], quakeChance: 0.5, glintChance: 0.5,
    finds: [
      { kind: 'zircon', count: 5, range: [55, 112] },
      { kind: 'frost', count: 6, range: [30, 95] },
      { kind: 'sulfide', count: 5, range: [15, 60] },
    ],
  },
  rift: {
    heat: 1.8, pressure: 3.2,
    gust: { interval: [10, 19], minStrength: 0.45, push: 3.6 },
    vents: { count: 14, quiet: [4, 10] },
    lightning: null, quakeChance: 0.8, glintChance: 0.6,
    finds: [
      { kind: 'ripple', count: 5, range: [60, 112] },
      { kind: 'zircon', count: 5, range: [35, 100] },
      { kind: 'glass', count: 5, range: [15, 60] },
    ],
  },
}

export const SITES = {
  spacing: 9, // between deposits, curio and heart
  storyRange: [95, 119] as Range,
  curioRange: [30, 100] as Range,
  frostCandidates: 14, // frost takes the highest of this many spots
  maxSlope: 0.5, // steepness a find or vent may sit on
  riftFloor: 13, // how far off the canyon's centre line things may lie
}

/** What the rover is trusted to drive, for placing things. Rise per metre over one grid cell. */
export const REACH = { cell: 3, climb: 0.75, descend: 1.4 }

export const VENTS = {
  radius: [3.5, 6],
  range: [20, 112] as Range,
  landerGap: 10, // clear ground between a vent's edge and the lander
  depositGap: 1.2, // clear ground between a vent's edge and any find
  heartGap: 7,
  nearDepositChance: 0.6, // share of vents placed right beside a deposit
  spacing: 3, // between vent edges
  warning: 2, erupting: 3,
}

export const GLINT = {
  time: [20, 60], // surface seconds at which it may appear
  range: [25, 60], // from the rover
  life: 25,
}

export const QUAKE = {
  time: [30, 90],
  rumble: 1, shake: 3, // `quake` starts at the sum
  vents: 4, // this many of the nearest quiet vents start their warning
  jolt: 3.4, // m/s of sideways shove while driving
  grip: 0.7, // share of thrust left while it shakes
}

export const LIGHTNING = {
  first: [10, 16],
  warning: 1.6, strike: 0.4,
  radius: 3.8,
  lead: 0.8, // aims this many seconds ahead of the rover
  offset: [2.5, 7], // and misses that point by this much
  heat: 18, hull: 12, breakChance: 0.175,
  landerGap: 5,
}

export const HEART = {
  along: [100, 114] as Range, // metres down the rift
  radius: 3.4, // solid
  range: 6.5, // ACTION and the choice work this close
  open: 6, // seconds of ACTION
  /** after the choice */
  surge: { heat: 3, pressure: 3.5 }, // the canyon tears open: multiplies both
  ventQuiet: [1.5, 5] as Range,
  quakeEvery: [6, 10] as Range,
}

export const CURIO_RANGE = 3.6

export const TOOL_RULES: Record<ToolId, { uses: number | null; cooldown: number }> = {
  foam: { uses: 1, cooldown: 0 },
  jets: { uses: null, cooldown: 14 },
  flare: { uses: 1, cooldown: 0 },
  anchor: { uses: null, cooldown: 20 },
  kite: { uses: 1, cooldown: 0 },
}
export const TOOL_EFFECTS = {
  foamHull: 25,
  jetsTime: 1.2, jetsSpeed: 17, jetsAccel: 40,
  anchorTime: 8, anchorLightning: 0.5,
  flareRange: 260, // the whole map
}
export const TOOL_COSTS: Record<ToolId, number> = { foam: 200, jets: 260, flare: 320, anchor: 300, kite: 500 }

export const JOBS = {
  /** what an ordinary run in each region brings home; rewards are a share of it */
  runValue: { plains: 240, dunes: 340, highlands: 500, rift: 750 } as Record<RegionId, number>,
  share: { bring: 0.35, fast: 0.35, cool: 0.45, steady: 0.55, scout: 0.4 } as Record<JobKind, number>,
}
