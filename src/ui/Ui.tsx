import { useEffect } from 'react'
import { useApp } from '../runtime'
import { installAudio } from './audio'
import { useCoarse } from './hooks'
import { Hud } from './Hud'
import { installInput } from './input'
import { Pause } from './screens/Pause'
import { Results } from './screens/Results'
import { Title } from './screens/Title'
import { Workshop } from './screens/Workshop'
import './theme.css'
import './hud.css'
import './screens.css'

export function Ui() {
  const screen = useApp((s) => s.screen)
  const touch = useCoarse()
  useEffect(() => {
    const stops = [installInput(), installAudio()]
    return () => stops.forEach((stop) => stop())
  }, [])

  return (
    <div className="ui">
      {screen === 'playing' && <Hud touch={touch} />}
      {screen === 'title' && <Title touch={touch} />}
      {screen === 'paused' && <Pause touch={touch} />}
      {screen === 'results' && <Results />}
      {screen === 'workshop' && <Workshop />}
    </div>
  )
}
