// Who reports to whom: the creator at the top, and everybody else under somebody. Whoever has people below them can send those people
// tasks, however far down they are. Only the creator changes it, by pressing a name.

import { ChevronRight, ListTodo, UsersRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { change, useCp, useHas, useMe, useTeam } from '../data/store'
import { aboveOf, below, type Branch, couldBeAbove, theirs, tree } from '../model/ranks'
import type { ID, Staff } from '../model/types'
import { Btn, Card, Face, firstName, Named, Note, Sheet, Who } from '../ui/kit'
import { close, open, say } from '../ui/nav'
import { TodoForm } from './Tasks'

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

function Twigs({ of: list }: { of: Branch[] }) {
  return (
    <ul>
      {list.map(({ who: s, under }) => (
        <li key={s.id}>
          <button type="button" className="cp-twig press" onClick={() => open(<RankSheet who={s.id} />)}>
            <Face who={s.id} />
            <span className="cp-grow">
              <span className="cp-b cp-cut" style={{ display: 'block' }}>{s.name || 'Name not entered'}</span>
              <span className="cp-2 cp-sm cp-cut" style={{ display: 'block' }}>{[s.active ? s.title : 'Former employee', under.length > 0 && count(under.length, 'person reports to them', 'people report to them')].filter(Boolean).join(' · ')}</span>
            </span>
            <ChevronRight size={16} />
          </button>
          {under.length > 0 && <Twigs of={under} />}
        </li>
      ))}
    </ul>
  )
}

/** The whole of it, for the creator. */
export function Ranks() {
  const me = useMe()
  const staff = useCp((s) => s.all.staff)
  const has = useHas('ranks')
  const list = useMemo(() => tree({ staff }), [staff])
  if (!has || !me.boss || !list.length) return null
  const flat = !list.some((b) => b.under.length)
  return (
    <Card title="Who reports to whom">
      <p className="cp-2 cp-sm" style={{ marginBottom: 12 }}>{flat ? 'Everybody reports to you. Press a name to put somebody above or below somebody else. ' : ''}People can send tasks to anybody below them, and sign those tasks off. You are above everybody.</p>
      <div className="cp-tree">
        <div className="cp-twig top">
          <Face who={me.id} />
          <span className="cp-grow"><span className="cp-b" style={{ display: 'block' }}>{staff[me.id]?.name || 'You'}</span><span className="cp-2 cp-sm">{staff[me.id]?.title || 'Creator'}</span></span>
        </div>
        <Twigs of={list} />
      </div>
    </Card>
  )
}

/** Where somebody stands: who they report to, and who reports to them. */
export function RankSheet({ who }: { who: ID }) {
  const all = useCp((s) => s.all)
  const me = useMe()
  const s = all.staff[who]
  const under = Object.values(all.staff).filter((x) => x.active && x.above === who).map((x) => x.id)
  const [to, setTo] = useState<ID>(aboveOf(all, who)?.id ?? me.id)
  const [team, setTeam] = useState<ID[]>(under)
  const boss = all.staff[me.id]
  const over = [...(boss ? [boss] : []), ...couldBeAbove(all, who).filter((x) => !team.includes(x.id))]
  // not whoever they report to, nor anybody above that person: it would go round in a ring
  const ring = new Set<ID>()
  for (let at: ID | undefined = to; at && !ring.has(at); at = all.staff[at]?.above ?? undefined) ring.add(at)
  const could = useTeam(under).filter((x) => !x.boss && x.id !== who && !ring.has(x.id))
  const save = () => {
    const ways: (() => void)[] = []
    const set = (id: ID, above: ID | null) => (all.staff[id]?.above ?? null) !== above && ways.push(change('staff', id, { above }))
    // those who leave go to the creator first, so that nothing goes round in a ring on the way
    for (const id of under) if (!team.includes(id)) set(id, null)
    set(who, to === me.id ? null : to)
    for (const id of team) set(id, who)
    close()
    if (ways.length) say('Changed who reports to whom', { name: 'Undo', act: () => ways.reverse().forEach((way) => way()) })
  }
  const name = firstName(s)
  return (
    <Sheet title={s?.name || 'Employee'} mid foot={<Btn as="lead" big onClick={save}>Save</Btn>}>
      <Named label={`Who does ${name} report to?`}>
        <Who one among={over} value={[to]} set={(ids) => ids[0] && setTo(ids[0])} label={`Who does ${name} report to?`} />
      </Named>
      {could.length > 0 && (
        <Named label={`Who reports to ${name}?`} optional>
          <Who among={could} value={team} set={setTeam} label={`Who reports to ${name}?`} />
        </Named>
      )}
      <Note as="info">{team.length ? `${name} can send tasks to ${team.length === 1 ? `${firstName(all.staff[team[0]])} and anybody below them` : 'these people and anybody below them'}, and sign them off. You can still do so yourself.` : `${name} can only send tasks to people who are below them.`}</Note>
    </Sheet>
  )
}

/** Those below somebody who works there, for them to see who they can send a task to. */
export function MyTeam() {
  const me = useMe()
  const staff = useCp((s) => s.all.staff)
  const list = useMemo(() => theirs({ staff }, me.id), [staff, me.id])
  const over = aboveOf({ staff }, me.id)
  if (me.boss || (!list.length && !over)) return null
  return (
    <Card title={list.length ? 'Your team' : 'Who you report to'} more={list.length > 0 && <Btn small onClick={() => open(<TodoForm team />)}><ListTodo size={16} />New task</Btn>}>
      {list.length > 0 && <div className="cp-chips">{list.map((s) => <Member key={s.id} s={s} />)}</div>}
      {over && <p className="cp-2 cp-sm" style={{ marginTop: list.length ? 10 : 0 }}>You report to {over.name}.</p>}
    </Card>
  )
}
const Member = ({ s }: { s: Staff }) => <button type="button" className="cp-chip person" onClick={() => open(<TodoForm staff={[s.id]} />)}><Face who={s.id} size="s" />{firstName(s)}</button>

/** Who they report to, in a line of their page. */
export function Reports({ s }: { s: Staff }) {
  const all = useCp((x) => x.all)
  const has = useHas('ranks')
  if (!has || s.boss) return null
  const n = below(all, s.id).size
  return (
    <button type="button" className="cp-row cp-2 cp-sm press" style={{ marginTop: 6, gap: 6, textAlign: 'left' }} onClick={() => open(<RankSheet who={s.id} />)}>
      <UsersRound size={15} />
      <span>Reports to {aboveOf(all, s.id)?.name ?? 'you'}{n > 0 && `, with ${count(n, 'person', 'people')} below them`}</span>
      <ChevronRight size={14} />
    </button>
  )
}
