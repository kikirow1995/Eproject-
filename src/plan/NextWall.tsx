// The bar shown while a run of walls is being drawn: the next one can be typed
// rather than aimed at — how long it is, then the way it goes.

import { MoveDown, MoveLeft, MoveRight, MoveUp } from 'lucide-react'
import { useState } from 'react'
import type { Vec2 } from '../model/types'
import { BIG_WALL, asMetres } from '../ui/size'

const WAYS: { d: Vec2; label: string; icon: typeof MoveUp }[] = [
  { d: { x: -1, y: 0 }, label: 'left', icon: MoveLeft },
  { d: { x: 0, y: -1 }, label: 'up', icon: MoveUp },
  { d: { x: 0, y: 1 }, label: 'down', icon: MoveDown },
  { d: { x: 1, y: 0 }, label: 'right', icon: MoveRight },
]

/** What has been typed for the next wall, in metres: undefined when there is nothing there, or nothing that makes a wall. */
export const typedLength = (text: string): number | undefined => {
  const n = asMetres(parseFloat(text.replace(',', '.')), BIG_WALL)
  return isFinite(n) && n >= 0.05 ? n : undefined
}

export function NextWall(props: {
  walls: number
  text: string
  onText: (t: string) => void
  /** Degrees the building is turned on the screen: the arrows point the way the walls will go. */
  turned: number
  onGo: (by: Vec2) => void
  onFinish: () => void
  onBack: () => void
}) {
  const len = typedLength(props.text)
  const [asked, setAsked] = useState(false)
  const said = parseFloat(props.text.replace(',', '.'))
  return (
    <div className="float pick-bar draw-bar next-wall" role="group" aria-label="The next wall">
      <label className="next-len">
        <span className="next-word">Next wall</span>
        <span className="with-unit">
          <input
            className="input"
            inputMode="decimal"
            value={props.text}
            placeholder="length"
            aria-label="Length of the next wall"
            onChange={(e) => {
              props.onText(e.target.value)
              setAsked(false)
            }}
          />
          <span className="unit">m</span>
        </span>
      </label>
      <div className={`row next-ways ${len ? 'ready' : ''}`} role="group" aria-label="Which way it goes">
        {WAYS.map((w) => (
          <button key={w.label} className="icon-btn" aria-label={`Draw it going ${w.label}`} title={`Draw it going ${w.label}`} onClick={() => (len ? props.onGo({ x: w.d.x * len, y: w.d.y * len }) : setAsked(true))}>
            {/* in 3D it goes by where the view is seen from as well */}
            <w.icon size={18} style={{ transform: `rotate(calc(var(--turn, 0deg) + ${props.turned}deg))` }} />
          </button>
        ))}
      </div>
      {asked && !len && <span className="tiny">Type how long it is first.</span>}
      {len !== undefined && <span className="tiny next-say">{said > BIG_WALL ? `${Number(len.toFixed(3))} m. ` : ''}Press the way it goes, or tap where it ends.</span>}
      <button className="btn sm" onClick={props.onBack}>
        Undo corner
      </button>
      <button className="btn primary sm" onClick={props.onFinish}>
        {props.walls ? 'Finish this run' : 'Cancel start point'}
      </button>
    </div>
  )
}
