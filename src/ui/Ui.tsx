import { useEffect } from 'react'
import { useApp } from '../runtime'
import { installAudio } from './audio'
import { usePadNames, useTouch } from './device'
import { Hud } from './Hud'
import { installInput } from './input'
import { installPad } from './pad'
import { installPromptMemory } from './Prompt'
import { installRadio } from './radio'
import { Pause } from './screens/Pause'
import { Results } from './screens/Results'
import { Title } from './screens/Title'
import { Station } from './screens/Station'
import './theme.css'
import './hud.css'
import './repair.css'
import './run.css'
import './touch.css'
import './screens.css'

export function Ui() {
  const screen = useApp((s) => s.screen)
  const touch = useTouch()
  const pad = usePadNames()
  useEffect(() => {
    const stops = [installInput(), installPad(), installAudio(), installPromptMemory(), installRadio()]
    return () => stops.forEach((stop) => stop())
  }, [])

  return (
    <div className={`ui ${pad ? 'with-pad' : ''}`}>
      {screen === 'playing' && <Hud touch={touch} />}
      {screen === 'title' && <Title touch={touch} />}
      {screen === 'paused' && <Pause touch={touch} />}
      {screen === 'results' && <Results />}
      {screen === 'station' && <Station />}
    </div>
  )
}
