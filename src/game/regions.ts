// The four regions, how far the story has come, and the ids of the odd things lying about.
import type { Meta, RegionId, SampleKind, StoryKind } from './types'

export const REGIONS: RegionId[] = ['plains', 'dunes', 'highlands', 'rift']

/** The region is carried in the low two bits of the seed, so the ground needs nothing else. */
export const regionOf = (seed: number): RegionId => REGIONS[seed & 3]
export const seedFor = (base: number, region: RegionId) => ((base << 2) | REGIONS.indexOf(region)) | 0

export const STORY_KIND: Record<RegionId, StoryKind | null> = {
  plains: 'signal', dunes: 'recorder', highlands: 'keystone', rift: null,
}
export const isStory = (kind: SampleKind): kind is StoryKind =>
  kind === 'signal' || kind === 'recorder' || kind === 'keystone'

/** 1..4, or 5 once the choice has been made and Perch simply keeps flying. */
export function actOf(meta: Meta): 1 | 2 | 3 | 4 | 5 {
  if (meta.ending) return 5
  if (meta.keystonesFound >= 3) return 4
  if (meta.recordersFound >= 3) return 3
  if (meta.signalsFound >= 3) return 2
  return 1
}
export const isUnlocked = (meta: Meta, region: RegionId) => REGIONS.indexOf(region) < actOf(meta)

/** What each region's story find count is, for "2 of 3" displays. The Rift has no count. */
export function storyFoundIn(meta: Meta, region: RegionId): number {
  return region === 'plains' ? meta.signalsFound
    : region === 'dunes' ? meta.recordersFound
      : region === 'highlands' ? meta.keystonesFound : 0
}

export const CURIO_IDS: Record<RegionId, string[]> = {
  plains: ['probe-lens', 'melted-coin', 'round-stone', 'old-parachute-ring'],
  dunes: ['chess-piece', 'lantern-mug', 'glove', 'birthday-tape'],
  highlands: ['tide-stone', 'tooth', 'mirror-frost', 'survey-stake'],
  rift: ['voss-tag', 'small-casing', 'warm-stone', 'fourth-chair'],
}
