import { expect, it } from 'vitest'
import { regionTable } from './campaign'

it('Ash Dunes: beyond a level 1 rover, worth it at level 2, safe at level 3', () => {
  const table = regionTable('dunes')
  console.table(table)
  expect(table['dunes 1, story']['story %']).toBeLessThan(35)
  expect(table['dunes 2, story']['story %']).toBeGreaterThan(35)
  expect(table['dunes 3, story']['story %']).toBeGreaterThan(85)
  // Even too early a visit pays something if the player turns back in time
  expect(table['dunes 1, farm']['escape %']).toBeGreaterThan(75)
}, 120_000)
