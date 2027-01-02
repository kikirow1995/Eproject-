// Every material that is still to be bought, is on its way or goes back, for all the jobs there are: by job, or by what it is.

import { CheckCheck, PackageOpen, Pencil, Plus, Send, Undo2 } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { add, change, del, useChoices, useCp, useMe } from '../data/store'
import { isPutAway } from '../model/archive'
import { byItem, byJob, comesTo, type ItemLot, type JobLot, numbersOn, orderWords, type Parts, WANTED, type Wanted } from '../model/buying'
import { costOf } from '../model/charge'
import { MATERIAL_STATE } from '../model/choices'
import { called, clientOf, howMany } from '../model/jobs'
import { pounds } from '../model/money'
import type { ID, Material, MaterialState } from '../model/types'
import { saying, short, timeOf } from '../model/when'
import { Tag } from '../ui/brand'
import { Area, Btn, Card, Chip, Empty, Head, oneOf, Seg, Sheet, Tick, Toggle, useDay } from '../ui/kit'
import { close, go, open, say, turn, useNav } from '../ui/nav'
import { SendBy } from '../ui/send'
import { useSees } from './JobSheets'
import { MaterialForm } from './later'

const many = (n: number) => `${n} ${n === 1 ? 'material' : 'materials'}`
/** All of them one way, with the way back. */
function mark(list: readonly Material[], state: MaterialState, words: string) {
  const back = list.map((m) => change('materials', m.id, { state }))
  say(`${many(list.length)} ${words}`, { name: 'Undo', act: () => back.forEach((undo) => undo()) })
}
/** They were never used, and are not there any more. */
function takeBack(list: readonly Material[]) {
  for (const m of list) del('materials', m.id)
  say(`${many(list.length)} returned and removed from the job`, { name: 'Undo', act: () => list.forEach((m) => add('materials', m)) })
}
/** When the job is wanted by, in a few words. */
const wanted = (x: JobLot): string => (x.visit ? `Next visit ${saying(x.by!)}${x.visit.all_day ? '' : ` at ${timeOf(x.visit.starts)}`}` : x.by ? `Due ${short(x.by)}` : x.job.status === 'new' ? 'Not scheduled' : '')

const SAYS: Record<Wanted, [title: string, words: string]> = {
  needed: ['Nothing to buy', 'Materials marked as required on a job are listed here, with every other job’s.'],
  ordered: ['Nothing on order', 'Materials marked as on order are listed here until they have been received.'],
  spare: ['Nothing to return', 'Materials marked as to return are listed here until they have gone back.'],
}

export function MaterialsPage() {
  const me = useMe()
  const sees = useSees()
  const all = useCp((s) => s.all)
  const day = useDay()
  const which = oneOf(useNav((s) => s.at).tab, WANTED)
  const [by, setBy] = useState<'job' | 'item'>('job')
  const [ticked, setTicked] = useState<ReadonlySet<ID>>(new Set())
  // nothing on a job that has been archived can be changed by anybody but the creator
  const lots = useMemo(() => {
    const now = new Date().toISOString()
    return Object.fromEntries(WANTED.map((w) => [w, byJob(all, w, now).filter((x) => me.boss || !isPutAway(x.job))])) as Record<Wanted, JobLot[]>
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a visit that was today is not the next one tomorrow
  }, [all, me.boss, day])
  const here = lots[which]
  const list = here.flatMap((x) => x.list)
  const items = useMemo(() => byItem(here.flatMap((x) => x.list)), [here])
  const on = list.filter((m) => ticked.has(m.id))
  const some = on.length ? on : list
  const told = (m: Material) => sees(m.by_id)
  const sum = comesTo(some, told)
  const set = (ms: readonly Material[], yes: boolean) => setTicked((was) => new Set(yes ? [...was, ...ms.map((m) => m.id)] : [...was].filter((id) => !ms.some((m) => m.id === id))))
  const done = (act: () => void) => () => {
    act()
    setTicked(new Set())
  }
  const count = (w: Wanted) => {
    const n = lots[w].reduce((s, x) => s + x.list.length, 0)
    return <>{MATERIAL_STATE[w]}{n > 0 && <span className="cp-count">{n}</span>}</>
  }
  const order = () => {
    const ids = new Set(some.map((m) => m.id))
    const parts = by === 'job' ? here.map((x) => ({ number: x.job.number, items: byItem(x.list.filter((m) => ids.has(m.id))) })) : [{ items: byItem(some) }]
    open(<SendList parts={parts} list={some} done={() => setTicked(new Set())} />)
  }
  // what somebody else put down is theirs to take out, or the creator's
  const mine = on.every((m) => me.boss || m.by_id === me.id)
  return (
    <div className="cp-page cp-narrow">
      <Head title="Materials" under={me.boss ? 'Everything still required, on order or to return, for every job.' : 'Everything still required, on order or to return, for the jobs you are assigned to.'}>
        {which === 'needed' && list.length > 0 && <Btn onClick={order}><Send size={16} />Send list</Btn>}
        <Btn as="lead" onClick={() => open(<MaterialForm as={which} />)}><Plus size={16} />Add material</Btn>
      </Head>
      <Seg full label="Materials shown" value={which} set={(w) => (setTicked(new Set()), turn({ tab: w }))} options={WANTED.map((w) => [w, count(w)])} />
      {list.length > 0 ? (
        <>
          <div className="cp-row far wrap">
            <div className="cp-chips" role="group" aria-label="Listed by">
              <Chip on={by === 'job'} press={() => setBy('job')}>By job</Chip>
              <Chip on={by === 'item'} press={() => setBy('item')}>By item</Chip>
            </div>
            {sum.pence > 0 && !on.length && <span className="cp-2 cp-sm">{pounds(sum.pence)} before VAT{sum.bare > 0 && `, ${sum.bare} with no price`}</span>}
          </div>
          {by === 'job' ? (
            here.map((x) => (
              <Card key={x.job.id} className="none">
                <div className="cp-item">
                  <Tick className="cp-grow" on={x.list.every((m) => ticked.has(m.id))} set={(yes) => set(x.list, yes)}>
                    <span className="cp-b">{called(x.job, clientOf(x.job, all.clients))}</span>
                    <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[x.job.number, clientOf(x.job, all.clients)?.name, wanted(x)].filter(Boolean).join(' · ')}</span>
                  </Tick>
                  <Btn small onClick={() => go('job', { id: x.job.id, tab: 'materials' })} aria-label={`View job ${x.job.number}`}>View job</Btn>
                </div>
                <div className="cp-list" style={{ borderTop: '1px solid var(--line)' }}>
                  {x.list.map((m) => (
                    <Line key={m.id} name={m.name} under={m.code} many={howMany(m)} cost={m.pence !== null && told(m) ? costOf(m) : undefined} on={ticked.has(m.id)} set={(yes) => set([m], yes)} edit={() => open(<MaterialForm job={m.job_id} was={m} />)} />
                  ))}
                </div>
              </Card>
            ))
          ) : (
            <Card className="none">
              <div className="cp-list">
                {items.map((x) => (
                  <Line
                    key={x.key} name={x.name} many={howMany(x)} cost={comesTo(x.list, told).pence || undefined} on={x.list.every((m) => ticked.has(m.id))} set={(yes) => set(x.list, yes)} edit={x.list.length === 1 ? () => open(<MaterialForm job={x.list[0].job_id} was={x.list[0]} />) : undefined}
                    under={[x.code, x.list.map((m) => all.jobs[m.job_id].number).filter((n, i, a) => a.indexOf(n) === i).join(', ')].filter(Boolean).join(' · ')}
                  />
                ))}
              </div>
            </Card>
          )}
          {on.length > 0 && (
            <div className="cp-acts" role="group" aria-label="Selected materials">
              <span className="cp-grow">
                <span className="cp-b">{on.length} selected</span>
                {sum.pence > 0 && <span className="cp-2 cp-sm"> · {pounds(sum.pence)} before VAT</span>}
              </span>
              <Btn small as="plain" onClick={() => setTicked(new Set())}>Clear</Btn>
              <span className="cp-btns">
                {which === 'needed' && <Btn onClick={done(() => mark(on, 'ordered', 'marked as on order'))}>Mark as ordered</Btn>}
                {which !== 'spare' && <Btn as="lead" onClick={done(() => mark(on, 'got', 'marked as received'))}><CheckCheck size={16} />Mark as received</Btn>}
                {which === 'ordered' && <Btn onClick={done(() => mark(on, 'needed', 'marked as required'))}>Not ordered</Btn>}
                {which === 'spare' && <Btn onClick={done(() => mark(on, 'used', 'marked as used'))}>Mark as used</Btn>}
                {which === 'spare' && mine && <Btn as="lead" onClick={done(() => takeBack(on))}><Undo2 size={16} />Mark as returned</Btn>}
              </span>
            </div>
          )}
        </>
      ) : (
        <Card><Empty icon={<PackageOpen />} title={SAYS[which][0]}>{SAYS[which][1]}</Empty></Card>
      )}
    </div>
  )
}

/** One of them, to be ticked, with what it is for under it. */
function Line({ name, under, many: n, cost, on, set, edit }: { name: string; under: ReactNode; many: string; cost?: number; on: boolean; set: (yes: boolean) => void; edit?: () => void }) {
  return (
    <div className="cp-item">
      <Tick className="cp-grow" on={on} set={set}>
        {name}
        {under && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{under}</span>}
      </Tick>
      <span className="cp-num" style={{ textAlign: 'right' }}>
        <b className="cp-b">{n}</b>
        {cost !== undefined && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{pounds(cost)}</span>}
      </span>
      <Btn small as="plain" className="icon" disabled={!edit} style={edit ? undefined : { visibility: 'hidden' }} aria-label={`Edit ${name}`} title="Edit" onClick={edit}><Pencil size={15} /></Btn>
    </div>
  )
}

/** The list as it is sent to a supplier. They are marked as on order with it where that is wanted: a list can be sent for a price as well. */
function SendList({ parts, list, done }: { parts: Parts; list: Material[]; done: () => void }) {
  const me = useMe()
  const { company } = useChoices()
  const [typed, setTyped] = useState<string>()
  const [too, setToo] = useState(false)
  const jobs = useCp((s) => s.all.jobs)
  const numberOf = (id: ID) => jobs[id]?.number
  const words = typed ?? orderWords(parts, { me: me.name, company: company.name, phone: company.phone }, numberOf)
  const numbers = numbersOn(parts, numberOf)
  const sent = () => {
    if (!too) return
    mark(list, 'ordered', 'marked as on order')
    done()
    close()
  }
  return (
    <Sheet title="Send list" more={<Tag>{many(list.length)}</Tag>} loses={false} foot={<div className="cp-send"><SendBy any to={undefined} subject={`Order from ${company.name || me.name}${numbers.length ? `, job ${numbers.slice(0, 4).join(', ')}${numbers.length > 4 ? ' and others' : ''}` : ''}`} words={words} sent={sent} /></div>}>
      <Area label="Message to your supplier" rows={Math.min(14, words.split('\n').length + 1)} value={words} set={setTyped} />
      <Toggle on={too} set={setToo} hint="Leave this off if you are only asking for a price.">Mark these as on order once the list is sent</Toggle>
    </Sheet>
  )
}
