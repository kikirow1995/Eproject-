// UI-level actions shared by the inspector, keyboard shortcuts and menus.

import { roofForm, setPartRoof } from '../geom/roof'
import { inThings } from './assets'
import { getPutting } from './atHand'
import { findRoofWindow } from './attic'
import { confirmDialog, confirmTick } from '../ui/kit'
import { laidOut, removeGround } from './ground'
import { removeNote } from './notes'
import { circuitRef, fedFrom, findOpening, findRoom, findStair, inWords, plural, removeBoard, removeBuilding, removeCable, removeCircuit, removeLevel, removePoint, removeRoom, removeWall, roomContents } from './ops'
import { putOnRegister } from './site'
import { useTry } from '../try/state'
import { useStore } from './store'
import type { ID, Level, Project, Selection } from './types'
import { dropWish, isMine, offPapers, wishName } from './wishes'

/** One of their own is taken off by whoever put it there. What was asked for is left out by the electrician, who can have it back. */
export function takeOffWish(id: ID): void {
  const st = useStore.getState()
  const p = st.project
  const w = p?.wishes?.find((x) => x.id === id)
  if (!p || !w) return
  if (p.shared && !isMine(p, w, st.ui.wishFor)) return st.toast(w.ask ? 'That has been sent. To change it, press Change what you sent.' : 'That is what you are being quoted for. To have it changed, ask your electrician.')
  st.propose((d) => {
    const x = d.wishes!.find((q) => q.id === id)!
    if (d.shared || !x.ask) return dropWish(d, id)
    x.out = true
    offPapers(d, id)
  })
  st.select(null)
  st.toastUndo(w.ask && !p.shared ? `${wishName(w)} left out` : `${wishName(w)} taken off`)
}

/** Ask before something goes that items elsewhere are wired from: `kept` says whether those are to stay, waiting to be wired again. Undefined: called off. */
const askKeep = async (title: string, text: string, n: number, which: string): Promise<{ keep: boolean } | undefined> => {
  if (!n) return (await confirmDialog(title, text)) ? { keep: false } : undefined
  const keep = await confirmTick(title, text, { label: `Keep ${n === 1 ? `the item ${which}` : `the ${n} items ${which}`}, not wired`, on: true })
  return keep === undefined ? undefined : { keep }
}
const loose = (n: number, keep: boolean) => (n && keep ? `. ${plural(n, 'item')} now ${n === 1 ? 'waits' : 'wait'} to be wired` : '')

/** Ask before whole storeys go, saying what is on them. Nothing on them: nothing to ask. */
function askLevels(p: Project, title: string, levels: Level[], also: string[] = [], more = '') {
  const going = new Set(levels.map((l) => l.id))
  const on = <T extends { levelId?: ID }>(list: T[]) => list.filter((x) => x.levelId && going.has(x.levelId))
  const boards = on(p.boards)
  const count = (n: number, one: string, many?: string) => (n ? [plural(n, one, many)] : [])
  const what = [
    ...count(levels.reduce((n, l) => n + l.rooms.length, 0), 'room'),
    ...also,
    ...count(on(p.points).length, 'item'),
    ...count(boards.length, 'board'),
    ...inThings(on(p.assets)),
    ...count(on(p.observations).length, 'observation'),
  ]
  if (!what.length && !more && levels.every((l) => !l.walls?.length && !l.openings.length && !l.stairs.length)) return Promise.resolve({ keep: false })
  const words = what.length ? `Its ${inWords(what)} ${what.length === 1 && what[0].startsWith('1 ') ? 'goes' : 'go'} too.` : 'What is drawn on it goes too.'
  return askKeep(title, [words, more, 'You can undo this.'].filter(Boolean).join(' '), fedFrom(p, boards, going).length, `elsewhere that ${boards.length === 1 ? 'its board feeds' : 'its boards feed'}`)
}

/** Take a storey out, saying first what goes with it. */
export async function deleteLevel(buildingId: ID, levelId: ID) {
  const { project: p, mutate, setUi, toastUndo } = useStore.getState()
  const b = p?.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  if (!p || !b || !l) return
  const levels = b.levels.filter((x) => x === l || x.attic?.over === l.id)
  const go = await askLevels(p, l.attic ? 'Take the attic out?' : `Delete ${l.name}?`, levels, [], levels.length > 1 ? 'The attic over its lower roof goes with it.' : '')
  if (!go) return
  const n = fedFrom(p, p.boards.filter((x) => levels.some((q) => q.id === x.levelId)), new Set(levels.map((x) => x.id))).length
  mutate((d) => removeLevel(d, buildingId, levelId, go.keep))
  const now = useStore.getState()
  if (now.project === p) return
  toastUndo(`${l.attic ? 'Attic taken out' : `${l.name} deleted`}${loose(n, go.keep)}`)
  const left = now.project?.buildings.find((x) => x.id === buildingId)
  if (left && !now.project?.buildings.some((x) => x.levels.some((q) => q.id === now.ui.levelId))) setUi({ buildingId, levelId: left.levels[0].id, selection: null })
}

/** Delete a circuit, and the items on it if they are to go. `first` is done once that is settled, before anything goes. */
export async function deleteCircuit(id: ID, first?: () => void) {
  const { project: p, mutate, toastUndo } = useStore.getState()
  const c = p?.circuits.find((x) => x.id === id)
  if (!p || !c) return
  const n = p.points.filter((x) => x.circuitId === id).length
  const go = await askKeep(`Delete ${circuitRef(p, c)}. ${c.name}?`, 'Its cables go too. You can undo this.', n, 'on it')
  if (!go) return
  first?.()
  mutate((d) => removeCircuit(d, id, !go.keep))
  toastUndo(`${c.name} deleted${loose(n, go.keep)}`)
}

/** Put what is drawn on the asset register, and say so with the way to fill in its record. */
export function onRegister(...of: Parameters<typeof putOnRegister>[1][]) {
  const had = new Set(useStore.getState().project?.assets.map((a) => a.id))
  const ids: ID[] = []
  useStore.getState().mutate((d) => {
    for (const x of of) {
      const a = putOnRegister(d, x)
      if (a) ids.push(a.id)
    }
  })
  const { project, jump, toastUndo } = useStore.getState()
  const a = project?.assets.find((x) => x.id === ids[0])
  if (!a) return
  if (ids.length > 1) return toastUndo(`${ids.length} put on the asset register`)
  toastUndo(had.has(a.id) ? `${a.name} was on the register by itself. The two are one now` : `${a.name} is on the asset register`, { label: 'Add its details', run: () => jump({ tab: 'assets', assetId: a.id }) })
}

/** Delete one thing, asking first where a lot goes with it: what is named, or else what is selected on the plan. */
export async function deleteSelection(of?: Selection) {
  const { ui, project: p, mutate, select, toast, toastUndo, setUi } = useStore.getState()
  let sel = of ?? ui.selection
  if (!sel || !p) return
  if (sel.t === 'asset') {
    // the record of a column or a board is that thing: deleting one deletes the other
    const a = p.assets.find((x) => x.id === (sel as { id: string }).id)
    if (a?.pointId) sel = { t: 'point', id: a.pointId }
    else if (a?.boardId) sel = { t: 'board', id: a.boardId }
  }
  if (sel.t === 'wish') return takeOffWish(sel.id)
  // what is stood on something comes down when that goes
  const own = sel.t === 'asset' && p.assets.some((x) => x.id === (sel as { id: string }).id && x.lib) ? await getPutting().catch(() => undefined) : undefined
  let keep = false
  let fed = 0
  const board = sel.t === 'board' ? p.boards.find((x) => x.id === sel.id) : undefined
  if (board) {
    const n = p.circuits.filter((c) => c.boardId === board.id).length
    fed = fedFrom(p, [board]).length
    const go = n ? await askKeep(`Delete ${board.name}?`, `Its ${n === 1 ? 'circuit goes' : `${n} circuits go`} too. You can undo this.`, fed, `on ${n === 1 ? 'it' : 'them'}`) : { keep }
    if (!go) return
    keep = go.keep
  }
  if (sel.t === 'building') {
    const b = p.buildings.find((x) => x.id === sel.id)
    if (b?.grounds && p.kind === 'site') {
      toast('The grounds stay with the site. Roads and items on them can be deleted one by one.')
      return
    }
    if (!b?.grounds && p.buildings.filter((x) => !x.grounds).length <= 1) {
      toast('A build needs at least one building.')
      return
    }
    const go = b && (await askLevels(p, `Delete ${b.name}?`, b.levels, b.grounds ? laidOut(p) : []))
    if (!go) return
    keep = go.keep
    fed = fedFrom(p, p.boards.filter((x) => x.buildingId === b.id), new Set(b.levels.map((l) => l.id))).length
  }
  // a space traced from walls exists for as long as the walls close it in
  const room = sel.t === 'room' ? findRoom(p, sel.id) : undefined
  const traced = room?.r.source === 'walls'
  const inIt = room && !traced && room.r.source !== 'zone' ? roomContents(p, room.l.id, room.l, room.r.id, true) : undefined
  mutate((d) => {
    switch (sel.t) {
      case 'room':
        removeRoom(d, sel.id)
        break
      case 'wall':
        removeWall(d, sel.id)
        break
      case 'stair': {
        const f = findStair(d, sel.id)
        if (f) f.l.stairs = f.l.stairs.filter((x) => x.id !== sel.id)
        break
      }
      case 'opening': {
        const f = findOpening(d, sel.id)
        if (f) f.l.openings = f.l.openings.filter((o) => o.id !== sel.id)
        break
      }
      case 'roofwin': {
        const f = findRoofWindow(d, sel.id)
        if (f) f.l.roofWindows = f.l.roofWindows!.filter((x) => x.id !== sel.id)
        break
      }
      case 'point':
        removePoint(d, sel.id)
        break
      case 'board':
        removeBoard(d, sel.id, keep)
        break
      case 'asset':
        own?.letDown(d, sel.id)
        d.assets = d.assets.filter((a) => a.id !== sel.id)
        break
      case 'cable':
        removeCable(d, sel.id)
        break
      case 'obs':
        d.observations = d.observations.filter((o) => o.id !== sel.id)
        break
      case 'note':
        removeNote(d, sel.id)
        break
      case 'building':
        removeBuilding(d, sel.id, keep)
        break
      case 'roof': {
        const b = d.buildings.find((x) => x.id === sel.id)
        const part = b && roofForm(b)?.parts[sel.part]
        // the main roof takes the rest with it; another goes back to the one worked out for it
        if (b && part && !part.main) setPartRoof(b, part, null)
        else if (b) delete b.roof
        break
      }
      case 'road':
        d.roads = (d.roads ?? []).filter((r) => r.id !== sel.id)
        break
      case 'tail':
        d.tails = (d.tails ?? []).filter((t) => t.id !== sel.id)
        break
      case 'ground':
        removeGround(d, sel.id)
        break
    }
  })
  if (!of || ui.selection?.id === of.id) select(null)
  const now = useStore.getState().project
  if (sel.t === 'roof' && now?.buildings.find((x) => x.id === sel.id)?.roof) return now === p ? toast('This roof goes with the building’s main roof. Take that off, or change what kind this one is.') : toastUndo('Back to the roof worked out for it')
  if (now === p) return
  if (sel.t === 'building' && ui.buildingId === sel.id) {
    const np = useStore.getState().project
    const b = np?.buildings.find((x) => !x.grounds) ?? np?.buildings[0]
    if (b) setUi({ buildingId: b.id, levelId: b.levels[0].id })
  }
  if (ui.target?.id === sel.id) setUi({ target: undefined })
  const n = inIt ? inIt.points.length + inIt.boards.length + inIt.assets.length : 0
  // what stands in a room is not part of it: it stays, and going after it is one press
  if (inIt && n)
    return toastUndo('Room deleted', {
      label: n === 1 ? 'Its item too' : `Its ${n} items too`,
      run: () => {
        mutate((d) => {
          for (const x of inIt.points) removePoint(d, x.id)
          for (const x of inIt.boards) removeBoard(d, x.id, true)
          const gone = new Set([...inIt.assets, ...inIt.observations].map((x) => x.id))
          d.assets = d.assets.filter((x) => !gone.has(x.id))
          d.observations = d.observations.filter((x) => !gone.has(x.id))
        })
        toastUndo(`${plural(n, 'item')} deleted too`)
      },
    })
  toastUndo(traced ? 'Label cleared. The walls still close this space in — delete a wall to open it up.' : board || sel.t === 'building' ? `${(board ?? p.buildings.find((x) => x.id === sel.id))?.name ?? 'It'} deleted${loose(fed, keep)}` : 'Deleted')
}

interface HostDownloads {
  save(req: { filename: string; data: Blob }): Promise<unknown>
}

/** Some hosts (an embedded viewer) only let a page save files through their own bridge. */
async function hostDownloads(): Promise<HostDownloads | null> {
  const host = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  if (!host?.use) return null
  try {
    const got = await Promise.race([host.use('downloads'), new Promise<null>((res) => setTimeout(() => res(null), 5000))])
    return (got as HostDownloads | null) ?? null
  } catch {
    return null
  }
}

const TRIED = 'Made up - '
/**
 * A file saved while the app is being tried out says so: in its name, and inside where it is one that the app reads. It may well
 * have the name that their own of the same day has, and is never to be taken for that, nor brought in as theirs. A PDF of one of the
 * app's own examples says what it is as well: with a number and an electrician's name on it, it reads like a real one.
 */
export const marked = (blob: Blob, name: string): [blob: Blob, name: string] => {
  if (useTry.getState().on) return name.startsWith(TRIED) ? [blob, name] : [name.endsWith('.json') ? new Blob(['{"madeUp":true,', blob.slice(1)], { type: blob.type }) : blob, TRIED + name]
  const { own, project } = useStore.getState()
  return [blob, (own ?? project)?.example && name.endsWith('.pdf') && !name.startsWith('Example') ? `Example - ${name}` : name]
}

/** Save a generated file to the device. */
export async function downloadBlob(file: Blob, called: string): Promise<void> {
  const [blob, name] = marked(file, called)
  const embedded = window.top !== window.self
  const host = await hostDownloads()
  if (host) {
    try {
      await host.save({ filename: name, data: blob })
    } catch (e) {
      const code = (e as { code?: string } | null)?.code
      if (code !== 'declined') useStore.getState().toast(code === 'rate_limited' ? 'A save is already waiting — finish that one first.' : 'This viewer could not save the file. Open the app in a browser to download it.')
    }
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  if (embedded) useStore.getState().toast('If nothing was saved, this viewer blocks downloads — open the app in a browser.')
}

export function downloadText(text: string, name: string, type = 'text/plain') {
  // a spreadsheet reads Ω, ² and accented names properly only when the file opens with a byte-order mark
  const csv = type.startsWith('text/csv') && !text.startsWith('\uFEFF')
  void downloadBlob(new Blob([csv ? '\uFEFF' + text : text], { type }), name)
}

/**
 * A table as a spreadsheet file. Text that starts like a sum is marked as text: a
 * spreadsheet would otherwise work it out, and what was typed as a note — or put in
 * a file by somebody else — would run as a formula.
 */
export const csvText = (rows: (string | number | undefined)[][]): string =>
  rows.map((r) => r.map((x) => (typeof x === 'number' ? String(x) : `"${(x ?? '').replace(/^(?=\s*[=+\-@])/, "'").replace(/"/g, '""')}"`)).join(',')).join('\r\n')

export const saveCsv = (rows: (string | number | undefined)[][], name: string): void => downloadText(csvText(rows), name, 'text/csv')

export const safeName = (s: string) => s.replace(/[^\w\d-]+/g, '-').replace(/^-+|-+$/g, '') || 'export'
