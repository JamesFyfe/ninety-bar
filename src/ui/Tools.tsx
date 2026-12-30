import type { CSSProperties } from 'react'
import { TOOL_EFFECTS, TOOL_RULES } from '../game/config'
import type { GameState, ToolState } from '../game/types'
import { Key } from './Key'
import { ToolIcon } from './icons'
import { TOOL_NAME } from './labels'

/** What the slot looks like, shared by the plate on the HUD and the thumb button. */
export function toolState(run: GameState, t: ToolState) {
  const max = TOOL_RULES[t.id].cooldown
  const lasting = t.id === 'jets' ? run.effects.jets / TOOL_EFFECTS.jetsTime : t.id === 'anchor' ? run.effects.anchor / TOOL_EFFECTS.anchorTime : 0
  const spent = t.uses === 0
  return {
    spent, ready: !spent && t.cooldown <= 0, active: lasting > 0,
    style: { '--cool': lasting > 0 ? 0 : max ? t.cooldown / max : 0, '--last': lasting } as CSSProperties,
    label: `${TOOL_NAME[t.id]}: ${spent ? 'used' : t.cooldown > 0 ? `ready in ${Math.ceil(t.cooldown)} seconds` : 'ready'}`,
  }
}

/** Two sockets beside the coolant. The shade unwinds as a tool comes back; a bright edge runs down while it works. */
export function ToolSlots({ run }: { run: GameState }) {
  if (!run.tools.length) return null
  return (
    <div className="tools" role="group" aria-label="Tools">
      {run.tools.map((t, i) => {
        const s = toolState(run, t)
        return (
          <div key={t.id} className={`tool plate ${s.active ? 'active' : s.ready ? 'ready' : ''} ${s.spent ? 'spent' : ''}`} style={s.style} role="img" aria-label={s.label}>
            <span className="tool-face"><ToolIcon id={t.id} size={30} /><i className="sweep" /></span>
            <span className="tool-foot">
              <Key k={String(i + 1)} />
              {s.spent ? 'Used' : t.cooldown > 0 && !s.active ? `${Math.ceil(t.cooldown)} s` : TOOL_NAME[t.id]}
            </span>
          </div>
        )
      })}
    </div>
  )
}
