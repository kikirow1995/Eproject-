// Vans, testers and tools: who has each, when it is due something, and anything wrong with it.

import { Check, KeyRound, Package, Plus, Ruler, Trash2, TriangleAlert, Truck, Wrench, Zap } from 'lucide-react'
import { useState } from 'react'
import { add, change, del, set, useCp, useMe, useNewest, useRow, useRows, useTeam } from '../data/store'
import { KIT_KIND } from '../model/choices'
import { matches, onlyChanged } from '../model/jobs'
import { noNumber } from '../model/testers'
import type { ID, Kit, KitKind } from '../model/types'
import { addDays, ago, daysBetween, full, today } from '../model/when'
import { dueAgain } from '../model/whereabouts'
import { Area, Btn, Card, Chip, Empty, Face, Group, Head, Item, Name, Note, oneOf, Pill, Search, Seg, Sheet, Text, Toggle, useSome, Who } from '../ui/kit'
import { Tag } from '../ui/brand'
import { dropLater, useDropped } from '../ui/dropped'
import { DayBox } from '../ui/liveday'
import { close, open, say, turn, useNav } from '../ui/nav'
import { HandedList, Lists } from './Handed'

const ICON = { van: Truck, tester: Zap, tool: Wrench, ladder: Ruler, key: KeyRound, other: Package }
const USUAL: Record<KitKind, string[]> = { van: ['MOT', 'Service', 'Insurance', 'Road tax'], tester: ['Calibration'], tool: ['PAT test'], ladder: ['Inspection'], key: ['Return date'], other: ['Inspection'] }

/** What is due first, and how soon. */
export function dueNext(k: Kit): { name: string; on: string; look: 'bad' | 'warn' | undefined; words: string } | undefined {
  const d = [...k.dates].filter((x) => x.on).sort((a, b) => (a.on < b.on ? -1 : 1))[0]
  if (!d) return undefined
  const n = daysBetween(today(), d.on)
  return { ...d, look: n < 0 ? 'bad' : n <= 30 ? 'warn' : undefined, words: n < 0 ? `${d.name} overdue since ${full(d.on)}` : n === 0 ? `${d.name} due today` : n <= 30 ? `${d.name} due in ${n} ${n === 1 ? 'day' : 'days'}` : `${d.name} ${full(d.on)}` }
}

export function KitPage() {
  const me = useMe()
  const newest = useNewest()
  const at = useNav((s) => s.at)
  const tab = me.boss && newest ? oneOf(at.tab, ['all', 'lists'] as const) : 'all'
  const staff = useCp((s) => s.all.staff)
  const [find, setFind] = useState('')
  const [old, setOld] = useState(false)
  const gone = useDropped()
  const every = useRows('kit').filter((k) => !gone.has(k.id))
  const kit = every.filter((k) => (old ? k.retired : !k.retired) && matches(find, k.name, k.ident, KIT_KIND[k.kind], staff[k.staff_id ?? '']?.name)).sort((a, b) => Number(!!b.fault) - Number(!!a.fault) || a.name.localeCompare(b.name))
  const due = every.filter((k) => !k.retired).map((k) => ({ k, d: dueNext(k) })).filter((x) => x.d && x.d.on <= addDays(today(), 30)).sort((a, b) => (a.d!.on < b.d!.on ? -1 : 1))
  const [soon, moreDue] = useSome(due, 6)
  const mine = kit.filter((k) => k.staff_id === me.id)
  const groups: [string, Kit[]][] = me.boss ? (Object.keys(KIT_KIND) as KitKind[]).map((x): [string, Kit[]] => [{ van: 'Vehicles', tester: 'Test instruments', tool: 'Tools', ladder: 'Access equipment', key: 'Keys', other: 'Other equipment' }[x], kit.filter((k) => k.kind === x)]) : [['Assigned to you', mine], ['Other equipment', kit.filter((k) => k.staff_id !== me.id)]]
  return (
    <div className="cp-page">
      <Head title="Vehicles & equipment">{me.boss && <Btn as="lead" onClick={() => open(<KitForm />)}><Plus size={17} />Add item</Btn>}</Head>
      {me.boss && newest && <Seg full label="Equipment sections" value={tab} set={(t) => turn({ tab: t })} options={[['all', 'All items'], ['lists', 'Employee equipment lists']]} />}
      {!me.boss && <HandedList who={me.id} />}
      {tab === 'lists' ? <Lists /> : <>
      {me.boss && due.length > 0 && !find && !old && (
        <Note>
          <b className="cp-b">{due[0].d!.on < today() ? 'Overdue or due within 30 days' : 'Due within 30 days'}</b>
          <div className="cp-chips" style={{ marginTop: 8 }}>{soon.map(({ k, d }) => <Chip key={k.id} press={() => open(<KitForm was={k} />)}>{[k.name, k.ident].filter(Boolean).join(' ')}: {d!.words}</Chip>)}</div>
          {moreDue}
        </Note>
      )}
      {every.length > 6 && <div style={{ maxWidth: 460 }}><Search value={find} set={setFind} placeholder="Search by name, number or employee" /></div>}
      {groups.filter(([, some]) => some.length).map(([name, some]) => (
        <section key={name}>
          <Card className="none" title={name}>
            <div className="cp-list">
              {some.map((k) => {
                const Icon = ICON[k.kind]
                const d = dueNext(k)
                return (
                  <Item key={k.id} press={() => open(<KitSheet id={k.id} />)}>
                    <Icon size={18} />
                    <span className="cp-spread">
                    <span className="cp-grow">
                      <span className="cp-row tight wrap"><b className="cp-b">{k.name}</b>{k.ident && <Tag>{k.ident}</Tag>}</span>
                      <span className="cp-2 cp-sm" style={{ display: 'block' }}>{k.staff_id ? <Name who={k.staff_id} /> : 'Not assigned'}</span>
                      {noNumber(k) && <span className="cp-2 cp-sm" style={{ display: 'block' }}>No serial number, so it cannot be named on a certificate</span>}
                      {k.fault && <span className="cp-sm cp-late" style={{ display: 'block' }}>Fault: {k.fault}</span>}
                    </span>
                    {d && <Pill look={d.look ?? 'line'}>{d.words}</Pill>}
                    </span>
                  </Item>
                )
              })}
            </div>
          </Card>
        </section>
      ))}
      {!kit.length && <Card><Empty icon={<Truck />} title={find ? 'No items found' : 'No vehicles or equipment'}>{me.boss && !find && 'Add vehicles, test instruments and tools to receive reminders before an MOT, service or calibration is due.'}</Empty></Card>}
      {me.boss && (old || every.some((k) => k.retired)) && <div><Btn small as="plain" onClick={() => setOld(!old)}>{old ? 'Show items in use' : 'Show retired items'}</Btn></div>}
      </>}
    </div>
  )
}

function Fault({ k }: { k: Kit }) {
  const [text, setText] = useState<string>()
  const me = useMe()
  const put = (fault: string) => set('kit', k.id, { fault, fault_by: fault ? me.id : null, fault_at: fault ? new Date().toISOString() : null })
  // the creator puts it back as it was, which has to go as a change to the item: a fault by itself is put down to whoever sends it. Anybody else says it again
  const back = { fault: k.fault, fault_by: k.fault_by, fault_at: k.fault_at, retired: k.retired }
  if (k.fault)
    return (
      <Note as="bad" more={(me.boss || k.staff_id === me.id) && <Btn small onClick={() => (put(''), say('Marked as repaired', { name: 'Undo', act: () => (me.boss ? set('kit', k.id, back) : put(back.fault)) }))}>Mark as repaired</Btn>}>
        <b className="cp-b">{k.fault}</b>
        <div className="cp-sm">{k.fault_by && <><Name who={k.fault_by} first />, </>}{k.fault_at && ago(k.fault_at)}</div>
      </Note>
    )
  return text === undefined ? (
    <Btn onClick={() => setText('')}><TriangleAlert size={16} />Report a fault</Btn>
  ) : (
    <Card>
      <div className="cp-col" data-own>
        <Text label="Fault description" value={text} set={setText} autoFocus />
        <Btn as="lead" disabled={!text.trim()} onClick={() => (put(text.trim()), setText(undefined), say(me.boss ? 'Fault recorded' : 'Fault reported to your manager', { name: 'Undo', act: () => put('') }))}>Submit</Btn>
      </div>
    </Card>
  )
}
/** One of them. For somebody who cannot change it: what it is, when it is due, and saying what is wrong. */
export function KitSheet({ id }: { id: ID }) {
  const me = useMe()
  const k = useRow('kit', id)
  // as it was when it was opened: that is what the form goes by for what has been changed in it
  const [was] = useState(k)
  if (!k) return null
  if (me.boss) return <KitForm was={was ?? k} />
  return (
    <Sheet title={k.name} more={k.ident && <span className="cp-tag">{k.ident}</span>}>
      <div className="cp-row">{k.staff_id ? <><Face who={k.staff_id} /><span>{k.staff_id === me.id ? 'Assigned to you' : <>Assigned to <Name who={k.staff_id} /></>}</span></> : 'Not assigned'}</div>
      {k.dates.length > 0 && <dl className="cp-dl">{k.dates.map((d, i) => <div key={i} style={{ display: 'contents' }}><dt>{d.name}</dt><dd>{full(d.on)}{d.on <= addDays(today(), 30) && <> <Pill look={d.on < today() ? 'bad' : 'warn'}>{d.on < today() ? 'Overdue' : 'Due soon'}</Pill></>}</dd></div>)}</dl>}
      {k.note && <p className="cp-words">{k.note}</p>}
      <Fault k={k} />
    </Sheet>
  )
}
export function KitForm({ was }: { was?: Kit }) {
  const now = useRow('kit', was?.id)
  const team = useTeam()
  const [x, setX] = useState({ kind: was?.kind ?? ('van' as KitKind), name: was?.name ?? '', ident: was?.ident ?? '', staff_id: was?.staff_id ?? null, dates: was?.dates ?? [], note: was?.note ?? '', retired: was?.retired ?? false })
  const put = (y: Partial<typeof x>) => setX((z) => ({ ...z, ...y }))
  const putDate = (i: number, y: Partial<Kit['dates'][number]>) => put({ dates: x.dates.map((d, k) => (k === i ? { ...d, ...y } : d)) })
  // saved with half of it missing it would not be there at all, and nobody would be reminded
  const [tried, setTried] = useState(false)
  const wants = (d: Kit['dates'][number]) => (d.name.trim() && !d.on ? 'Enter the date, or remove this line.' : d.on && !d.name.trim() ? 'Enter what is due on this date.' : '')
  const save = () => {
    if (x.dates.some(wants)) return setTried(true)
    const row = { ...x, name: x.name.trim(), ident: x.ident.trim(), note: x.note.trim(), dates: x.dates.filter((d) => d.on).map((d) => ({ ...d, name: d.name.trim() })) }
    const id = was?.id ?? add('kit', row)
    const back = was ? change('kit', was.id, onlyChanged(row, was)) : () => del('kit', id)
    close()
    say(was ? 'Changes saved' : `${row.name} added`, { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? was.name : 'Add vehicle or equipment'} foot={<Btn as="lead" big disabled={!x.name.trim()} onClick={save}>Save</Btn>}>
      {now && <Fault k={now} />}
      <Group label="Type">
        {(Object.keys(KIT_KIND) as KitKind[]).map((k) => {
          const Icon = ICON[k]
          return <Chip key={k} on={k === x.kind} press={() => put({ kind: k })}><Icon size={16} />{KIT_KIND[k]}</Chip>
        })}
      </Group>
      <div className="cp-two half">
        <Text label="Name" value={x.name} set={(name) => put({ name })} placeholder={x.kind === 'van' ? 'Ford Transit' : x.kind === 'tester' ? 'Insulation tester' : ''} />
        <Text label={x.kind === 'van' ? 'Registration' : 'Serial number'} optional hint={noNumber(x) ? 'Without it, this tester cannot be named on a certificate.' : undefined} value={x.ident} set={(ident) => put({ ident: x.kind === 'van' ? ident.toUpperCase() : ident })} />
      </div>
      <div className="cp-field">
        <span className="cp-label">Assigned to</span>
        <Who one value={x.staff_id ? [x.staff_id] : []} set={([w]) => put({ staff_id: w === x.staff_id ? null : w })} among={team} />
        {!x.staff_id && <span className="cp-hint">Not currently assigned</span>}
      </div>
      <div className="cp-field">
        <span className="cp-label">Key dates</span>
        {x.dates.map((d, i) => {
          const bad = tried && wants(d)
          const again = d.on && now?.dates.some((y) => y.name === d.name && y.on === d.on) && daysBetween(today(), d.on) <= 60 ? dueAgain(x.kind, d.name, d.on, today()) : undefined
          return (
            <div className="cp-col tight" key={i}>
              <div className="cp-row">
                <input className="cp-input" value={d.name} aria-label="Description" placeholder="Description" aria-invalid={(bad && !d.name.trim()) || undefined} onChange={(e) => putDate(i, { name: e.target.value })} />
                <DayBox value={d.on} aria-label={`${d.name || 'Item'} due date`} aria-invalid={(bad && !d.on) || undefined} set={(on) => putDate(i, { on })} />
                <Btn small as="plain" icon={`Remove ${d.name || 'date'}`} onClick={() => put({ dates: x.dates.filter((_, k) => k !== i) })}><Trash2 size={16} /></Btn>
              </div>
              {bad && <span className="cp-hint bad" role="alert">{bad}</span>}
              {again && <div><Btn small as="soft" onClick={() => putDate(i, { on: again })}><Check size={15} />Done, next due {full(again)}</Btn></div>}
            </div>
          )
        })}
        {x.dates.length < 12 && <div className="cp-chips">
          {[...USUAL[x.kind].filter((n) => !x.dates.some((d) => d.name === n)), 'Other'].map((n) => <Chip key={n} press={() => put({ dates: [...x.dates, { name: n === 'Other' ? '' : n, on: '' }] })}><Plus size={15} />{n}</Chip>)}
        </div>}
      </div>
      <Area label="Note" optional rows={2} value={x.note} set={(note) => put({ note })} />
      {was && <Toggle on={x.retired} set={(retired) => put({ retired })}>Retired from use</Toggle>}
      {was && <Btn as="bad" onClick={() => (close(), dropLater('kit', [was.id], 'Item deleted'))}><Trash2 size={16} />Delete item</Btn>}
    </Sheet>
  )
}
