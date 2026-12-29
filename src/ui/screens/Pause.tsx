import { useState } from 'react'
import { useApp } from '../../runtime'
import { Button, Controls, MuteButton } from './shared'

export function Pause({ touch }: { touch: boolean }) {
  const { setScreen, startRun } = useApp()
  const [leaving, setLeaving] = useState(false)
  return (
    <main className="screen paused">
      <div className="pause-panel plate">
        <h1>Paused</h1>
        <p>The pressure waits for you.</p>
        <div className="menu">
          <Button primary onClick={() => setScreen('playing')}>Resume</Button>
          {leaving ? (
            <>
              <p className="warn-text">You lose this run and its samples.</p>
              <Button onClick={startRun}>New descent</Button>
              <Button onClick={() => setScreen('title')}>Quit to title</Button>
            </>
          ) : <Button onClick={() => setLeaving(true)}>Abandon run</Button>}
          <MuteButton />
        </div>
        <Controls touch={touch} />
      </div>
    </main>
  )
}
