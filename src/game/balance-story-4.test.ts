import { expect, it } from 'vitest'
import { storyStats } from './campaign'
import { checkStory } from './story-checks'

it('the whole story, players 76 to 100', () => { checkStory(expect, storyStats(76, 25)) }, 120_000)
