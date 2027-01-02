// Every job, kept in order: folders, what is pinned, the archive, and a list that can be searched, sorted
// and put under headings.

import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Ellipsis, FileStack, Folder, FolderInput, FolderOpen, FolderPlus, House, LayoutGrid, List, ListChecks, Pin, Plus, ReceiptText, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { SIDE, sideOf, type Side } from '../certs/kinds'
import { bySide, findJobs, inOrder, isListed, isShown, jobHeading, onlyPaper, underHeadings, type JobsBy, type JobsOrder, type JobsShow } from '../model/arrange'
import { folderOf, foldersIn, isAway, isPinned, isWithin, pathOf } from '../model/filing'
import { today } from '../model/ops'
import { JOB_STATUSES } from '../model/progress'
import { useStore } from '../model/store'
import type { ID, ProjectMeta } from '../model/types'
import { keep, kept, useKept } from '../platform/kept'
import { Chips, FindBox, Heads, Pick, Some, Under } from '../ui/Arrange'
import { Empty, Seg, useIsPhone } from '../ui/kit'
import { Deleted } from './Deleted'
import { JobCard, JobLine } from './JobLine'
import { FolderMenu, NewFolder } from './JobMenu'
import { archive, deleteJobs, jobMenu, moveJobs, run, showJobs, useFiling, useJobMenu } from './jobs'
import { NewJob } from './NewJob'
import { useImport } from './useImport'
import { AllForThem } from './Who'
import './work.css'

const BY: { value: JobsBy; label: string }[] = [
  { value: 'folders', label: 'Folders' },
  { value: 'client', label: 'Client' },
  { value: 'status', label: 'Stage' },
  { value: 'when', label: 'Date' },
  { value: 'kind', label: 'Type' },
  { value: 'none', label: 'One long list' },
]
const ORDER: { value: JobsOrder; label: string }[] = [
  { value: 'worked', label: 'Last worked on' },
  { value: 'name', label: 'Name, A to Z' },
  { value: 'client', label: 'Client, A to Z' },
  { value: 'new', label: 'Newest first' },
  { value: 'old', label: 'Oldest first' },
]
const byValue = <T extends string>(x: readonly { value: T }[]) => x.map((o) => o.value)
const SIDES: Side[] = ['build', 'certs', 'paper']
/** Short enough for all of them to stand side by side on a phone. */
const SHORT: Record<Side, string> = { build: 'Drawn', certs: 'Certs only', paper: 'Quote only' }
/** What stands in front of each side of the list. */
const SIDE_ICON: Record<Side, ReactNode> = { build: <House size={16} className="fk fk-build" />, certs: <FileStack size={16} className="fk fk-certs" />, paper: <ReceiptText size={16} className="fk fk-paper" /> }
const CARRY = 'application/x-eproject-jobs'
/** Things are carried to a folder with a mouse. With a finger it would get in the way of scrolling, and there is the menu. */
const mouse = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

export function JobsScreen() {
  const index = useStore((s) => s.index)
  const asked = useStore((s) => s.ui.jobsAt)
  const show: JobsShow = useStore((s) => s.ui.jobsShow) ?? 'all'
  const wanted = useStore((s) => s.ui.jobsSide) ?? kept<'all' | Side>('jobs-side') ?? 'all'
  const f = useFiling()
  const phone = useIsPhone()
  const { setUi } = useStore.getState()
  const [typed, setTyped] = useState('')
  const [by, setBy] = useKept<JobsBy>('jobs-by', 'folders', byValue(BY))
  const [order, setOrder] = useKept<JobsOrder>('jobs-order', 'worked', byValue(ORDER))
  const [look, setLook] = useKept<'list' | 'cards'>('jobs-look', 'list', ['list', 'cards'])
  const [chosen, setChosen] = useState<ID[]>()
  const [making, setMaking] = useState(false)
  const [folder, setFolder] = useState<'new' | ID>()
  const [carried, setCarried] = useState<ID[]>()
  const { pick, box } = useImport()
  // once something has been done with the ones chosen, they are let go of
  const did = useJobMenu((s) => s.did)
  const before = useRef(did)
  useEffect(() => {
    if (did === before.current) return
    before.current = did
    setChosen(undefined)
  }, [did])

  const away = asked === 'away'
  // a folder that has gone since it was opened: back to the top
  const path = pathOf(f, away ? undefined : asked)
  const at = path[path.length - 1]
  const day = today()
  const looking = !!typed.trim()

  // everything in the folder that is open, and in the folders inside it. Looking for something looks in the archive as well
  const scope = useMemo(
    () => index.filter((m) => (away ? !m.from && isAway(f, m.id) : looking ? !m.from : isListed(m, f)) && (!at || isWithin(f, m.id, at))),
    [index, f, away, at, looking],
  )
  const both = useMemo(() => findJobs(scope, typed, f), [scope, typed, f])
  // the builds and the certificates with nothing drawn are put apart, or only one of them is shown
  const ofSide = (x: Side) => both.filter((m) => sideOf(m) === x).length
  const has = (rows: readonly ProjectMeta[]) => SIDES.filter((x) => rows.some((m) => sideOf(m) === x))
  // a quote that is only under Documents is not one of these
  const sides = has(index.filter((m) => isListed(m, f) || scope.includes(m)))
  // nothing to choose where they are all of the one kind, unless some are being left out
  const apart = sides.length > 1 && (wanted !== 'all' || has(scope).length > 1)
  const side = apart && (wanted === 'all' || sides.includes(wanted)) ? wanted : 'all'
  const found = side === 'all' ? both : both.filter((m) => sideOf(m) === side)
  const n = (s: JobsShow) => found.filter((m) => isShown(m, s, f, day)).length
  const only = show !== 'all' && n(show) ? show : 'all'
  const shown = found.filter((m) => isShown(m, only, f, day))
  // as in a cupboard: the folders, and what is lying loose beside them. Anything looked for is looked for in all of them
  const shelves = by === 'folders' && !looking && only === 'all' && !away
  const loose = shown.filter((m) => folderOf(f, m.id) === at)
  const rows = inOrder(shelves ? loose : shown, order, f)
  const pins = shelves && !at ? inOrder(shown, order, f).filter((m) => isPinned(f, m.id)) : []
  const rest = pins.length ? rows.filter((m) => !isPinned(f, m.id)) : rows
  const inside = shelves ? foldersIn(f, at) : []
  const archived = index.filter((m) => !m.from && isAway(f, m.id)).length
  const parts = bySide(rest)
  const groups = by === 'folders' || by === 'none' || looking ? undefined : underHeadings(rows, (m) => jobHeading(m, by))
  const papers = index.filter((m) => !m.from && !m.sharedBy && onlyPaper(m) && !folderOf(f, m.id) && !isAway(f, m.id)).length

  const picked = (chosen ?? []).flatMap((id) => index.find((m) => m.id === id) ?? [])
  const tick = (id: ID) => setChosen((c) => (c?.includes(id) ? c.filter((x) => x !== id) : [...(c ?? []), id]))
  const everyRow = [...pins, ...rest]
  const allOn = everyRow.length > 0 && everyRow.every((m) => chosen?.includes(m.id))

  const carry = mouse()
    ? (m: ProjectMeta) => (e: DragEvent) => {
        const ids = chosen?.includes(m.id) ? chosen : [m.id]
        e.dataTransfer.setData(CARRY, JSON.stringify(ids))
        e.dataTransfer.effectAllowed = 'move'
        setCarried(ids)
      }
    : undefined
  /** Somewhere that what is being carried can be put down. */
  const drop = (into: ID | undefined | 'away') => {
    const list = () => (carried ?? []).flatMap((id) => index.find((m) => m.id === id) ?? [])
    return {
      onDragOver: (e: DragEvent) => {
        if (!carried) return
        e.preventDefault()
        e.currentTarget.classList.add('over')
      },
      onDragLeave: (e: DragEvent) => e.currentTarget.classList.remove('over'),
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        e.currentTarget.classList.remove('over')
        const what = list()
        setCarried(undefined)
        setChosen(undefined)
        if (what.length) into === 'away' ? archive(what, true) : moveJobs(what, into)
      },
    }
  }

  const lines = (list: readonly ProjectMeta[], where: boolean) => (
    <Some rows={list} every={`${at}:${by}:${order}:${only}:${side}:${typed}`}>
      {(some) => (
        <div className={look === 'cards' ? 'grid cards' : 'col gap8'}>
          {some.map((m) => {
            const p = { m, f, where, picking: !!chosen, on: chosen?.includes(m.id), onPick: () => tick(m.id), onDrag: carry?.(m), dragging: carried?.includes(m.id), onDragEnd: () => setCarried(undefined) }
            return look === 'cards' ? <JobCard key={m.id} {...p} /> : <JobLine key={m.id} {...p} />
          })}
        </div>
      )}
    </Some>
  )
  const search = <FindBox value={typed} onChange={setTyped} placeholder="A name, a client, an address, a postcode…" label="Search your builds" />
  const title = away ? 'Archive' : at ? f.folders[at].name : 'Builds'

  return (
    <>
      <div className="topbar">
        {(away || at) && (
          <button className="icon-btn" onClick={() => showJobs(path[path.length - 2])} aria-label={path.length > 1 ? `Back to ${f.folders[path[path.length - 2]].name}` : 'Back to all your builds'}>
            <ChevronLeft size={20} />
          </button>
        )}
        {/* there is room beside the box to search in for one or the other, and the menu says which page it is */}
        {(!phone || at || away || !index.length) && <div className="title ellipsis">{title}</div>}
        {at && (
          <button className="icon-btn" onClick={() => setFolder(at)} aria-label={`What to do with the folder ${title}`} title="Rename it, move it, delete it" aria-haspopup="dialog">
            <Ellipsis size={18} />
          </button>
        )}
        {(!phone || (!at && !away)) && index.length > 0 && search}
        <span className={phone && !at && !away ? '' : 'grow'} />
        {everyRow.length > 1 && !chosen && (
          <button className="btn" onClick={() => setChosen([])} title="Choose several, to do something with all of them" aria-label="Choose several" data-tour="jobs-choose">
            <ListChecks size={16} /> <span className="desk-only">Choose</span>
          </button>
        )}
        <button className="btn primary" onClick={() => setMaking(true)} title="New build" aria-label="New build">
          <Plus size={16} /> <span className="desk-only">New build</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          {phone && (at || away) && index.length > 0 && search}
          {apart && (
            <div className="jobs-sides" data-tour="jobs-sides">
              <Seg
                value={side}
                onChange={(jobsSide) => {
                  keep('jobs-side', jobsSide)
                  setUi({ jobsSide })
                }}
                options={[{ value: 'all' as 'all' | Side, label: <Count n={both.length}>All</Count> }, ...sides.map((x) => ({ value: x, label: <Count n={ofSide(x)}>{SHORT[x]}</Count> }))]}
              />
            </div>
          )}
          {index.length > 0 && (
            <Chips<JobsShow>
              label="Which builds to show"
              value={only}
              onChange={(s) => setUi({ jobsShow: s === 'all' ? undefined : s })}
              all={[
                { id: 'all', label: apart ? 'Any stage' : 'All', n: found.length },
                { id: 'pinned', label: 'Pinned', n: n('pinned') },
                { id: 'late', label: 'To-dos late', n: n('late') },
                ...JOB_STATUSES.map((s) => ({ id: s.id, label: s.label, n: n(s.id) })),
                { id: 'shared', label: 'Shared with you', n: n('shared') },
              ]}
            />
          )}
          {index.length > 0 && (
            <div className="arr" data-tour="jobs-arrange">
              <Pick label="Show by" value={by} onChange={setBy} options={BY} />
              <Pick label="Order" value={order} onChange={setOrder} options={ORDER} />
              <button className="icon-btn" onClick={() => setLook(look === 'list' ? 'cards' : 'list')} aria-label={look === 'list' ? 'Show them as cards' : 'Show them as a list'} title={look === 'list' ? 'Show them as cards' : 'Show them as a list'}>
                {look === 'list' ? <LayoutGrid size={18} /> : <List size={18} />}
              </button>
            </div>
          )}
          {at && (
            <nav className="trail" aria-label="Where this folder is">
              <button onClick={() => showJobs()} {...drop(undefined)}>
                All builds
              </button>
              {path.slice(0, -1).map((id) => (
                <Step key={id}>
                  <button onClick={() => showJobs(id)} {...drop(id)}>
                    {f.folders[id].name}
                  </button>
                </Step>
              ))}
              <Step>
                <b>{f.folders[at].name}</b>
              </Step>
            </nav>
          )}

          {!index.length && (
            <div className="card">
              <Empty icon={<FolderOpen size={26} />} title="No builds yet" text="Everything you draw, test and certify is kept here, in folders if you want them. Start one, or bring in a backup.">
                <div className="row wrap center" style={{ gap: 8 }}>
                  <button className="btn primary" onClick={() => setMaking(true)}>
                    <Plus size={16} /> New build
                  </button>
                  <button className="btn" onClick={pick}>
                    <Upload size={16} /> Bring in files
                  </button>
                </div>
              </Empty>
            </div>
          )}

          {pins.length > 0 && (
            <Under label="Pinned" n={pins.length} icon={<Pin size={15} className="job-pin" />}>
              {lines(pins, true)}
            </Under>
          )}

          {shelves && index.length > 0 && (
            <div className="folders" data-tour="jobs-folders">
              {inside.map((id) => (
                <div key={id} className="folder" data-folder={f.folders[id].name} {...drop(id)}>
                  <button className="folder-main" onClick={() => showJobs(id)}>
                    <Folder size={22} />
                    <span className="folder-name">{f.folders[id].name}</span>
                    <Inside rows={shown.filter((m) => isWithin(f, m.id, id))} />
                  </button>
                  {!phone && (
                    <button className="icon-btn sm" onClick={() => setFolder(id)} aria-label={`What to do with the folder ${f.folders[id].name}`} aria-haspopup="dialog">
                      <Ellipsis size={16} />
                    </button>
                  )}
                </div>
              ))}
              {!at && archived > 0 && (
                <div className="folder away" {...drop('away')}>
                  <button className="folder-main" onClick={() => showJobs('away')}>
                    <Archive size={20} />
                    <span className="folder-name">Archive</span>
                    <span className="under-n">{archived}</span>
                  </button>
                </div>
              )}
              <div className="folder new">
                <button className="folder-main" onClick={() => setFolder('new')} data-tour="new-folder">
                  <FolderPlus size={20} />
                  <span className="folder-name">New folder</span>
                </button>
              </div>
            </div>
          )}

          {groups && (
            <Heads groups={groups} every={`${at}:${by}:${only}:${side}`}>
              {(g, folded) => (
                <Under key={`${by}:${g.key}`} label={g.label} n={g.rows.length} folded={folded} extra={by === 'client' && g.rows[0].clientName.trim() && <AllForThem name={g.label} />}>
                  {lines(g.rows, true)}
                </Under>
              )}
            </Heads>
          )}
          {!groups &&
            rest.length > 0 &&
            // each side under a heading of its own, unless there is only the one and it is plain which
            (by === 'none' || looking || (parts.length === 1 && side !== 'all') ? (
              lines(rest, !shelves)
            ) : (
              parts.map((x) => (
                <Under key={x.side} label={SIDE[x.side]} icon={SIDE_ICON[x.side]} n={x.rows.length}>
                  {lines(x.rows, !shelves)}
                </Under>
              ))
            ))}
          {index.length > 0 && !everyRow.length && (
            <p className="small muted">
              {looking ? 'Nothing matches that.' : side !== 'all' && both.length ? `Here there ${both.length === 1 ? 'is one build' : `are ${both.length} builds`}, but not under ${SHORT[side]}.` : away ? 'Nothing is in the archive.' : at ? (inside.length ? 'Everything in here is in one of its folders.' : 'Nothing is in this folder yet. Use the ⋯ on a build and Move to a folder, or drag it here.') : 'Every build is in a folder.'}
            </p>
          )}

          {!at && !away && !looking && only === 'all' && papers > 0 && (
            <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setUi({ screen: 'papers' })}>
              {papers === 1 ? '1 quote or invoice with no build is' : `${papers} quotes and invoices with no build are`} under Documents <ChevronRight size={15} />
            </button>
          )}
          {!at && !looking && <Deleted />}
        </div>
      </div>
      {chosen && (
        <div className="chosen-bar" role="toolbar" aria-label="What to do with the ones chosen">
          <b>{picked.length ? `${picked.length} chosen` : 'Tap the ones you want'}</b>
          <button className="btn sm" onClick={() => setChosen(allOn ? [] : everyRow.map((m) => m.id))}>
            {allOn ? 'None' : 'All'}
          </button>
          <button className="btn sm" disabled={!picked.length} onClick={() => jobMenu(chosen, 'move')}>
            <FolderInput size={15} /> Move
          </button>
          <button className="btn sm desk-only" disabled={!picked.length} onClick={() => (archive(picked, !away), setChosen(undefined))}>
            {away ? <ArchiveRestore size={15} /> : <Archive size={15} />} {away ? 'Bring back' : 'Archive'}
          </button>
          <button className="btn sm desk-only" disabled={!picked.length} onClick={() => run(deleteJobs(picked).then((gone) => gone && setChosen(undefined)))}>
            <Trash2 size={15} /> Delete
          </button>
          <button className="btn sm" disabled={!picked.length} onClick={() => jobMenu(chosen)} aria-haspopup="dialog">
            <Ellipsis size={15} /> More
          </button>
          <button className="icon-btn sm" onClick={() => setChosen(undefined)} aria-label="Stop choosing">
            <X size={16} />
          </button>
        </div>
      )}
      {box}
      {making && <NewJob into={at} onClose={() => setMaking(false)} />}
      {folder === 'new' ? <NewFolder into={at} loose={loose.filter((m) => !m.sharedBy)} onClose={() => setFolder(undefined)} /> : folder && <FolderMenu id={folder} onClose={() => setFolder(undefined)} />}
    </>
  )
}

const Count = ({ n, children }: { n: number; children: ReactNode }) => (
  <>
    {children} <b className="jobs-sides-n">{n}</b>
  </>
)

/** How many there are in a folder: of each, where there are both. */
function Inside({ rows }: { rows: readonly ProjectMeta[] }) {
  const parts = bySide(rows)
  if (parts.length < 2) return <span className="under-n">{rows.length}</span>
  return (
    <span className="folder-in" title={parts.map((x) => `${SIDE[x.side]}: ${x.rows.length}`).join(', ')}>
      {parts.map((x) => (
        <span key={x.side}>
          {SIDE_ICON[x.side]} {x.rows.length}
        </span>
      ))}
    </span>
  )
}

const Step = ({ children }: { children: ReactNode }) => (
  <>
    <ChevronRight size={14} />
    {children}
  </>
)
