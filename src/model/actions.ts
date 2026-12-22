// UI-level actions shared by the inspector, keyboard shortcuts and menus.

import { findRoofWindow } from './attic'
import { confirmDialog } from '../ui/kit'
import { removeGround } from './ground'
import { findOpening, findRoom, findStair, removeBoard, removeBuilding, removeCable, removePoint, removeRoom, removeWall } from './ops'
import { useStore } from './store'
import type { Selection } from './types'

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
  if (sel.t === 'board') {
    const n = p.circuits.filter((c) => c.boardId === sel.id).length
    if (n > 0 && !(await confirmDialog('Delete this board?', `Its ${n} circuit${n === 1 ? '' : 's'} and their points will be removed too. You can undo this.`))) return
  }
  if (sel.t === 'building') {
    const b = p.buildings.find((x) => x.id === sel.id)
    if (b?.grounds && p.kind === 'site') {
      toast('The grounds stay with the site. Roads and items on them can be deleted one by one.')
      return
    }
    if (!b?.grounds && p.buildings.filter((x) => !x.grounds).length <= 1) {
      toast('A project needs at least one building.')
      return
    }
    if (!(await confirmDialog('Delete this building?', 'All of its levels, rooms, boards, points and assets will be removed. You can undo this.'))) return
  }
  // a space traced from walls exists for as long as the walls close it in
  const traced = sel.t === 'room' && findRoom(p, sel.id)?.r.source === 'walls'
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
        removeBoard(d, sel.id)
        break
      case 'asset':
        d.assets = d.assets.filter((a) => a.id !== sel.id)
        break
      case 'cable':
        removeCable(d, sel.id)
        break
      case 'obs':
        d.observations = d.observations.filter((o) => o.id !== sel.id)
        break
      case 'building':
        removeBuilding(d, sel.id)
        break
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
  if (useStore.getState().project === p) return
  if (sel.t === 'building') {
    const np = useStore.getState().project
    const b = np?.buildings.find((x) => !x.grounds) ?? np?.buildings[0]
    if (b) setUi({ buildingId: b.id, levelId: b.levels[0].id })
  }
  if (ui.target?.id === sel.id) setUi({ target: undefined })
  toastUndo(traced ? 'Label cleared. The walls still close this space in — delete a wall to open it up.' : 'Deleted')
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

/** Save a generated file to the device. */
export async function downloadBlob(blob: Blob, name: string): Promise<void> {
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
