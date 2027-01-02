// The made-up account as somebody in the made-up company has it. Nearly all that is on their side is answered by the company itself
// (backend.ts). What the account is asked for is the AI: whether it is switched on for them, what they have said to it, and, by whoever
// runs the company, who else can have it and what for. So it has the people of this company in it in the place of its own, and what is
// said and used here is kept apart. How the AI is set up for everybody is the same for both.

import type { Row, Tables } from '../../tour/server'
import type { ID } from '../../certiphase/model/types'
import { FIRMS } from '../people'
import { everybody, type World } from './backend'

const LONG_AGO = '2026-01-05T09:00:00.000Z'
/** Everybody there, as the account would have them: whoever has EProject as well is an engineer of the company's, and the others only work for it. */
function peopleOf(world: World): Row[] {
  const person = (id: ID, x: Row): Row => ({ id, phone: '', status: 'active', free: false, firm_id: null, staff: true, was_role: null, was_firm: null, agreed_at: LONG_AGO, created_at: LONG_AGO, ...x })
  const boss = Object.values(world.all.staff).find((s) => s.boss)!
  return [
    person(boss.id, { role: 'creator', name: boss.name, email: world.all.people[boss.id].email, firm_id: FIRMS.carter }),
    ...everybody(world).map((p) =>
      person(p.id, { name: p.name, email: p.email, staff: p.certiphase, ...(p.eproject ? { role: p.kind, firm_id: p.kind === 'engineer' ? FIRMS.carter : null } : { role: 'employee' }), ...(p.certiphase || p.eproject ? {} : { status: 'removed' }) }),
    ),
  ]
}
export function accountOf(t: Tables, world: World): Tables {
  // asked for each time: somebody may have been let in or taken off since
  return Object.defineProperty({ ...t, ai_chats: [], ai_said: [], ai_credit: [], ai_people: [] }, 'profiles', { get: () => peopleOf(world), enumerable: true })
}
