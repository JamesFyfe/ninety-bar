import { expect, it } from 'vitest'
import { regionTable } from './campaign'

it('The Rift: the finale needs a strong rover, and a maxed one gets out', () => {
  const table = regionTable('rift')
  console.table(table)
  expect(table['rift 1, story']['story %']).toBeLessThan(20)
  expect(table['rift 3, story']['story %']).toBeGreaterThan(85)
  // Richest ground in the game for a rover that can take it
  expect(table['rift 3, farm'].credits).toBeGreaterThan(1200)
}, 120_000)
