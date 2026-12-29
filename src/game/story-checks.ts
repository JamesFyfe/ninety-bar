// The targets for a whole playthrough, shared by the story balance tests, which are split to run side by side.
import type { ExpectStatic } from 'vitest'
import type { storyStats } from './campaign'

export function checkStory(expect: ExpectStatic, stats: ReturnType<typeof storyStats>) {
  const { all, acts, total, shortest, longest } = stats
  console.table(acts)
  console.log(`runs to finish the story: median ${total}, range ${shortest} to ${longest}`)
  for (const { meta } of all) expect(meta.ending).toBe('answer')
  expect(total).toBeGreaterThanOrEqual(24)
  expect(total).toBeLessThanOrEqual(31)
  for (const act of [1, 2, 3]) {
    expect(acts[act]['story % on arrival']).toBeGreaterThanOrEqual(35)
    expect(acts[act]['story % on arrival']).toBeLessThanOrEqual(act === 3 ? 65 : 70)
  }
  // Each region meets a better rover than the last
  for (const act of [1, 2, 3]) expect(acts[act]['level on arrival']).toBeGreaterThan(acts[act - 1]['level on arrival'])
}
