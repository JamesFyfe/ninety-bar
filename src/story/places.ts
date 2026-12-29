// Who is speaking, where the runs go, and what the heart asks.
import type { Ending, RegionId } from '../game/types'
import type { Speaker } from './types'

export const CAST: Record<Speaker, { name: string; role: string }> = {
  marit: { name: 'Marit', role: 'Station lead' },
  bo: { name: 'Bo', role: 'Engineer' },
  noor: { name: 'Noor', role: 'Geologist' },
  voss: { name: 'Voss', role: 'Lantern' },
  mars: { name: 'Mars', role: 'Relay' },
}

export const ACT_TITLE = { 1: 'The Count', 2: 'The Lantern', 3: 'The Shoreline', 4: 'The Door' } as const

export const REGION_INFO: Record<RegionId, { name: string; blurb: string; danger: string }> = {
  plains: {
    name: 'Basalt Plains',
    blurb: 'Old lava, flat and cracked, as far as the lamp goes. Easy driving. Everyone learns here.',
    danger: 'Vents. They hiss for two seconds first.',
  },
  dunes: {
    name: 'Ash Dunes',
    blurb: 'Long soft ridges and very little to see. Lantern came down out here eleven years ago.',
    danger: 'Strong gusts, one after another, and you can\'t see far.',
  },
  highlands: {
    name: 'Frost Highlands',
    blurb: 'Terraces and gullies under a metal frost. The air is thinner and a little cooler.',
    danger: 'Lightning. Get out of the marked circle.',
  },
  rift: {
    name: 'The Rift',
    blurb: 'The deepest ground there is. One canyon, one way in, and the same way back.',
    danger: 'Heat, weight and vents. It is uphill all the way home.',
  },
}

/** What the heart asks, and the two answers. Read with the clock running, so it is short. */
export const HEART: { question: string[]; choices: Record<Ending, { label: string; text: string }> } = {
  question: ['The count is over. It is waiting for you to say something.', 'Is the sea back yet?'],
  choices: {
    answer: { label: 'Answer', text: 'Tell them about the clouds. Tell them to come.' },
    silence: { label: 'Put it out', text: 'Let the light go dark. They can stop waiting.' },
  },
}
