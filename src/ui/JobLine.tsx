import { jobText } from '../game/jobs'
import type { GameState, JobState } from '../game/types'
import { clamp, clockText } from './hooks'
import { JobIcon } from './icons'

/** progress is in the job's own unit: samples, seconds, highest heat, repairs, or farthest metres */
function measure({ job, progress }: JobState): string {
  switch (job.kind) {
    case 'fast': return clockText(Math.max(0, Math.ceil(job.target - progress)))
    case 'cool': return `${Math.round(progress)} of ${job.target}`
    case 'scout': return `${Math.min(job.target, Math.floor(progress))} / ${job.target} m`
    default: return `${Math.min(progress, job.target)} / ${job.target}`
  }
}

export function JobLine({ run }: { run: GameState }) {
  const state = run.job
  if (!state) return null
  const { job, progress, status } = state
  // Limits use themselves up; goals fill. Both read as "how much of the job is behind me".
  const limit = job.kind === 'fast' || job.kind === 'cool'
  const share = clamp(progress / job.target)
  const reached = status === 'done' || (status === 'open' && !limit && progress >= job.target)
  const tight = status === 'open' && limit && share > 0.85
  return (
    <div className={`job plate ${status} ${reached ? 'reached' : ''} ${tight ? 'tight' : ''}`} role="group" aria-label="Job">
      <JobIcon kind={job.kind} size={20} />
      <span className="job-text">{jobText(job)}</span>
      <span className="job-count">{status === 'failed' ? 'Failed' : status === 'done' ? 'Done' : reached ? 'Get home' : measure(state)}</span>
      {status === 'open' && <span className="job-bar"><i style={{ transform: `scaleX(${share})` }} /></span>}
    </div>
  )
}
