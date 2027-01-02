// Find: one place to look up anything on a build — or on every build — and go to it.
// Type a few words, or browse the building room by room; tap to see it on the
// plan, tap the footprints to be stood next to it in 3D.

import { Building2, Cable, ChevronDown, ChevronRight, ClipboardCheck, ClipboardList, CornerDownLeft, DoorOpen, Footprints, Grid2x2, Images, LandPlot, Layers, NotebookText, PoundSterling, Route, Search, StickyNote, TrendingUp, Trees, Workflow, X } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../account/state'
import { type Put, goingUp, roomForItem } from '../geom/geom'
import { ROOM_TYPE, pointKind } from '../model/catalog'
import { withJob } from '../model/job'
import { circuitRef } from '../model/ops'
import { count as counted } from '../model/included'
import { FIND_GROUPS, buildIndex, find, lineFound, papersFound, tally, terms, type FindGroup, type Found } from '../model/search'
import { ROAD_KIND, buildingCode, isLinked } from '../model/site'
import { migrate, readOnly, useStore, wayBack, type Target } from '../model/store'
import { kindOfForm } from '../certs/kinds'
import { JobMark, KindMark } from '../ui/Kind'
import { PHONE, useLayer } from '../ui/kit'
import type { Asset, Board, ID, Level, Observation, Point, Project, ProjectMeta, Road, Room } from '../model/types'
import { ItemIcon, KindIcon, OBS_COLOR } from '../plan/symbols'
import { AssetIcon } from './AssetIcon'
import { storage } from '../platform/storage'
import { useDocuments } from './docList'
import { docsFound } from './docsFound'
import { run, useSought } from './jobs'
import { pagesFound } from './pages'
import { ThingRows, type RowOf } from './ThingRows'

type Group = 'all' | FindGroup

/** More than a screenful of what was found. */
const FIRST = 30

/** What has been looked for lately, newest first. Kept while the app is open. */
const recent: string[] = []
const remember = (q: string) => {
  const s = q.trim()
  if (s.length < 2) return
  const i = recent.findIndex((x) => x.toLowerCase() === s.toLowerCase())
  if (i >= 0) recent.splice(i, 1)
  recent.unshift(s)
  recent.length = Math.min(recent.length, 6)
}

/** What is in the other jobs, read once for each state they were saved in. */
const others = new Map<ID, { updated: string; list: Found[] }>()
/** What there is to look through beyond the job that is open, and how much of it has been read so far. */
interface Beyond {
  list: Found[]
  read: number
  of: number
}
const NONE: Beyond = { list: [], read: 0, of: 0 }

/**
 * The other jobs. What the list knows of each without opening it is there at once, and what is inside them follows as they
 * are read, a few at a time. `tell` says whether anybody is still waiting for it.
 */
async function readOthers(jobs: readonly ProjectMeta[], tell: (b: Beyond) => boolean): Promise<void> {
  const inside = (m: ProjectMeta) => {
    const had = others.get(m.id)
    return had?.updated === m.updated ? had.list : undefined
  }
  const from = (m: ProjectMeta, list: Found[]) => list.map((f) => ({ ...f, key: `${m.id}/${f.key}`, projectId: m.id, projectName: m.name }))
  const parts = jobs.map((m) => inside(m) ?? from(m, lineFound(m)))
  let read = jobs.filter(inside).length
  const say = () => tell({ list: parts.flat(), read, of: jobs.length })
  if (!say() || read === jobs.length) return
  const [kv] = await Promise.all([storage(), withJob()])
  let at = performance.now()
  for (const [i, m] of jobs.entries()) {
    if (inside(m)) continue
    const raw = await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
    if (raw) {
      parts[i] = from(m, [...buildIndex(migrate(raw)), ...papersFound(m)])
      others.set(m.id, { updated: m.updated, list: parts[i] })
    }
    read++
    if (performance.now() - at < 300) continue
    if (!say()) return
    at = performance.now()
  }
  say()
}

/** Go to what was found: on the plan, or — walking — stood next to it. */
export async function goFound(f: Found, walk?: boolean) {
  let s = useStore.getState()
  if (f.run) {
    s.setUi({ explorer: false })
    return f.run()
  }
  const from = wayBack(s)
  const other = !!f.projectId && f.projectId !== s.project?.id
  if (other) {
    await s.openProject(f.projectId!)
    s = useStore.getState()
    if (s.project?.id !== f.projectId) return
  }
  // another job opens as it does from the list. The one that is open already has nothing to show but what it says about itself
  if (f.type === 'job') s.setUi({ screen: 'project', explorer: false, from, ...(other ? {} : { tab: 'more', moreView: 'project' }) })
  else if (f.type === 'cert' || f.cert) s.setUi({ screen: 'project', tab: 'certs', certId: f.cert?.id ?? f.id, certAt: f.cert && { at: f.cert.at }, explorer: false, from })
  else if (f.type === 'quote' || f.type === 'invoice') s.setUi({ screen: 'project', tab: 'more', moreView: 'prices', pricePage: f.type, paperId: f.id, explorer: false, from })
  else if (f.type === 'day' || (f.type === 'photo' && !walk)) {
    s.setUi({ screen: 'project', ...(f.type === 'day' ? { tab: 'progress' } : { tab: 'more', moreView: 'photos' }), explorer: false, from })
    useSought.setState({ id: f.id })
  }
  else if (f.type === 'diagram') s.setUi({ screen: 'project', tab: 'circuits', labId: f.id, explorer: false, from })
  else if (f.target) {
    s.goTo(f.target, walk)
    if (from.ui.tab !== 'model' || from.ui.screen !== 'project' || from.project !== (s.own ?? s.project)?.id) s.setUi({ from })
    // walking a circuit is done with its wiring diagram in hand
    if (f.type === 'circuit') useStore.getState().setUi({ diagram: true })
  } else if (f.type === 'work') s.setUi({ screen: 'project', tab: 'jobs', explainId: f.id, explainAt: undefined, explorer: false, from })
  else if (f.type === 'note' || f.type === 'issue') s.setUi({ screen: 'project', tab: 'notes', noteId: f.id, explorer: false, from })
  else if (f.type === 'building' || f.type === 'level') s.setUi({ screen: 'project', tab: 'model', explorer: false, from })
}

function FoundIcon({ f }: { f: Found }) {
  const col = f.color ?? 'var(--muted)'
  switch (f.type) {
    case 'room':
      return <span className="swatch" style={{ background: f.color ?? 'var(--line-2)' }} />
    case 'building':
      return f.group === 'outside' ? <LandPlot size={17} color="var(--accent)" /> : <Building2 size={17} color="var(--accent)" />
    case 'level':
      return <Layers size={16} color="var(--muted)" />
    case 'opening':
      return f.kind === 'window' ? <Grid2x2 size={16} color="var(--muted)" /> : <DoorOpen size={16} color="var(--muted)" />
    case 'stair':
      return <TrendingUp size={16} color="var(--muted)" />
    case 'board':
      return <span className="chip accent">DB</span>
    case 'circuit':
      return (
        <span className="find-cct" style={{ background: col }}>
          {f.code}
        </span>
      )
    case 'point':
      return <KindIcon kind={f.kind ?? ''} way={f.way} color={col} size={22} />
    case 'cable':
      return <Cable size={16} color={col} />
    case 'asset':
      return <AssetIcon kind={f.kind} size={17} color={col} />
    case 'ground':
      return <Trees size={16} color="var(--ok)" />
    case 'road':
      return <Route size={16} color="var(--muted)" />
    case 'note':
      return <StickyNote size={16} color={col} />
    case 'work':
      return <ClipboardCheck size={16} color="var(--accent)" />
    case 'issue':
      return (
        <span className="chip" style={{ background: OBS_COLOR[f.code ?? 'NOTE'], color: '#111' }}>
          {f.code ?? '?'}
        </span>
      )
    case 'cert':
      return <KindMark kind={kindOfForm(f.kind ?? '')} size={17} />
    case 'quote':
    case 'invoice':
      return <PoundSterling size={16} color="var(--ok)" />
    case 'day':
      return <ClipboardList size={16} color="var(--blue)" />
    case 'photo':
      return <Images size={16} color="#38bdf8" />
    case 'diagram':
      return <Workflow size={16} color={col} />
    case 'job':
      return <JobMark m={f.job ?? {}} size={17} />
    case 'page':
      return f.icon ? <f.icon size={17} color="var(--muted)" /> : null
  }
}

/** The words that were typed, picked out where they are found. */
function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length || !text) return <>{text}</>
  const esc = words
    .filter((w) => w.length > 1)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length)
  if (!esc.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${esc.join('|')})`, 'ig'))
  return (
    <>
      {parts.map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s))}
    </>
  )
}

function FoundRow({ f, words, on, onGo, showBuild }: { f: Found; words: string[]; on: boolean; onGo: (f: Found, walk?: boolean) => void; showBuild: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (on) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [on])
  const canWalk = !!f.target
  const line = [f.sub, f.where].filter(Boolean).join(' — ')
  return (
    <div ref={ref} className={`find-row ${on ? 'on' : ''}`} onClick={() => onGo(f)} role="option" aria-selected={on}>
      <span className="find-ico">
        <FoundIcon f={f} />
      </span>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="find-title">
          {f.code && f.type !== 'circuit' && f.type !== 'issue' && f.type !== 'cert' && <span className="code-chip">{f.code}</span>}
          <span className="ellipsis">
            <Marked text={f.title} words={words} />
          </span>
        </div>
        {line && (
          <div className="find-sub">
            <Marked text={line} words={words} />
          </div>
        )}
        {showBuild && f.projectName && f.type !== 'job' && f.projectName !== f.title && <div className="find-build">{f.projectName}</div>}
      </div>
      {f.type === 'note' && f.target && (
        <button
          className="icon-btn sm"
          title="Open the note"
          aria-label="Open the note"
          onClick={(e) => {
            e.stopPropagation()
            onGo({ ...f, target: undefined }, false)
          }}
        >
          <NotebookText size={15} />
        </button>
      )}
      {canWalk && (
        <button
          className="icon-btn sm go"
          title={f.type === 'circuit' ? 'Walk it with its wiring diagram' : 'Walk to it in 3D'}
          aria-label={f.type === 'circuit' ? 'Walk it with its wiring diagram' : 'Walk to it in 3D'}
          onClick={(e) => {
            e.stopPropagation()
            onGo(f, true)
          }}
        >
          <Footprints size={16} />
        </button>
      )}
    </div>
  )
}

export function Find() {
  const open = useStore((s) => s.ui.explorer)
  if (!open) return null
  return <FindPanel />
}

function FindPanel() {
  const p = useStore((s) => s.project)
  const metas = useStore((s) => s.index)
  const screen = useStore((s) => s.ui.screen)
  const first = useStore.getState().ui
  const { setUi } = useStore.getState()
  const role = useAccount((s) => s.me?.role)
  const ro = useStore(readOnly)
  /** Quotes, prices and the trade's calculators are for those who do the work. */
  const trade = role !== 'customer'
  const inProject = !!p && screen === 'project'
  const [q, setQ] = useState(first.findQuery ?? '')
  const [group, setGroup] = useState<Group>('all')
  const [everywhere, setEverywhere] = useState(!inProject)
  const [active, setActive] = useState(0)
  const [rest, setRest] = useState<Beyond>(NONE)
  const input = useRef<HTMLInputElement>(null)
  const close = () => setUi({ explorer: false, findQuery: undefined, findFocus: undefined })
  // the key takes the words out first, wherever the typing is by then. The Back of a phone puts it away at once
  useLayer((e) => (q && e.isTrusted ? setQ('') : close()))
  const several = metas.length > (p ? 1 : 0)

  useEffect(() => {
    // on a phone the keyboard hides half the list, so it only comes up when searching was asked for
    if (first.findFocus || !window.matchMedia(PHONE).matches) input.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!everywhere) return
    let live = true
    run(
      readOthers(
        metas.filter((m) => m.id !== p?.id),
        (b) => {
          if (live) setRest(b)
          return live
        },
      ),
    )
    return () => {
      live = false
    }
  }, [everywhere, metas, p?.id])

  const mine = useMemo(() => {
    const line = p && metas.find((m) => m.id === p.id)
    return p ? [...buildIndex(p), ...(line ? papersFound(line) : [])] : []
  }, [p, metas])
  // the app's own pages and calculators come up when they are asked for, and are not in the way of browsing the job
  const pages = useMemo(() => (role === 'customer' || (inProject && ro) ? [] : pagesFound(role, inProject ? p : undefined)), [role, ro, inProject, p])
  const asked = !!q.trim()
  // and what was made in Certiphase, for whoever has both
  const docs = useDocuments()
  const there = useMemo(() => (trade && everywhere ? docsFound(docs) : []), [trade, everywhere, docs])
  const pool = useMemo(() => [...mine, ...(everywhere ? rest.list : []), ...there, ...(asked ? pages : [])], [everywhere, mine, rest, there, asked, pages])
  /** Not everything has been looked at yet: what is not found may be about to be. */
  const reading = everywhere && rest.read < rest.of ? `Looking through ${rest.read} of ${rest.of} builds…` : ''
  const words = useMemo(() => terms(q), [q])
  const counts = useMemo(() => tally(pool, q), [pool, q])
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const results = useMemo(() => find(pool, q, { group: group === 'all' ? undefined : group, limit: 250 }), [pool, q, group])
  // the first of them are there with each letter that is typed, and the rest as soon as there is a moment: hundreds drawn at every letter made typing stick
  // on a phone. It goes by the words alone, as more being found while the other jobs are read must not take somebody back up the list
  const rows = useDeferredValue(q) === q ? results : results.slice(0, FIRST)
  const searching = words.length > 0 || group !== 'all'

  useEffect(() => setActive(0), [q, group, everywhere])

  const go = (f: Found, walk?: boolean) => {
    remember(q)
    void goFound(f, walk)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(results.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault()
      go(results[active], e.shiftKey)
    }
  }

  return (
    <>
      <div className="find-scrim" onPointerDown={close} />
      <div className="find" role="dialog" aria-label="Find anything" onKeyDown={onKey}>
        <div className="find-head">
          <div className="find-box">
            <Search size={17} className="find-glass" />
            <input
              ref={input}
              className="input"
              placeholder={everywhere && !inProject ? 'Search every build…' : 'Find a room, a circuit, a socket, a note…'}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Find anything"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              data-tour="find-input"
            />
            {q && (
              <button className="icon-btn sm find-clear" onClick={() => (setQ(''), input.current?.focus())} aria-label="Clear">
                <X size={15} />
              </button>
            )}
          </div>
          <button className="icon-btn" onClick={close} aria-label="Close" title="Close (Esc)">
            <X size={19} />
          </button>
        </div>
        <div className="find-chips" role="tablist" aria-label="What to look for">
          <button className={`find-chip ${group === 'all' ? 'on' : ''}`} onClick={() => setGroup('all')}>
            All{words.length ? <b>{total}</b> : null}
          </button>
          {FIND_GROUPS.map((g) =>
            counts[g.id] || group === g.id ? (
              <button key={g.id} className={`find-chip ${group === g.id ? 'on' : ''}`} onClick={() => setGroup(group === g.id ? 'all' : g.id)}>
                {g.label}
                <b>{counts[g.id]}</b>
              </button>
            ) : null,
          )}
        </div>
        {several && inProject && (
          <div className="find-scope">
            <button className={everywhere ? '' : 'on'} onClick={() => setEverywhere(false)}>
              This build
            </button>
            <button className={everywhere ? 'on' : ''} onClick={() => setEverywhere(true)}>
              Every build
            </button>
          </div>
        )}
        <div className="find-body" role="listbox">
          {searching ? (
            results.length ? (
              <>
                <div className="find-note" aria-live="polite">
                  {[reading, words.length > 0 && !reading && `${results.length}${results.length === 250 ? '+' : ''} found.`, results.some((f) => f.target) && 'Tap to see it on the plan. The footprints put you next to it in 3D.'].filter(Boolean).join(' ')}
                </div>
                {rows.map((f, i) => (
                  <FoundRow key={f.key} f={f} words={words} on={i === active} onGo={go} showBuild={everywhere} />
                ))}
                {results.length > 3 && (
                  <div className="find-keys desk-only">
                    <kbd>↑</kbd>
                    <kbd>↓</kbd> to move · <CornerDownLeft size={12} /> to show it · <kbd>Shift</kbd>+<CornerDownLeft size={12} /> to walk to it
                  </div>
                )}
              </>
            ) : reading ? (
              <div className="find-empty" aria-live="polite">
                <Search size={22} />
                <div className="bold">{reading}</div>
                <div className="small muted">Nothing for {q ? `“${q}”` : 'this'} so far.</div>
              </div>
            ) : (
              <div className="find-empty">
                <Search size={22} />
                <div className="bold">Nothing matches{q ? ` “${q}”` : ''}</div>
                <div className="small muted">
                  Try fewer words, the number of an asset or a circuit, or a different heading above.
                  {several && inProject && !everywhere && (
                    <>
                      {' '}
                      <button className="link" onClick={() => setEverywhere(true)}>
                        Look in every build
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          ) : (
            <>
              {recent.length > 0 && (
                <div className="find-recent">
                  {recent.map((r) => (
                    <button key={r} className="find-chip" onClick={() => setQ(r)}>
                      {r}
                    </button>
                  ))}
                </div>
              )}
              {inProject ? (
                <Tree p={p} />
              ) : (
                <div className="find-empty">
                  <Search size={22} />
                  <div className="bold">Search every build on this device</div>
                  <div className="small muted">
                    Type any part of a client, an address, a certificate{trade ? ', a quote or an invoice number' : ' number'}, a room, a circuit, an asset number, a serial number or a note{trade ? ' — or what you want to do, such as “volt drop” or “price list”' : ''}.
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}

// ───────────────────────── Browsing: the building, room by room ─────────────────────────

interface RoomNode {
  room?: Room
  boards: Board[]
  points: Point[]
  assets: Asset[]
  obs: Observation[]
}

function indexLevel(p: Project, l: Level): RoomNode[] {
  const by = new Map<string, RoomNode>()
  const nodes: RoomNode[] = l.rooms.map((room) => {
    const n: RoomNode = { room, boards: [], points: [], assets: [], obs: [] }
    by.set(room.id, n)
    return n
  })
  const loose: RoomNode = { boards: [], points: [], assets: [], obs: [] }
  const slot = (it: Put) => by.get(roomForItem(l, it)?.id ?? '') ?? loose
  for (const b of p.boards) if (b.levelId === l.id) slot(b).boards.push(b)
  for (const pt of p.points) if (pt.levelId === l.id) slot(pt).points.push(pt)
  for (const a of p.assets) if (a.levelId === l.id) slot(a).assets.push(a)
  for (const o of p.observations) if (o.levelId === l.id && o.x !== undefined && o.y !== undefined) slot({ x: o.x, y: o.y }).obs.push(o)
  if (loose.boards.length + loose.points.length + loose.assets.length + loose.obs.length) nodes.push(loose)
  return nodes
}

const count = (n: RoomNode) => n.boards.length + n.points.length + n.assets.filter((a) => !isLinked(a)).length + n.obs.length

function Tree({ p }: { p: Project }) {
  const ui = useStore((s) => s.ui)
  const { setUi, goTo } = useStore.getState()
  const [open, setOpen] = useState<Record<string, boolean>>(() => ({ [ui.buildingId]: true, [ui.levelId]: true }))
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }))
  const tree = useMemo(() => p.buildings.map((b) => ({ b, levels: [...b.levels].sort(goingUp).map((l) => ({ l, rooms: indexLevel(p, l) })) })), [p])
  const selId = ui.selection && 'id' in ui.selection ? ui.selection.id : ui.target?.id

  const itemRows = (n: RoomNode, pad: number) => (
    <>
      {n.boards.map((b) => (
        <Row key={b.id} pad={pad} on={selId === b.id} icon={<span className="chip accent">DB</span>} name={b.name} sub={counted(p.circuits.filter((c) => c.boardId === b.id).length, 'circuit')} target={{ t: 'board', id: b.id }} />
      ))}
      {/* the record kept for a board or a lamp post is that item: it is listed once, as the item */}
      <ThingRows list={n.assets.filter((a) => !isLinked(a) && !a.plain)} pad={pad + 6} on={selId} Row={ThingRow} />
      {n.points.map((pt) => {
        const c = p.circuits.find((x) => x.id === pt.circuitId)
        return (
          <Row
            key={pt.id}
            pad={pad}
            on={selId === pt.id}
            icon={<ItemIcon p={p} pt={pt} color={c?.color ?? 'var(--muted)'} size={20} />}
            name={pt.label || pointKind(pt.kind).label}
            sub={c ? `${circuitRef(p, c)}. ${c.name}` : p.shared ? undefined : 'not wired'}
            target={{ t: 'point', id: pt.id }}
          />
        )
      })}
      {n.obs.map((o) => (
        <Row
          key={o.id}
          pad={pad}
          on={selId === o.id}
          icon={
            <span className="chip" style={{ background: OBS_COLOR[o.code || 'NOTE'], color: '#111' }}>
              {o.code === 'NOTE' ? 'i' : o.code || '?'}
            </span>
          }
          name={o.text || 'Observation'}
          sub={o.where}
          target={{ t: 'obs', id: o.id }}
        />
      ))}
      <ThingRows list={n.assets.filter((a) => a.plain)} pad={pad + 6} on={selId} Row={ThingRow} />
    </>
  )

  return (
    <>
      <div className="find-note">Type above to search, or open the building below. Tap anything to see it on the plan; the footprints put you next to it in 3D.</div>
      {tree.map(({ b, levels }) => (
        <div key={b.id}>
          <div className="tree-row" onClick={() => toggle(b.id)}>
            <button className="tw" aria-label={open[b.id] ? 'Close' : 'Open'}>
              {open[b.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>
            {b.grounds ? <LandPlot size={16} color="var(--accent)" /> : <Building2 size={16} color="var(--accent)" />}
            {p.kind === 'site' && <span className="code-chip">{buildingCode(p, b)}</span>}
            <div className="grow ellipsis bold">{b.name}</div>
            <Go target={{ t: 'building', id: b.id }} />
          </div>
          {/* out of doors there are no storeys or rooms: the roads and garden, then everything standing on the site */}
          {open[b.id] && b.grounds && (
            <>
              {(p.roads ?? []).map((r) => (
                <RoadRow key={r.id} r={r} pad={22} on={selId === r.id} />
              ))}
              {(p.ground ?? []).map((g) => (
                <Row key={g.id} pad={22} on={selId === g.id} icon={<Trees size={16} color="var(--ok)" />} name={g.name} sub="Garden" target={{ t: 'ground', id: g.id }} />
              ))}
              {levels
                .flatMap(({ rooms }) => rooms)
                .map((n, i) => (
                  <div key={i}>{itemRows(n, 22)}</div>
                ))}
              {!(p.roads ?? []).length && !(p.ground ?? []).length && levels.every(({ rooms }) => rooms.every((n) => count(n) === 0)) && <div className="find-hint" style={{ paddingLeft: 28 }}>Nothing out of doors yet.</div>}
            </>
          )}
          {open[b.id] &&
            !b.grounds &&
            levels.map(({ l, rooms }) => (
              <div key={l.id}>
                <div
                  className={`tree-row ${ui.levelId === l.id ? 'on' : ''}`}
                  style={{ paddingLeft: 14 }}
                  onClick={() => {
                    setOpen((o) => ({ ...o, [l.id]: ui.levelId === l.id ? !o[l.id] : true }))
                    setUi({ buildingId: b.id, levelId: l.id })
                  }}
                >
                  <button className="tw" aria-label={open[l.id] ? 'Close' : 'Open'}>
                    {open[l.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  <Layers size={15} />
                  <div className="grow ellipsis">{l.name}</div>
                  <span className="tiny faint">{counted(rooms.filter((r) => r.room).length, 'space')}</span>
                  <Go target={{ t: 'level', id: l.id }} />
                </div>
                {open[l.id] &&
                  (l.stairs ?? []).map((st) => (
                    <div key={st.id} className={`tree-row ${selId === st.id ? 'on' : ''}`} style={{ paddingLeft: 28 }} onClick={() => goTo({ t: 'stair', id: st.id })}>
                      <span className="tw" />
                      <TrendingUp size={15} color="var(--muted)" />
                      <div className="grow ellipsis">{st.name}</div>
                      <Go target={{ t: 'stair', id: st.id }} />
                    </div>
                  ))}
                {open[l.id] &&
                  rooms.map((n) => {
                    const id = n.room?.id ?? `loose:${l.id}`
                    const c = count(n)
                    if (!n.room && c === 0) return null
                    return (
                      <div key={id}>
                        <div className={`tree-row ${selId === id ? 'on' : ''}`} style={{ paddingLeft: 28 }} onClick={() => (c ? toggle(id) : n.room && goTo({ t: 'room', id: n.room.id }))}>
                          <button className="tw" aria-label={open[id] ? 'Close' : 'Open'} style={{ visibility: c ? 'visible' : 'hidden' }}>
                            {open[id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </button>
                          <span className="swatch" style={{ background: n.room ? ROOM_TYPE[n.room.type]?.color : 'var(--line-2)' }} />
                          <div className="grow ellipsis">{n.room?.name ?? 'Not in a room'}</div>
                          {c > 0 && <span className="chip">{c}</span>}
                          {n.room && <Go target={{ t: 'room', id: n.room.id }} />}
                        </div>
                        {open[id] && itemRows(n, 50)}
                      </div>
                    )
                  })}
                {open[l.id] && rooms.length === 0 && (l.stairs ?? []).length === 0 && <div className="find-hint" style={{ paddingLeft: 52 }}>Nothing drawn on this storey yet.</div>}
              </div>
            ))}
        </div>
      ))}
      {p.circuits.length > 0 && (
        <>
          <div className="section-title" style={{ margin: '14px 4px 4px' }}>
            Circuits
          </div>
          {p.boards.map((bd) => {
            const mine = p.circuits.filter((c) => c.boardId === bd.id)
            if (!mine.length) return null
            return (
              <div key={bd.id}>
                {p.boards.length > 1 && <div className="find-hint">{bd.name}</div>}
                {mine.map((c) => (
                  <Row
                    key={c.id}
                    pad={0}
                    on={ui.solo === c.id}
                    icon={
                      <span className="find-cct" style={{ background: c.color }}>
                        {circuitRef(p, c)}
                      </span>
                    }
                    name={c.name}
                    sub={`${c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO' ? c.ocpd.curve : ''}${c.ocpd.rating} A · ${counted(p.points.filter((x) => x.circuitId === c.id).length, 'point')}`}
                    target={{ t: 'circuit', id: c.id }}
                    walkTitle="Walk it with its wiring diagram"
                    diagram
                  />
                ))}
              </div>
            )
          })}
        </>
      )}
    </>
  )
}

function Go({ target, title, diagram }: { target: Target; title?: string; diagram?: boolean }) {
  return (
    <button
      className="icon-btn sm go"
      title={title ?? 'Walk to it in 3D'}
      aria-label={title ?? 'Walk to it in 3D'}
      onClick={(e) => {
        e.stopPropagation()
        useStore.getState().goTo(target, true)
        if (diagram) useStore.getState().setUi({ diagram: true })
      }}
    >
      <Footprints size={15} />
    </button>
  )
}

/** A road, path or yard: tapping it shows it on the plan of the grounds. */
function RoadRow({ r, pad, on }: { r: Road; pad: number; on?: boolean }) {
  return (
    <Row pad={pad} on={on} icon={<Route size={16} color="var(--muted)" />} name={r.name} sub={[r.code, ROAD_KIND[r.kind].label].filter(Boolean).join(' · ')} target={{ t: 'road', id: r.id }} />
  )
}

/** The same line for what `ThingRows` lists, which goes by where its picture is. */
const ThingRow = ({ pad, ...x }: RowOf) => <Row pad={pad - 6} {...x} />

function Row(props: { pad: number; icon: ReactNode; name: string; sub?: string; target: Target; on?: boolean; walkTitle?: string; diagram?: boolean }) {
  return (
    <div
      className={`tree-row ${props.on ? 'on' : ''}`}
      style={{ paddingLeft: props.pad + 6 }}
      onClick={() => {
        useStore.getState().goTo(props.target)
        if (props.diagram) useStore.getState().setUi({ diagram: true })
      }}
    >
      {props.icon}
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="two-lines small">{props.name}</div>
        {props.sub && <div className="two-lines tiny muted">{props.sub}</div>}
      </div>
      <Go target={props.target} title={props.walkTitle} diagram={props.diagram} />
    </div>
  )
}
