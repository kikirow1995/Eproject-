// The menu of finishes: what the walls, a floor, a ceiling, a roof or the ground can be done in, as pictures. One press puts one on, and
// it can be seen there while the menu is still open.

import { History, RotateCcw, Search, X } from 'lucide-react'
import { useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { WALL_FINISHES } from '../model/catalog'
import { byItself, finishAt, finishesFor, isFor, isThere, keyOf, partsOf, placesOf, putBack, putFinish, reachesOf, usedFor, type Finish, type FinishOn, type Reach, type RoomPart } from '../model/finishing'
import { thingsIn } from '../model/library'
import { useMine } from '../model/made'
import { alongWith } from '../model/newer'
import { useProject, useStore, useUi } from '../model/store'
import { surfaceFrom, type Surface } from '../model/surfaces'
import { findThings } from '../model/thingsearch'
import type { ID, Project, WallFinish } from '../model/types'
import { Seg } from '../ui/kit'
import { dressed, goesTo, seeDressed } from './dress'
import { Swatch } from './FinishRow'
import { suits } from './suits'
import { PLAIN } from './swatch'
import { useShelf } from './useShelf'
import { faceByItself, faceNow } from './worn'

const PARTS: Record<RoomPart, string> = { floor: 'Floor', walls: 'Walls', ceiling: 'Ceiling' }

/** The size of a tile and what is between two of them, in dots, as finishes.css has them; and of a heading. */
const LEAST = 78
const TALL = 92
const GAP = 6
const HEAD = 30
/** How many of those used lately are shown: more, and what is under them is out of sight on a phone. */
const LATELY = 8
/** How many are remembered, furniture and all. */
const MOST = 24

interface Tile {
  key: string
  label: string
  s?: Surface
  mark?: ReactNode
  on: boolean
  go: () => void
}
interface Section {
  name?: string
  tiles: Tile[]
}

/** Those of one sort together, what the place is usually done in first. */
function grouped(list: Finish[], first: string[]): [string, Finish[]][] {
  const by = new Map<string, Finish[]>()
  for (const t of list) by.set(t.group, [...(by.get(t.group) ?? []), t])
  const rank = (g: string) => (first.includes(g) ? first.indexOf(g) : g === 'Glass' || g === 'Fabrics and worktops' ? 99 : 50)
  return [...by].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
}

export function FinishPicker({ on }: { on: FinishOn }) {
  const p = useProject()
  const ui = useUi()
  const shelf = useShelf()
  const mine = useMine()
  const lately = useStore((s) => s.settings.recentThings)
  const { mutate, setUi } = useStore.getState()
  /** Going from the floor of a room to its walls is still the same room: what it was like before is from when that was come to. */
  const place = on.t === 'room' ? on.id : keyOf(on)
  const [from, setFrom] = useState({ place, p, had: lately })
  const [reach, setReach] = useState<Reach>('one')
  const [typed, setTyped] = useState('')
  const asked = useDeferredValue(typed)
  const [every, setEvery] = useState(false)
  if (from.place !== place) {
    setFrom({ place, p, had: lately })
    setReach('one')
  }

  // what was put on last is remembered once it has been left on: whatever was only tried is not
  const put = useRef<ID>(undefined)
  const here = keyOf(on)
  useEffect(
    () => () => {
      const id = put.current
      put.current = undefined
      if (id) useStore.getState().setSettings((s) => void (s.recentThings = [id, ...(s.recentThings ?? []).filter((x) => x !== id)].slice(0, MOST)))
    },
    [here],
  )
  // something else of the same sort is selected: it is that which is being done now. With anything else there is nothing here to choose
  const sel = ui.selection
  const had = useRef(sel)
  const there = isThere(p, on)
  useEffect(() => {
    if (had.current === sel) return
    had.current = sel
    if (!sel) return
    const next = goesTo(on, sel)
    if (next) setUi({ finishing: next })
    else dressed()
  }, [sel, on, setUi])
  useEffect(() => {
    if (!there) dressed()
  }, [there])

  const use = usedFor(p, on)
  const reaches = useMemo(() => reachesOf(p, on), [p, on])
  const now = reaches.some((x) => x.id === reach) ? reach : 'one'
  const places = useMemo(() => placesOf(p, on, now), [p, on, now])
  const worn = new Set(places.map((x) => finishAt(p, x)))
  const wears = (id: ID | WallFinish | undefined) => worn.size === 1 && worn.has(id)
  // `shelf` is there for when what is on it has come
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => finishesFor({ lib: p.lib }, mine, shelf), [shelf, mine, p.lib])

  const change = (fn: (d: Project, at: FinishOn) => void) =>
    mutate((d) => {
      for (const at of placesOf(d, on, now)) fn(d, at)
    })
  const wear = (x: Finish | WallFinish | undefined) => {
    put.current = typeof x === 'object' ? x.id : undefined
    const along = typeof x === 'object' ? alongWith(p, x) : undefined
    change((d, at) => putFinish(d, at, x, thingsIn(mine)))
    if (along) useStore.getState().toastUndo(along)
  }
  const tile = (t: Finish, where = ''): Tile => ({ key: `${where}${t.id}`, label: t.name, s: surfaceFrom(t), on: wears(t.id), go: () => wear(t) })

  const sections = useMemo((): Section[] => {
    const list = [...all.own, ...all.app]
    const q = asked.trim()
    if (q) {
      const found = findThings(list, q)
      const [best, rest] = [found.filter((t) => isFor(t, use)), found.filter((t) => !isFor(t, use))]
      return [{ tiles: best.map((t) => tile(t)) }, ...(rest.length ? [{ name: 'Meant for other things', tiles: rest.map((t) => tile(t)) }] : [])]
    }
    const whole = places[0]?.t === 'building'
    const start: Tile[] = [
      {
        key: 'was',
        label: 'As it was',
        s: isThere(from.p, on) ? faceNow(from.p, on) : undefined,
        mark: <History size={17} />,
        on: false,
        go: () => {
          put.current = undefined
          change((d, at) => putBack(d, at, from.p))
        },
      },
      ...(whole
        ? WALL_FINISHES.map((x): Tile => ({ key: x.id, label: x.label, s: PLAIN[x.id], on: wears(x.id), go: () => wear(x.id) }))
        : [{ key: 'none', label: byItself(p, on), s: faceByItself(p, on), mark: <RotateCcw size={17} />, on: wears(undefined), go: () => wear(undefined) }]),
    ]
    const known = new Map(list.map((t) => [t.id, t]))
    const used = (from.had ?? []).flatMap((id) => known.get(id) ?? []).filter((t) => isFor(t, use)).slice(0, LATELY)
    const own = all.own.filter((t) => every || isFor(t, use))
    const { first, best } = suits(p, on)
    const suited = best ? all.app.filter((t) => isFor(t, use) && best.is(t)) : []
    return [
      { tiles: start },
      ...(used.length ? [{ name: 'Used lately', tiles: used.map((t) => tile(t, 'lately:')) }] : []),
      ...(own.length ? [{ name: 'Your own', tiles: own.map((t) => tile(t, 'own:')) }] : []),
      ...(suited.length ? [{ name: best!.name, tiles: suited.map((t) => tile(t, 'best:')) }] : []),
      ...grouped(all.app.filter((t) => isFor(t, use)), first).map(([name, list]) => ({ name, tiles: list.map((t) => tile(t)) })),
      ...(every ? grouped(all.app.filter((t) => !isFor(t, use)), first).map(([name, list]) => ({ name: `${name}, for other things`, tiles: list.map((t) => tile(t)) })) : []),
    ]
    // what is put on by a tile goes by all of these
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, asked, use, p, from, on, now, every])

  const list = useRef<{ to: (n: number) => void }>(null)
  const [at, setAt] = useState(0)
  if (!there) return null
  const parts = on.t === 'room' ? partsOf(p, on.id) : []
  const headings = sections.flatMap((s, i) => (s.name ? [{ i, name: s.name }] : []))
  return (
    <>
      {on.t === 'room' && parts.length > 1 && (
        <div className="fin-seg">
          <Seg value={on.part} onChange={(part) => setUi({ finishing: { ...on, part } })} options={parts.map((x) => ({ value: x, label: PARTS[x] }))} />
        </div>
      )}
      {reaches.length > 1 && (
        <div className="fin-seg">
          <Seg value={now} onChange={setReach} options={reaches.map((x) => ({ value: x.id, label: x.label }))} />
        </div>
      )}
      <div className="fin-find">
        <label className="search-box">
          <Search size={16} />
          <input className="input" type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find" aria-label="Find a finish" enterKeyHint="search" autoComplete="off" />
          {typed && (
            <button className="icon-btn" onClick={() => setTyped('')} aria-label="Clear">
              <X size={16} />
            </button>
          )}
        </label>
        {!asked.trim() && headings.length > 0 && (
          <select className="input" value={headings.findLast((x) => x.i <= at)?.i ?? ''} onChange={(e) => list.current?.to(Number(e.target.value))} aria-label="Go to">
            {!headings.some((x) => x.i <= at) && <option value="">Go to…</option>}
            {headings.map((x) => (
              <option key={x.i} value={x.i}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        {ui.mode === '2d' && (
          <button className="btn" onClick={() => seeDressed(on)} title="See it in 3D, with these still here to choose from">
            3D
          </button>
        )}
      </div>
      <Tiles sections={sections} hold={list} onAt={setAt} of={here} asked={asked} />
      {sections.every((s) => !s.tiles.length) && <p className="tiny muted">Nothing is called that.</p>}
      {!asked.trim() && !every && shelf.size > 0 && (
        <button className="btn" onClick={() => setEvery(true)}>
          Show those for other things too
        </button>
      )}
      {!shelf.size && <p className="tiny muted">The rest are on their way…</p>}
    </>
  )
}

/** How far down a panel has to be for the start of a list in it to be right under what stays at the top. */
const startOf = (list: Element, body: Element) => body.scrollTop + list.getBoundingClientRect().top - body.getBoundingClientRect().top - (body.querySelector('.fin-find')?.clientHeight ?? 0)

interface Line {
  top: number
  high: number
  section: number
  name?: string
  tiles?: Tile[]
}

/** All of them in one list, one group under another. There are hundreds: only the lines that are in sight, and a few either side, are there at all. */
function Tiles({ sections, hold, onAt, of, asked }: { sections: Section[]; hold: Ref<{ to: (n: number) => void }>; onAt: (section: number) => void; of: string; asked: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(0)
  const [seen, setSeen] = useState<[number, number]>([0, 700])
  const across = Math.max(2, Math.floor((wide + GAP) / (LEAST + GAP)))
  const { lines, high } = useMemo(() => {
    const lines: Line[] = []
    let top = 0
    const put = (x: Omit<Line, 'top'>) => {
      lines.push({ ...x, top })
      top += x.high
    }
    sections.forEach((s, section) => {
      if (!s.tiles.length) return
      if (s.name) put({ high: HEAD, section, name: s.name })
      for (let i = 0; i < s.tiles.length; i += across) put({ high: TALL + GAP, section, tiles: s.tiles.slice(i, i + across) })
    })
    return { lines, high: Math.max(0, top - GAP) }
  }, [sections, across])
  const now = useRef({ lines, onAt })
  now.current = { lines, onAt }

  useLayoutEffect(() => {
    const el = box.current!
    const body = el.closest('.body') ?? el.parentElement!
    const look = () => {
      setWide(el.clientWidth)
      const [a, b] = [el.getBoundingClientRect(), body.getBoundingClientRect()]
      const find = body.querySelector('.fin-find')?.clientHeight ?? 0
      const from = b.top - a.top
      // in steps, so that it is not all gone through for every dot that it moves by
      const [lo, hi] = [Math.floor((from - 300) / 200) * 200, Math.ceil((from + b.height + 300) / 200) * 200]
      setSeen((was) => (was[0] === lo && was[1] === hi ? was : [lo, hi]))
      const top = now.current.lines.findLast((x) => x.top <= from + find + HEAD)
      now.current.onAt(top?.section ?? 0)
    }
    look()
    const size = new ResizeObserver(look)
    size.observe(el)
    size.observe(body)
    body.addEventListener('scroll', look, { passive: true })
    return () => {
      size.disconnect()
      body.removeEventListener('scroll', look)
    }
  }, [])
  // what is found starts from the first of it, and for another place it is what that is that has to be seen first
  const listed = useRef({ of, asked })
  useLayoutEffect(() => {
    const was = listed.current
    listed.current = { of, asked }
    const body = box.current!.closest('.body')
    if (!body) return
    if (was.of !== of) body.scrollTop = 0
    else if (was.asked !== asked) body.scrollTop = Math.min(body.scrollTop, startOf(box.current!, body))
  }, [of, asked])
  useImperativeHandle(
    hold,
    () => ({
      to: (n) => {
        const el = box.current
        const body = el?.closest('.body')
        const line = now.current.lines.find((x) => x.section === n)
        if (!el || !body || !line) return
        body.scrollTop = startOf(el, body) + line.top
      },
    }),
    [],
  )

  return (
    <div className="fin-list" ref={box} style={{ height: high }}>
      {wide > 0 &&
        lines
          .filter((x) => x.top + x.high > seen[0] && x.top < seen[1])
          .map((x) =>
            x.name ? (
              <h4 key={`h${x.section}`} style={{ top: x.top }}>
                {x.name}
              </h4>
            ) : (
              <div key={x.tiles![0].key} className="fin-line" style={{ top: x.top, gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
                {x.tiles!.map((t) => (
                  <button key={t.key} type="button" className={`fin-tile ${t.on ? 'on' : ''}`} onClick={t.go} title={t.label} aria-pressed={t.on}>
                    <span className="fin-face">
                      <Swatch s={t.s} />
                      {t.mark && <i>{t.mark}</i>}
                    </span>
                    <span className="fin-name">{t.label}</span>
                  </button>
                ))}
              </div>
            ),
          )}
    </div>
  )
}
