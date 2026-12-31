// The menu of furniture and equipment, beside the drawing or along the bottom of a phone. One is chosen by its picture and then put in with
// a tap on the drawing, again and again, until another is chosen or the menu is put away: so it stays where it is while things are put in,
// and its first line says what is in hand, the number that the last one was given, and what can be done with that.

import { CopyPlus, List, Plug, RotateCw, Search, Undo2, X } from 'lucide-react'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { usePutting, type Putting } from '../model/atHand'
import { findKinds } from '../model/itemsearch'
import { thingsIn, type LibThing } from '../model/library'
import { useMine } from '../model/made'
import { kindName } from '../model/catalog'
import { findRoom } from '../model/ops'
import type { Model } from '../model/putting'
import { forRoom, groupsFirst, howUsual } from '../model/roomthings'
import { canFurnish } from '../model/roomuse'
import { ASSET_TYPES } from '../model/site'
import { findThings } from '../model/thingsearch'
import { useProject, useStore, useUi } from '../model/store'
import type { ID } from '../model/types'
import { KindIcon } from '../plan/symbols'
import { useTourFolds } from '../tour/state'
import { useFloating } from '../ui/floating'
import { SIDEWAYS, useIsPhone, useScreen } from '../ui/kit'
import { sayRoom } from '../ui/room'
import { takeUp } from './Dock'
import { Furnish } from './Furnish'
import { pickKind } from './ItemTray'
import { Colours, ThingPicture } from './ThingBits'
import { closeThings, placeFor, useMenu } from './things'
import { useShelf } from './useShelf'
import './things.css'

/** A picture and its name under it, px: as narrow as it may be, and as tall as it is. */
const LEAST = 78
const TALL = 96
const GAP = 6
const PIC = 58
const HEAD = 28
/** A heading with a press at the end of it. */
const HEAD_PRESS = 46
/** How many of those used lately are shown: more, and what is under them is out of sight on a phone. */
const LATELY = 8
/** The colours that a thing was last put in in, for the next time that it is chosen. */
const worn = new Map<ID, string[] | undefined>()

interface Section {
  name: string
  list: Model[]
}
/** One line of the menu: a heading, or a row of pictures. */
interface Line {
  y: number
  h: number
  of: Section
  row?: Model[]
}

const models = (list: Iterable<LibThing>): Model[] => [...list].filter((t): t is Model => t.spec.t === 'model')

export default function ThingsPanel() {
  const p = useProject()
  const ui = useUi()
  const m = usePutting(true)
  const shelf = useShelf()
  const phone = useIsPhone()
  const side = useScreen(SIDEWAYS)
  const small = phone || side
  const { folded, typed, room } = useMenu()
  // in a demo it makes way for what is being shown on the drawing, as the panels do
  const away = useTourFolds()
  const [colours, setColours] = useState(false)
  const f = useFloating('things', { off: small })
  const panel = f.ref

  // everything else that lies over the drawing keeps clear of it, as it does of the tools
  useLayoutEffect(() => {
    const el = panel.current
    const ws = el?.closest('.workspace') as HTMLElement | null
    if (!el || !ws) return
    const tell = () => sayRoom(ws)
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => {
      ro.disconnect()
      sayRoom(ws, el)
    }
  }, [panel, small, f.moved])

  // on a phone or a tablet what is picked on the drawing needs the room that this has
  const narrow = useScreen('(max-width: 1180px)')
  const picked = (small || narrow) && !!ui.selection
  useEffect(() => {
    if (picked) closeThings()
  }, [picked])

  const t = m && ui.tool === 'asset' ? m.thingBy(ui.placeLib) : undefined
  const shut = small ? (folded || away) && !!t : f.shut
  const mine = useMine()
  const lately = useStore((s) => s.settings.recentThings)
  const building = p.buildings.find((b) => b.id === ui.buildingId)
  const its = room ? findRoom(p, room) : undefined
  const r = its?.r
  const at = its ? { buildingId: its.b.id, levelId: its.l.id, roomId: its.r.id } : { buildingId: ui.buildingId }
  const able = its ? canFurnish(p, its.b, its.r) : !!building?.levels.some((l) => l.rooms.some((x) => canFurnish(p, building, x)))

  const first = groupsFirst(building?.grounds ? 'out' : p.premises)
  const home = p.premises === 'domestic'
  const { all, own, groups } = useMemo(() => {
    const own = models(thingsIn(mine)).filter((t) => !shelf.has(t.id))
    const groups = new Map<string, Model[]>()
    for (const t of models(shelf.values())) groups.set(t.group, [...(groups.get(t.group) ?? []), t])
    const usual = howUsual(home)
    for (const list of groups.values()) list.sort((a, b) => (usual.get(a.id) ?? 99) - (usual.get(b.id) ?? 99))
    return { all: [...own, ...[...groups.values()].flat()], own, groups }
  }, [shelf, mine, home])
  // what was used lately stays in the order that it was in when this was opened: it is not to move about under the finger
  const [had] = useState(lately)
  const deferred = useDeferredValue(typed)
  const sections = useMemo<Section[]>(() => {
    if (deferred.trim()) return [{ name: '', list: findThings(all, deferred) }]
    const by = new Map(all.map((t) => [t.id, t]))
    const of = (ids: readonly ID[]) => ids.flatMap((id) => by.get(id) ?? [])
    const at = (g: string) => ((i) => (i < 0 ? 99 : i))(first.indexOf(g))
    return [
      { name: r ? `For this room: ${r.name}` : '', list: r ? of(forRoom(r.type, home)) : [] },
      { name: 'Used lately', list: of(had ?? []).slice(0, LATELY) },
      { name: 'Mine', list: own },
      ...[...groups].map(([name, list]) => ({ name, list })).sort((a, b) => at(a.name) - at(b.name)),
    ].filter((s) => s.list.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, deferred, first, had, r?.name, r?.type, home])

  const take = (x: Model) => {
    if (!m) return
    setColours(false)
    m.choose(x.id, worn.get(x.id))
  }
  const paint = (tints: string[] | undefined) => {
    if (!m || !t) return
    worn.set(t.id, tints)
    useStore.getState().setUi({ placeTints: tints })
    const a = m.lastPut()
    if (a) m.paint(a.id, tints)
  }
  const close = (
    <button className="icon-btn" onClick={closeThings} aria-label="Put the menu away" title="Done  ( Esc )">
      <X size={18} />
    </button>
  )

  return (
    <div ref={panel} className={`float things ${phone ? 'foot' : side ? 'side' : 'beside'} ${shut ? 'shut' : ''}`} role="region" aria-label="Furniture and appliances">
      {!small && (
        <div className="head things-head" {...f.head}>
          {f.grip}
          <h3 className="grow ellipsis">Furniture and appliances</h3>
          {f.tools}
          {close}
        </div>
      )}
      {m && t && (small || !f.shut) && <InHand key={t.id} m={m} t={t} small={small} colours={colours} onColours={() => setColours(!colours)} close={small ? close : undefined} />}
      {!shut && (
        <>
          {t && colours ? (
            <div className="things-tones">
              <Colours t={t} tints={ui.placeTints} onPick={paint} />
            </div>
          ) : (
            <Menu
              sections={sections}
              typed={typed}
              found={deferred}
              ready={!!m && shelf.size > 0}
              on={t?.id}
              tints={ui.placeTints}
              onTake={take}
              all={able && <Furnish at={at} label={its ? 'Furnish it' : 'Furnish it all'} hint={its ? 'Puts in what is usual in a room like this, where it would stand' : 'Puts what is usual into every room of this building'} />}
              close={small && !t ? close : undefined}
            />
          )}
        </>
      )}
      {f.corner}
    </div>
  )
}

/** Where a tap is to go for a thing. */
const WHERE: Record<Model['spec']['stands'], string> = { floor: 'Tap where it goes', top: 'Tap what it stands on', wall: 'Tap the wall it goes on', ceiling: 'Tap where it hangs' }

/** What is in hand: each tap on the drawing puts one in. */
function InHand({ m, t, small, colours, onColours, close }: { m: Putting; t: Model; small: boolean; colours: boolean; onColours: () => void; close?: React.ReactNode }) {
  const p = useProject()
  const tints = useStore((s) => s.ui.placeTints)
  const past = useStore((s) => s.past.length)
  const folded = useMenu((s) => s.folded)
  const a = m.lastPut(p, m.useJustPut())
  const line = (
    <>
      <ThingPicture t={t} tints={tints} size={small ? 40 : 60} />
      <span className="grow">
        <b className="two-lines">{t.name}</b>
        <span className={a ? 'thing-no' : 'tiny muted'} role="status">
          {a ? a.tag : WHERE[t.spec.stands]}
        </span>
      </span>
    </>
  )
  return (
    <div className="things-hand">
      {small ? (
        <button className="things-what" onClick={() => useMenu.setState({ folded: !folded })} aria-expanded={!folded} aria-label={`${t.name}${a ? `, ${a.tag}` : ''}. ${folded ? 'Show the menu' : 'Fold the menu away'}`}>
          {line}
        </button>
      ) : (
        <div className="things-what">{line}</div>
      )}
      <div className="things-do">
        {!!t.spec.tints?.length && (
          <button className={`icon-btn ${colours ? 'on' : ''}`} onClick={onColours} aria-pressed={colours} aria-label="Colours" title="Colours">
            <span className="tone-stack">
              {m.coloursOf(t, tints).map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </span>
          </button>
        )}
        {a && m.turns(p, a) && (
          <button className="icon-btn" onClick={() => m.turnThing(a.id)} aria-label="Turn it a quarter of the way round" title="Turn  ( R )">
            <RotateCw size={18} />
          </button>
        )}
        {a && (
          <button className="icon-btn" onClick={() => m.sameAgain(a.id)} aria-label="Same again beside it" title="Same again, beside it">
            <CopyPlus size={18} />
          </button>
        )}
        {small && (
          <button className="icon-btn" onClick={() => useStore.getState().undo()} disabled={!past} aria-label="Undo" title="Undo">
            <Undo2 size={18} />
          </button>
        )}
        {close}
      </div>
    </div>
  )
}

/** What there is to choose from. Only the lines that can be seen are there: there are well over a thousand things. `all`: the press that puts in everything that is usual at once. */
function Menu({ sections, typed, found, ready, on, tints, onTake, all, close }: { sections: Section[]; typed: string; found: string; ready: boolean; on?: ID; tints?: string[]; onTake: (t: Model) => void; all?: React.ReactNode; close?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const el = box.current!
    const tell = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    tell()
    const ro = new ResizeObserver(tell)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const across = Math.max(1, Math.floor((size.w + GAP) / (LEAST + GAP)))
  const pressed = !!all && !!sections[0]?.name
  const { lines, tall } = useMemo(() => {
    const lines: Line[] = []
    let y = 0
    for (const of of sections) {
      if (of.name) {
        const h = pressed && !y ? HEAD_PRESS : HEAD
        lines.push({ y, h, of })
        y += h
      }
      for (let i = 0; i < of.list.length; i += across) {
        lines.push({ y, h: TALL, of, row: of.list.slice(i, i + across) })
        y += TALL + GAP
      }
    }
    return { lines, tall: y }
  }, [sections, across, pressed])

  // where it had been pushed to when it was last put away, or folded
  const put = useRef(false)
  const last = useRef(found)
  useLayoutEffect(() => {
    if (put.current || !size.h || !lines.length) return
    put.current = true
    box.current!.scrollTop = useMenu.getState().top
  }, [size.h, lines.length])
  // before it is drawn: a shorter list has pushed itself up by then, and where it was is gone
  useLayoutEffect(() => {
    if (last.current === found) return
    last.current = found
    const to = placeFor(found)
    if (put.current) box.current!.scrollTop = to
  }, [found])
  const wired = useMemo(() => wiredCalled(found), [found])
  const seen = lines.filter((l) => l.y + l.h > top - TALL && l.y < top + size.h + TALL)
  const here = lines.findLast((l) => l.y <= top + HEAD)?.of.name
  const goTo = (name: string) => {
    const l = lines.find((x) => x.of.name === name)
    if (l) box.current!.scrollTop = l.y
  }
  return (
    <>
      <div className="things-find">
        <label className="search-box">
          <Search size={16} />
          <input className="input" type="search" value={typed} placeholder="Find" aria-label="Find furniture or appliances" enterKeyHint="search" onChange={(e) => useMenu.setState({ typed: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          {typed && (
            <button className="icon-btn sm" onClick={() => useMenu.setState({ typed: '' })} aria-label="Clear">
              <X size={15} />
            </button>
          )}
        </label>
        {!typed && sections.length > 0 && (
          <label className="things-groups" title="Go to a group">
            <List size={18} />
            <select className="input" value={here} onChange={(e) => goTo(e.target.value)} aria-label="Group">
              {sections.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="icon-btn" onClick={() => takeUp('point')} aria-label="Sockets, lights and whatever else is wired in" title="Sockets, lights and whatever else is wired in">
          <Plug size={18} />
        </button>
        {close}
      </div>
      <div
        className="things-list"
        ref={box}
        onScroll={(e) => {
          setTop(e.currentTarget.scrollTop)
          useMenu.setState({ top: e.currentTarget.scrollTop })
        }}
      >
        {wired.length > 0 && (
          <div className="things-wired">
            {wired.map((x) => (
              <button key={x.name} className="chip" onClick={x.take}>
                {x.icon} {x.name}
              </button>
            ))}
          </div>
        )}
        {!ready ? (
          <div className="muted small things-say">Fetching the furniture. It is only fetched once.</div>
        ) : !lines.length ? (
          <div className="muted small things-say">{wired.length ? 'Nothing else is called that.' : 'Nothing is called that. Try another word for it.'}</div>
        ) : (
          <div style={{ height: tall }}>
            {seen.map((l) =>
              l.row ? (
                <div key={`${l.of.name}:${l.y}`} className="things-row" style={{ top: l.y, height: l.h, gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
                  {l.row.map((t) => (
                    <button key={t.id} className={`thing-tile ${on === t.id ? 'on' : ''}`} aria-pressed={on === t.id} title={sizeOf(t)} onClick={() => onTake(t)}>
                      <ThingPicture t={t} tints={on === t.id ? tints : worn.get(t.id)} size={PIC} />
                      <span>{t.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div key={`${l.of.name}:`} className="things-group" style={{ top: l.y, height: l.h }}>
                  <span>{l.of.name}</span>
                  {pressed && !l.y && all}
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </>
  )
}

const mm = (n: number) => Math.round(n * 1000)
const sizeOf = ({ name, spec: { w, d, ht } }: Model) => `${name}: ${mm(w)} wide, ${mm(d)} deep, ${mm(ht)} high, mm`

/** What is wired in, or is listed on its own, that goes by what was typed: it is put in with a tool of its own. */
function wiredCalled(typed: string): { name: string; icon: React.ReactNode; take: () => void }[] {
  const q = typed.trim()
  if (q.length < 3) return []
  const said = q.toLowerCase()
  const kinds = findKinds(q).filter((k) => `${kindName(k.id)} ${k.label} ${k.also ?? ''}`.toLowerCase().includes(said))
  const kit = ASSET_TYPES.filter((x) => x.label.toLowerCase().includes(said))
  return [
    ...kinds.slice(0, 3).map((k) => ({ name: kindName(k.id), icon: <KindIcon kind={k.id} color="var(--text)" size={18} />, take: () => pickKind(k.id) })),
    ...kit.slice(0, 2).map((x) => ({
      name: x.label,
      icon: null,
      take: () => {
        takeUp('asset')
        useStore.getState().setUi({ placeAsset: x.id })
      },
    })),
  ]
}
