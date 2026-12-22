// Where the thing selected on a wall is, to be read off and typed: from the
// corner on either hand, and up from the floor.

import { BIG, SizeInput } from '../ui/size'

export type Along = 'left' | 'right' | 'up'

export function WallPlace(props: {
  /** Metres: to the middle of an item, to the near edge of a door or a window. */
  left: number
  right: number
  /** Undefined: it always stands on the floor. */
  up?: number
  edges?: boolean
  L: number
  onSet: (what: Along, metres: number, visit: number) => void
}) {
  const to = props.edges ? 'edge' : 'middle'
  const box = (what: Along, label: string, value: number, title: string) => (
    <label className="wall-place-box">
      <span>{label}</span>
      <SizeInput className="input" value={value} dp={3} min={0} big={what === 'up' ? BIG : Math.max(BIG, props.L)} title={title} onChange={(n, visit) => props.onSet(what, n, visit)} />
    </label>
  )
  return (
    <div className="float wall-place" role="group" aria-label="Where it is on the wall, in metres">
      {box('left', 'From left', props.left, `Metres from the left-hand corner to its ${to}. Big numbers are taken as millimetres`)}
      {box('right', 'From right', props.right, `Metres from the right-hand corner to its ${to}`)}
      {props.up !== undefined && box('up', props.edges ? 'Sill up' : 'Up', props.up, `Metres up from the floor to its ${props.edges ? 'bottom edge' : 'middle'}`)}
    </div>
  )
}
