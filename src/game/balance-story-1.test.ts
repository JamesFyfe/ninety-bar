import { expect, it } from 'vitest'
import { storyStats } from './campaign'
import { checkStory } from './story-checks'

it('the whole story, players 1 to 25', () => { checkStory(expect, storyStats(1, 25)) }, 120_000)
