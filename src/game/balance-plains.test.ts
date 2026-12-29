import { expect, it } from 'vitest'
import { regionTable } from './campaign'

it('Basalt Plains: the signal is a stretch at level 1 and safe at level 3', () => {
  const table = regionTable('plains')
  console.table(table)
  expect(table['plains 1, story']['story %']).toBeGreaterThan(35)
  expect(table['plains 1, story']['story %']).toBeLessThan(75)
  expect(table['plains 3, story']['story %']).toBeGreaterThan(85)
}, 120_000)
