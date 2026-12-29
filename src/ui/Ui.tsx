import { useEffect } from 'react'
import { useApp } from '../runtime'
import { installAudio } from './audio'
import { useCoarse } from './hooks'
import { Hud } from './Hud'
import { installInput } from './input'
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
  const touch = useCoarse()
  useEffect(() => {
    const stops = [installInput(), installAudio(), installPromptMemory(), installRadio()]
    return () => stops.forEach((stop) => stop())
  }, [])

  return (
    <div className="ui">
      {screen === 'playing' && <Hud touch={touch} />}
      {screen === 'title' && <Title touch={touch} />}
      {screen === 'paused' && <Pause touch={touch} />}
      {screen === 'results' && <Results />}
      {screen === 'station' && <Station />}
    </div>
  )
}
