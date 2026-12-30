# Ninety Bar

A short, frantic survival game on the surface of Venus: 465 °C, about 92 bar. Your rover starts
dying the moment it lands. Grab samples, fix what breaks, get back to the lander, launch.
Between runs you live on Perch, a balloon station in the kind air 54 km up. The story is in STORY.md.
An original game: own name, art, sound, characters.

**The feeling:** "one more sample" greed against a machine that is audibly coming apart, and a slow
suspicion that you are being asked a question.

## The loops
- **Ten seconds:** read the ground, dodge the vent, hold the drill, watch two dials.
- **One run (1.5 to 4 min):** descend, go out, decide how greedy to be, fix what breaks, get home.
- **Between runs (under a minute):** hear the radio, pick a region, take a job, spend, choose two tools.
- **One act (about 6 to 9 runs):** three story finds in one region open the next region.
- **The whole story:** about 25 to 30 runs, one to one and a half hours.

Flow: Title -> Station -> (region, job, tools) -> descent -> surface -> ascent -> Results -> Station.

## The run
1. **Descent (~12 s).** Steer the drift, hold the air brake for the last stretch. Too fast is a *hard*
   landing: hull damage and one broken part. Always survivable.
2. **Surface.** Drive, hold ACTION on a deposit to drill, manage heat and hull, return.
3. **Launch.** Beside the lander, hold ACTION ~2 s. A balloon lifts you out (~5 s), then results.

## Core systems
- **Heat 0-100** always rises. The cooler spends coolant to slow it. At 100 the hull drains fast (`cooked`).
- **Hull** drains slowly and the drain accelerates with surface time: this is the clock. At 0: `crushed`.
- **Flush:** 25 coolant for 30 heat at once.
- **Parts** break at random, more often when hot, never two within 8 s and never in the first 12 s.
- **Cargo** slows the rover slightly per sample. When full, drop the least valuable (never a story find).
- **Vents:** quiet, 2 s warning, erupting 3 s. **Gusts:** warned 1.5 s ahead, then push ~2 s.
- **Glint (rare, at most one a run):** lava glass uncovered somewhere 25-60 m from the rover, worth three
  times its price for about 25 s before it cools.
- **Quake (rare, at most one a run):** the ground shakes ~3 s and several vents go off early. Telegraphed
  by a second of rumble (`quake` starts high, vents warn as usual).

## Five parts, five repairs
Stop, press R, and driving locks. Each game takes a competent player 3 to 6 s. A mistake costs 3 hull.
R again leaves; leaving loses that game's progress. Most urgent first: seal, cooler, motor, drill, antenna.

| Part | While broken | Repair | What the hands do |
|---|---|---|---|
| Seal | hull drains faster, steam jet | **Clamp** three bolts | Hold ACTION to build pressure, let go inside the band. Past the top it slips. |
| Cooler | no passive cooling | **Bleed** the line | Steer left/right to keep a wandering bubble inside a drifting band until bled. |
| Motor | half speed | **Time** the gears | Strike as a sweeping needle crosses the zone. Three hits, each sweep faster. |
| Drill | cannot drill | **Set** the teeth | Press a shown row of 5 directions in order before the time runs out. |
| Antenna | strip goes dark but for the lander | **Tune** the wave | Turn the dial until your wave lies on the station's, and hold it. |

Bleed has no single "mistake": leaving the band drains progress, and hitting the end stop costs the hull.
Tune has none either, but overshooting loses match: it is the calm one, on a clock that is not calm.

## Four regions
| Region | Act | Ground | Danger | Common finds | Story find |
|---|---|---|---|---|---|
| Basalt Plains | 1 | gentle | vents | basalt, glass, frost | signal |
| Ash Dunes | 2 | long dunes, poor visibility | frequent, stronger gusts | basalt, glass, sulfide | recorder, in a dead rover |
| Frost Highlands | 3 | terraces and gullies, cooler and thinner air | lightning | frost, zircon, sulfide | keystone |
| The Rift | 4 | a canyon downhill to the heart | hottest, heaviest, many vents | glass, zircon, ripple | the heart |

- **Highlands** heat and pressure are lower (this is true of Venus), the ground and the lightning are worse.
- **Lightning:** a marked circle for 1.6 s, then a strike: heat, hull, and it may break a part. It hunts
  near the rover but always leaves time to drive out.
- Each region expects about one more upgrade level than the last. Earlier regions stay worth visiting.
- Exactly one story find per run in a region whose three are not all found.

## The heart (Act 4)
At the far end of the Rift, `heart` is sealed. Hold ACTION ~6 s to open it. It then waits: the UI puts the
question and both answers on screen, the clock keeps running. After the choice the canyon comes apart: vents
fire far more often, quakes come every few seconds, and the player has to get home. Escaping sets
`meta.ending`. Dying means coming back: the heart is sealed again and the choice is open again. After the
ending the heart is gone and the Rift is an ordinary, very rich region.

## Station
- **Upgrades (8 lines, 3 levels):** insulation, coolant, hull, motor, drill, cargo, antenna (strip range),
  suspension (slopes and gusts).
- **Tools (buy once, carry two):** *Patch foam* restores 25 hull, once a run. *Jets* throw the rover forward
  for 1.2 s, cooldown 14 s. *Survey flare* shows everything on the strip for the rest of the run, once.
  *Ground anchor* ignores gusts and quakes and halves lightning for 8 s, cooldown 20 s. *Courier kite* sends
  the rack up at once, story find included, paid in full even if the rover dies, once a run.
- **Jobs:** three on the board, new after every run. Take one or none. *Bring* n of a kind, *fast* launch
  within a time, *cool* never above a heat, *steady* escape with at least two repairs and no mistake,
  *scout* reach a distance and get home. Paid only on escape.
- **Field notes:** every sample kind and all sixteen curios, with what is still missing shown as gaps.
- **Log:** story chapters found so far.

## Persistence
Escaping pays full value. Dying pays 25 % of ordinary samples (telemetry) and loses story finds, unless
banked by kite. Curios are kept either way. First-release saves carry over.

## Controls
W/S or up/down throttle, A/D or left/right steer, Space or E = ACTION, R = repair, F = flush, Q = drop,
1 and 2 = tools, Esc or P = pause, M = sound. While repairing: Space strikes and clamps, A/D or left/right
steer bleed and tune, arrows or WASD answer the teeth. On-screen controls on touch devices.
Controller: left stick or d-pad steers and answers the teeth, RT/LT throttle, A = ACTION, X = repair, Y = flush,
B = drop (or leave a repair), LB/RB = tools, Menu = pause, View = sound. `ui/pad.ts` reads it, `ui/device.ts` knows
which controls are in use; write hints with `ui/Key.tsx` so they name the right button.

## Code map and ownership
| Path | What |
|---|---|
| `src/game/types.ts`, `terrain.ts`, `regions.ts`, `src/runtime.ts`, `src/App.tsx` | the contract; owned by the lead |
| `src/game/**` (rest) | simulation: pure TypeScript, no three/react |
| `src/world/**` | everything in the canvas |
| `src/ui/**` except `screens/` | in-run DOM: HUD, repairs, radio, input, audio |
| `src/ui/screens/**`, `screens.css`, `src/story/**` | station, menus, results, and all the writing |

`live.run` is mutated every step: read it in `useFrame`, never copy it into React state per frame.
HUD components subscribe to `tick` (12 Hz) and read `live.run`. One-off moments come from `onGameEvent`.
