# Ninety Bar

A short, frantic survival game on the surface of Venus: 465 °C, about 92 bar. Your rover starts
dying the moment it lands. Grab samples, fix what breaks, get back to the lander, launch.
Every run buys upgrades that let the next one go further. An original game: own name, art, sound.

**The feeling:** "one more sample" greed against a machine that is audibly coming apart.
A first run lasts 60-100 s. A fully upgraded run lasts about 4 minutes.

## The run
1. **Descent (~12 s).** The lander falls through sulfuric cloud into orange murk. Steer the drift,
   hold the air brake for the last stretch. The air is so thick that plates brake you, not a
   parachute. Landing too fast is a *hard* landing: hull damage and one broken part. Always survivable.
   World coordinates always put the lander at (0,0); drift is flavour plus landing quality.
2. **Surface.** Drive, hold ACTION on a deposit to drill, manage heat and hull, return.
3. **Launch.** Beside the lander, hold ACTION ~2 s. A balloon lifts you out (~5 s), then results.

## Systems
- **Heat 0-100** always rises. The cooler spends coolant to slow it; with no coolant or a broken
  cooler it climbs fast. Drilling and vents add heat. At 100 the hull drains fast (cause `cooked`).
- **Hull** drains slowly and the drain accelerates with surface time: this is the clock. A broken seal
  multiplies it. At 0: `crushed`.
- **Flush:** spend 25 coolant to drop heat by 30 at once. The panic button; it robs your future.
- **Parts** break at random, more often when hot, never two within 8 s and never in the first 12 s.
  seal = hull drains faster; cooler = no passive cooling; motor = half speed; drill = cannot drill.
- **Repair:** toggle it while (nearly) stopped. A needle sweeps; strike inside the zone. 3 hits fix the
  part. A miss costs 3 hull and moves the zone. Driving is locked while repairing. Most urgent broken
  part is picked first: seal, cooler, motor, drill. Toggling again cancels.
- **Deposits:** better kinds sit farther out. basalt near (12-45 m), glass mid (35-80), frost far
  (70-115), on high ground where possible. Exactly one `signal` per run while signalsFound < 3, at
  95-120 m, slow to drill.
- **Cargo:** weight slows the rover slightly per sample. When full, drop the least valuable (never the signal).
- **Vents:** quiet, then 2 s warning, then erupting 3 s. Inside the radius while erupting: large heat.
- **Gusts:** thick air shoves like water. Warned 1.5 s ahead, then push for ~2 s.

## Persistence
Escaping pays full value. Dying pays 25 % (telemetry) and loses the signal. Recovering three signals
completes the story: together they form a bearing that points at Jupiter, and something there is moving.

## Controls
W/S or up/down throttle, A/D or left/right steer, Space or E = ACTION, R = repair, Space = strike while
repairing, F = flush, Q = drop, Esc or P = pause. On-screen controls on touch devices.

## Code map and ownership
| Path | What |
|---|---|
| `src/game/types.ts`, `terrain.ts`, `src/runtime.ts`, `src/App.tsx` | the contract; owned by the lead |
| `src/game/**` (rest) | simulation: pure TypeScript, no three/react |
| `src/world/**` | everything in the canvas |
| `src/ui/**` | DOM: HUD, screens, input, audio |

`live.run` is mutated every step: read it in `useFrame`, never copy it into React state per frame.
HUD components subscribe to `tick` (12 Hz) and read `live.run`. One-off moments come from `onGameEvent`.
