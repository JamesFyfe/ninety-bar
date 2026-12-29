import { expect, it } from 'vitest'
import { storyStats } from './campaign'
import { checkStory } from './story-checks'

it('the whole story, players 26 to 50', () => { checkStory(expect, storyStats(26, 25)) }, 120_000)
