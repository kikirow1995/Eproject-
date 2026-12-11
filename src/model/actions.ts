// UI-level actions shared by the inspector, keyboard shortcuts and menus.

import { confirmDialog } from '../ui/kit'
import { findOpening, findRoom, removeBoard, removeBuilding, removeCable, removePoint } from './ops'
import { useStore } from './store'

export async function deleteSelection() {
  const { ui, project: p, mutate, select, toast, setUi } = useStore.getState()
  const sel = ui.selection
  if (!sel || !p) return
  if (sel.t === 'board') {
    const n = p.circuits.filter((c) => c.boardId === sel.id).length
    if (n > 0 && !(await confirmDialog('Delete this board?', `Its ${n} circuit${n === 1 ? '' : 's'} and their points will be removed too. You can undo this.`))) return
  }
  if (sel.t === 'building') {
    if (p.buildings.length <= 1) {
      toast('A project needs at least one building.')
      return
    }
    if (!(await confirmDialog('Delete this building?', 'All of its levels, rooms, boards, points and assets will be removed. You can undo this.'))) return
  }
  mutate((d) => {
    switch (sel.t) {
      case 'room': {
        const f = findRoom(d, sel.id)
        if (f) f.l.rooms = f.l.rooms.filter((r) => r.id !== sel.id)
        break
      }
      case 'opening': {
        const f = findOpening(d, sel.id)
        if (f) f.l.openings = f.l.openings.filter((o) => o.id !== sel.id)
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
    }
  })
  select(null)
  if (sel.t === 'building') {
    const np = useStore.getState().project
    const b = np?.buildings[0]
    if (b) setUi({ buildingId: b.id, levelId: b.levels[0].id })
  }
  if (ui.target?.id === sel.id) setUi({ target: undefined })
  toast('Deleted — undo to bring it back')
}

/** Download a file, falling back to opening it when downloads are blocked. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function downloadText(text: string, name: string, type = 'text/plain') {
  downloadBlob(new Blob([text], { type }), name)
}

export const safeName = (s: string) => s.replace(/[^\w\d-]+/g, '-').replace(/^-+|-+$/g, '') || 'export'
