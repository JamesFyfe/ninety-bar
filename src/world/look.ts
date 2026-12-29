// One planet, four kinds of air and ground. Everything that differs by region and is only a number lives here.
import { Color } from 'three'
import type { RegionId } from '../game/types'

type RGB = [number, number, number]
export interface Look {
  /** colour of the air at eye level, its thickness, and how strongly the ground lights it from below (0..1) */
  fog: Color; density: number; under: number
  /** thickness in the menus, where the lander should read cleanly */
  showDensity: number
  /** image light: horizon, zenith, ground, and the soft overhead source */
  env: { side: RGB; top: RGB; low: RGB; key: RGB }
  envPower: number
  sun: Color; sunPower: number
  dust: RGB
  rock: RGB
  /** how much the far ridges in the sky show */
  ridge: number
  /** ground shader: dune, highland, rift weights */
  kind: RGB
  /** ambient ground haze and drifting dust */
  low: number; motes: number; drift: number
}

const c = (r: number, g: number, b: number) => new Color(r, g, b)

export const LOOKS: Record<RegionId, Look> = {
  plains: {
    fog: c(0.44, 0.135, 0.022), density: 0.0235, under: 0, showDensity: 0.019,
    env: { side: [0.55, 0.25, 0.1], top: [1.5, 1.12, 0.78], low: [0.09, 0.045, 0.028], key: [1.4, 1.25, 1] }, envPower: 1,
    sun: c(1, 0.76, 0.53), sunPower: 1.5, dust: [0.62, 0.27, 0.085], rock: [0.034, 0.022, 0.0165], ridge: 1, kind: [0, 0, 0],
    low: 0.42, motes: 0.75, drift: 0,
  },
  dunes: {
    fog: c(0.3, 0.142, 0.052), density: 0.031, under: 0, showDensity: 0.022,
    env: { side: [0.42, 0.26, 0.15], top: [1.3, 1.02, 0.76], low: [0.05, 0.038, 0.03], key: [1.7, 1.45, 1.15] }, envPower: 1.05,
    sun: c(1, 0.8, 0.6), sunPower: 1.7, dust: [0.36, 0.215, 0.115], rock: [0.026, 0.022, 0.02], ridge: 0.45, kind: [1, 0, 0],
    low: 0.6, motes: 1, drift: 0.2,
  },
  highlands: {
    fog: c(0.6, 0.335, 0.13), density: 0.0118, under: 0, showDensity: 0.011,
    env: { side: [0.8, 0.56, 0.36], top: [1.75, 1.55, 1.3], low: [0.14, 0.11, 0.09], key: [1.9, 1.85, 1.75] }, envPower: 1,
    sun: c(1, 0.9, 0.76), sunPower: 2.1, dust: [0.7, 0.5, 0.3], rock: [0.085, 0.066, 0.055], ridge: 1.5, kind: [0, 1, 0],
    low: 0.16, motes: 0.4, drift: 0,
  },
  rift: {
    fog: c(0.17, 0.036, 0.012), density: 0.0215, under: 1, showDensity: 0.018,
    env: { side: [0.5, 0.14, 0.055], top: [0.62, 0.36, 0.25], low: [0.62, 0.11, 0.025], key: [0.75, 0.55, 0.45] }, envPower: 0.95,
    sun: c(1, 0.62, 0.42), sunPower: 0.95, dust: [0.3, 0.09, 0.03], rock: [0.02, 0.0125, 0.0115], ridge: 0.8, kind: [0, 0, 1],
    low: 0.5, motes: 0.9, drift: 0,
  },
}
