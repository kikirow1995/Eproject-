// What the app says to the AI along with everything that somebody says to it: what kind of account is asking, what is in front of
// them, and the job that is open, in outline. Nobody is asked where they are or what they mean by "this one". Who they are, and who
// the job is for, is left out: it is no use in answering.

import { learns, useAccount } from '../account/state'
import { placeName } from '../features/feedback'
import { openCount } from '../model/notes'
import { kindName, ROOM_TYPE } from '../model/catalog'
import { onRegister } from '../model/library'
import { circuitRef } from '../model/ops'
import { roomNameAt } from '../geom/geom'
import { readOnly, useStore } from '../model/store'
import type { Project, Selection } from '../model/types'
import { describeJob } from './describe'
import { lookOf } from './doors'
import { refsOf } from './refs'

const WHO = {
  creator: 'the creator: they run this app, and are an electrician themselves',
  engineer: 'an engineer: an electrician',
  customer: 'a customer: the builds they have are copies that their electrician sent them',
  employee: 'an employee',
}

/** What is picked out on the drawing, by its reference and its name. */
export function pickedOut(p: Project, sel: Selection): string | undefined {
  if (!sel) return undefined
  const ref = refsOf(p)
  const on = (b: string, l: string) => p.buildings.find((x) => x.id === b)?.levels.find((x) => x.id === l)
  const floors = p.buildings.flatMap((b) => b.levels.map((l) => ({ b, l })))
  const at = (x: { buildingId: string; levelId: string; x: number; y: number }) => {
    const l = on(x.buildingId, x.levelId)
    return l ? `, in ${roomNameAt(l, x) ?? 'no room'}, ${l.name}` : ''
  }
  switch (sel.t) {
    case 'point': {
      const x = p.points.find((q) => q.id === sel.id)
      const c = x?.circuitId ? p.circuits.find((q) => q.id === x.circuitId) : undefined
      return x && `${ref('item', x.id)} ${x.label || kindName(x.kind)}${at(x)}${c ? `, on ${circuitRef(p, c)} ${c.name}` : ', not wired'}`
    }
    case 'board': {
      const x = p.boards.find((q) => q.id === sel.id)
      return x && `${ref('board', x.id)} the board ${x.name}${at(x)}`
    }
    case 'asset': {
      const x = p.assets.find((q) => q.id === sel.id)
      return x && `${ref('asset', x.id)} ${x.name}${x.tag ? ` ${x.tag}` : ''}, ${onRegister(x) ? 'on the register' : 'a piece of furniture'}${at(x)}`
    }
    case 'room':
      for (const { l } of floors) for (const r of l.rooms) if (r.id === sel.id) return `${ref('room', r.id)} the ${ROOM_TYPE[r.type].label.toLowerCase()} called ${r.name}, ${l.name}`
      return undefined
    case 'opening':
      for (const { l } of floors) for (const o of l.openings) if (o.id === sel.id) return `${ref('opening', o.id)} a ${o.kind === 'gap' ? 'opening with no door' : o.kind}${lookOf(o)}, ${l.name}`
      return undefined
    case 'stair':
      for (const { l } of floors) for (const s of l.stairs) if (s.id === sel.id) return `${ref('stairs', s.id)} ${s.name}, ${l.name}`
      return undefined
    case 'wall':
      for (const { l } of floors) for (const w of l.walls) if (w.id === sel.id) return `${ref('wall', w.id)} a wall, ${l.name}`
      return 'a wall'
    default:
      return `a ${sel.t}`
  }
}

/** All of it, as it is at this moment. */
export function appSays(now = new Date()): string {
  const s = useStore.getState()
  const { project: p, ui, settings, index } = s
  const me = useAccount.getState().me
  const out: string[] = []
  out.push(`It is ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`)
  if (me) out.push(`They are signed in as ${WHO[me.role]}.`)
  // the same assistant answers every electrician, and only some of them are to be told that there are any
  if (learns(me)) out.push('Lessons in the trade are for them: they are under Learning, and lesson finds one, or writes one.')
  const phone = window.matchMedia('(pointer: coarse)').matches
  out.push(`They are on a ${phone ? (Math.min(window.innerWidth, window.innerHeight) < 600 ? 'phone' : 'tablet') : 'laptop or computer'}.`)
  const place = placeName(ui, !!p)
  const model = !!p && ui.screen === 'project' && ui.tab === 'model'
  const b = model ? p.buildings.find((x) => x.id === ui.buildingId) : undefined
  const l = b?.levels.find((x) => x.id === ui.levelId)
  out.push(`On their screen, beside this chat: ${place ?? 'a menu'}${l ? `, ${l.name} of ${b!.name}` : ''}.`)
  const sel = model ? pickedOut(p, ui.selection) : undefined
  if (sel) out.push(`Picked out on the drawing, and what they most likely mean by "this": ${sel}.`)
  if (!p) {
    out.push('No job is open.')
    const latest = [...index].sort((a, z) => z.updated.localeCompare(a.updated)).slice(0, 8)
    if (latest.length) out.push(`Their latest jobs, of ${index.length}:`, ...latest.map((m) => `- ${m.id}: ${m.name}${m.only ? ' (nothing drawn)' : ''}`))
    return out.join('\n')
  }
  out.push('', 'The job that is open:', describeJob(p, settings, readOnly(s)))
  if (p.shared) out.push('This is a copy that the customer was sent. It cannot be changed here: what they would like is put on it with suggest.')
  else if (openCount(p)) out.push(`(${openCount(p)} notes still to be dealt with: read_job { part: "notes" })`)
  return out.join('\n')
}
