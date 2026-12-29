// Jobs on the station board. STAND-IN: the signatures are the contract.
import type { Job, Meta } from './types'

/** The three jobs on offer now. Changes after every run, the same until then, only unlocked regions. */
export function jobsFor(meta: Meta): Job[] {
  void meta
  return [
    { id: 'a', kind: 'bring', region: 'plains', sample: 'basalt', target: 2, reward: 60 },
    { id: 'b', kind: 'fast', region: 'plains', target: 45, reward: 80 },
    { id: 'c', kind: 'cool', region: 'plains', target: 70, reward: 90 },
  ]
}
/** "Bring back 2 basalt cores" */
export function jobText(job: Job): string { return job.kind }
