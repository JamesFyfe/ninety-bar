import { expect, it } from 'vitest'
import { CAUTIOUS, GREEDY, atLevel, idleLife, survey } from './campaign'
import { UPGRADES } from './meta'

it('first runs: kind to the careful, hard on the greedy, no time to stand about', () => {
  const table = {
    'stock, cautious': survey(atLevel(0), CAUTIOUS),
    'stock, cautious, hard landing': survey(atLevel(0), { ...CAUTIOUS, brakes: false }),
    'stock, greedy': survey(atLevel(0), GREEDY),
  }
  const idle = { stock: idleLife(atLevel(0)), max: idleLife(atLevel(3)) }
  console.table(table)
  console.table(idle)
  const cheapest = Math.min(...Object.values(UPGRADES).map((u) => u.costs[0]))
  expect(table['stock, cautious']['escape %']).toBeGreaterThan(75)
  expect(table['stock, cautious'].credits).toBeGreaterThanOrEqual(cheapest)
  expect(table['stock, greedy']['escape %']).toBeLessThan(30)
  expect(idle.stock.min).toBeGreaterThanOrEqual(60)
  expect(idle.stock.max).toBeLessThanOrEqual(110)
  expect(idle.max.median).toBeGreaterThan(200)
}, 120_000)
