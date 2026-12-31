// What stands in a room, in a list of it: Find, the panel of a room, the card of one, and the Assets page.

import { ChevronDown, ChevronRight, Footprints } from 'lucide-react'
import { Fragment, useState, type ComponentType, type ReactNode } from 'react'
import { catOf, iconOf, lotName, lots, numbersOf, typeName } from '../model/assets'
import { useProject, useStore, type Target } from '../model/store'
import type { Asset, ID } from '../model/types'
import { AssetIcon } from './AssetIcon'

export interface RowOf {
  pad: number
  icon: ReactNode
  name: string
  sub?: string
  target: Target
  on?: boolean
}

function Plain({ pad, icon, name, sub, target, on, walk }: RowOf & { walk?: boolean }) {
  return (
    <div className={`tree-row ${on ? 'on' : ''}`} style={{ paddingLeft: pad }} onClick={() => useStore.getState().goTo(target)}>
      {icon}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="two-lines small">{name}</div>
        {sub && <div className="two-lines tiny muted">{sub}</div>}
      </div>
      {walk && (
        <button
          className="icon-btn sm"
          title="Walk to it in 3D"
          aria-label={`Walk to ${name} in 3D`}
          onClick={(e) => {
            e.stopPropagation()
            useStore.getState().goTo(target, true)
          }}
        >
          <Footprints size={16} />
        </button>
      )}
    </div>
  )
}
/** The same, with a way to walk to it: for a page that is not the plan. */
export const WalkRow = (x: RowOf) => <Plain {...x} walk />

/**
 * Equipment or furniture, a line each. Where there are several of one thing out of the library they are counted, with
 * their numbers under it, and a press opens it to go to any one of them. `Row`: the line that the list they are in has.
 */
export function ThingRows({ list, pad = 4, on, Row = Plain }: { list: readonly Asset[]; pad?: number; on?: ID; Row?: ComponentType<RowOf> }) {
  const p = useProject()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  return lots(list).map((x) => {
    const [a, more] = x.items
    const icon = <AssetIcon kind={iconOf(a)} size={16} color={catOf(a).color} />
    const is = a.lib ? typeName(a, p) : catOf(a).label
    if (!more) return <Row key={a.id} pad={pad} on={on === a.id} icon={icon} name={a.name} sub={[a.tag, is !== a.name && is].filter(Boolean).join(' · ')} target={{ t: 'asset', id: a.id }} />
    const shown = open[x.key] ?? x.items.some((q) => q.id === on)
    return (
      <Fragment key={x.key}>
        <div className="tree-row" style={{ paddingLeft: pad }} onClick={() => setOpen((o) => ({ ...o, [x.key]: !shown }))}>
          {icon}
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="two-lines small">{lotName(x)}</div>
            <div className="two-lines tiny muted">{numbersOf(x.items)}</div>
          </div>
          <button className="tw" aria-label={shown ? 'Close' : 'Open'} aria-expanded={shown}>
            {shown ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
        </div>
        {shown && x.items.map((q) => <Row key={q.id} pad={pad + 22} on={on === q.id} icon={null} name={q.tag || q.name} target={{ t: 'asset', id: q.id }} />)}
      </Fragment>
    )
  })
}
