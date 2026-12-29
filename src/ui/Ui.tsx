import { useApp } from '../runtime'

// STUB: replaced by the UI work. Everything in the DOM above the canvas starts here.
export function Ui() {
  const { screen, startRun } = useApp()
  if (screen === 'playing') return null
  return <button style={{ position: 'fixed', inset: 'auto auto 20px 20px' }} onClick={startRun}>Start</button>
}
