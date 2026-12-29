import type { GameEvent, GameState, Input, Meta } from './types'

// STUB: replaced by the simulation work. Signatures are the contract.
export function createRun(seed: number, meta: Meta): GameState {
  void meta
  return {
    seed, phase: 'surface', phaseTime: 0, surfaceTime: 0,
    craft: { x: 0, z: 0, altitude: 0, vy: 0, braking: false },
    rover: { x: 0, z: 8, heading: 0, speed: 0, drilling: false },
    heat: 20, hull: 100, maxHull: 100, coolant: 100, maxCoolant: 100,
    parts: {
      seal: { id: 'seal', broken: false }, cooler: { id: 'cooler', broken: false },
      motor: { id: 'motor', broken: false }, drill: { id: 'drill', broken: false },
    },
    repair: null,
    deposits: [
      { id: 0, kind: 'basalt', x: 12, z: -10, progress: 0, taken: false },
      { id: 1, kind: 'glass', x: -20, z: -24, progress: 0, taken: false },
      { id: 2, kind: 'frost', x: 30, z: -40, progress: 0, taken: false },
      { id: 3, kind: 'signal', x: -14, z: -60, progress: 0, taken: false },
    ],
    vents: [{ id: 0, x: 14, z: -28, radius: 5, mode: 'quiet', timer: 4 }],
    cargo: [], cargoMax: 4,
    gust: { angle: 0, strength: 0, warning: false },
    nearDeposit: null, nearLander: true, launchCharge: 0, lossCause: null,
  }
}

/** Advances state in place by dt seconds and returns what happened. */
export function stepRun(state: GameState, input: Input, dt: number): GameEvent[] {
  const r = state.rover
  r.heading += input.steer * 1.8 * dt
  r.speed = input.throttle * 8
  r.x += Math.sin(r.heading) * r.speed * dt
  r.z -= Math.cos(r.heading) * r.speed * dt
  state.phaseTime += dt
  state.surfaceTime += dt
  return []
}
