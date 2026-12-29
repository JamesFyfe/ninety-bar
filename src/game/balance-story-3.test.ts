import { expect, it } from 'vitest'
import { storyStats } from './campaign'
import { checkStory } from './story-checks'

it('the whole story, players 51 to 75', () => { checkStory(expect, storyStats(51, 25)) }, 120_000)
