// Equipment lists: what somebody has been handed, which they sign for. The creator makes the list and can change
// it whenever they like. One that has been signed stays as it was, and changing it makes a new one to be signed.

import { Check, ClipboardCheck, FileText, MessageCircleQuestion, Package, PackagePlus, Pencil, Plus, Signature, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { addFile } from '../data/files'
import { equipmentPdf } from '../data/handedpdf'
import { newId } from '../data/rules'
import { add, change, choicesNow, del, set, useCp, useMe, useNewest, useRow, useRows, useTeam } from '../data/store'
import { ITEM_STATE, KIT_KIND } from '../model/choices'
import { count, fromKit, HANDED, handedOf, held, missing, moves, startFrom } from '../model/handed'
import { matches } from '../model/jobs'
import type { HandedItem, Handover, ID, ItemState } from '../model/types'
import { dayOf, full, timeOf, today } from '../model/when'
import { Tag } from '../ui/brand'
import { Area, Btn, Card, Chip, Empty, Face, Field, firstName, Group, Item, Name, Named, Note, Pill, Search, Sheet, Stepper, sure, Text } from '../ui/kit'
import { close, go, oops, open, say, useShut } from '../ui/nav'
import { readPdf, Shot, Sign } from '../ui/photos'

const State = ({ of }: { of: keyof typeof HANDED }) => <Pill look={HANDED[of].look}>{HANDED[of].name}</Pill>

/** Everything on a list, one under the other. */
function Items({ items, press }: { items: HandedItem[]; press?: (i: HandedItem) => void }) {
  return (
    <div className="cp-list">
      {items.map((i) => (
        <Item key={i.id} press={press && (() => press(i))}>
          <Package size={18} />
          <span className="cp-grow">
            <span className="cp-row tight wrap"><b className="cp-b">{i.name}</b>{i.ident && <Tag>{i.ident}</Tag>}</span>
            <span className="cp-2 cp-sm" style={{ display: 'block' }}>{[`Quantity ${i.qty}`, `condition: ${ITEM_STATE[i.state].toLowerCase()}`, i.given_on && `issued ${full(i.given_on)}`].filter(Boolean).join(', ')}</span>
            {i.note && <span className="cp-2 cp-sm" style={{ display: 'block' }}>{i.note}</span>}
          </span>
          {i.back_on && <Pill>Returned {full(i.back_on)}</Pill>}
        </Item>
      ))}
    </div>
  )
}
const pdf = (h: Handover) => void equipmentPdf(h).then(({ blob, name }) => readPdf(blob, name, 'Equipment list'), oops)

/** Who signed it and when, with what they drew. */
function Signed({ h }: { h: Handover }) {
  const f = useRow('files', h.sign_id)
  return (
    <div className="cp-signed">
      {f && <Shot f={f} />}
      <div>
        <b className="cp-b">{h.signed_name}</b>
        <p className="cp-2 cp-sm">Signed {full(dayOf(h.signed_at!))}, {timeOf(h.signed_at!)}{h.signed_by && h.signed_by !== h.staff_id && <>, in person with <Name who={h.signed_by} me={false} /></>}</p>
      </div>
    </div>
  )
}

/** The list for one person, for them or for the creator. */
export function HandedList({ who }: { who: ID }) {
  const me = useMe()
  const all = useCp((s) => s.all)
  const ready = useNewest()
  const s = all.staff[who]
  if (!ready || !s) return null
  const is = handedOf(all, who)
  const h = is.now ?? is.signed[0]
  const mine = who === me.id && !me.boss
  const older = is.now ? is.signed : is.signed.slice(1)
  const off = me.boss ? missing(all, who, startFrom(is)) : []
  if (!h)
    return mine ? null : (
      <Card className="none" title="Equipment list">
        <Empty icon={<ClipboardCheck />} title="No equipment list" more={<Btn as="lead" onClick={() => open(<HandedForm who={who} />)}>Create equipment list</Btn>}>List everything that {firstName(s)} has been given. They check it and sign for it, and you both keep a copy.</Empty>
      </Card>
    )
  return (
    <>
      {is.state === 'query' && <Note as="bad" more={me.boss && <Btn small onClick={() => open(<HandedForm who={who} />)}>Edit list</Btn>}><b className="cp-b">{mine ? 'You have raised a query' : `${firstName(s)} has raised a query`}</b><div>{h.query}</div></Note>}
      {mine && is.state === 'waiting' && <Note as="info"><b className="cp-b">Check this list and sign for it</b><div className="cp-sm">If something is missing or wrong, raise a query instead of signing.</div></Note>}
      {off.length > 0 && <Note as="info" more={<Btn small onClick={() => open(<HandedForm who={who} more={off.map((k) => k.id)} />)}>Add to list</Btn>}>{off.length === 1 ? `${off[0].name} is assigned to ${firstName(s)} but is not on this list.` : `${off.length} items are assigned to ${firstName(s)} but are not on this list.`}</Note>}
      <Card className="none" title={<>Equipment list <State of={is.state} /></>} more={me.boss && <Btn small onClick={() => open(<HandedForm who={who} />)}><Pencil size={16} />Edit list</Btn>}>
        {h.items.length ? <Items items={h.items} /> : <Empty title="Nothing on this list" />}
        <div className="cp-col cp-handed-foot">
          {h.words && <p className="cp-2 cp-sm cp-words">{h.words}</p>}
          {h.signed_at && <Signed h={h} />}
          <div className="cp-btns">
            {!h.signed_at && <Btn as={mine ? 'lead' : undefined} onClick={() => open(<SignHanded id={h.id} />)}><Signature size={16} />{mine ? 'Check and sign' : 'Sign in person'}</Btn>}
            {!h.signed_at && mine && <Btn onClick={() => open(<Query h={h} />)}><MessageCircleQuestion size={16} />{h.query ? 'Edit query' : 'Raise a query'}</Btn>}
            <Btn onClick={() => pdf(h)}><FileText size={16} />View PDF</Btn>
          </div>
        </div>
      </Card>
      {older.length > 0 && (
        <Card className="none" title="Earlier signed lists">
          <div className="cp-list">
            {older.map((x) => (
              <Item key={x.id} press={() => open(<Sheet title="Signed equipment list" foot={<Btn as="lead" big onClick={() => pdf(x)}><FileText size={17} />View PDF</Btn>}><div className="cp-card none"><Items items={x.items} /></div>{x.words && <p className="cp-2 cp-sm cp-words">{x.words}</p>}<Signed h={x} /></Sheet>)}>
                <ClipboardCheck size={18} />
                <span className="cp-grow"><span className="cp-b" style={{ display: 'block' }}>Signed {full(dayOf(x.signed_at!))}</span><span className="cp-2 cp-sm">{count(held(x).length)}, signed by {x.signed_name}</span></span>
              </Item>
            ))}
          </div>
        </Card>
      )}
    </>
  )
}

/** For everybody, one line each, for the creator. */
export function Lists() {
  const all = useCp((s) => s.all)
  const team = useTeam().filter((s) => !s.boss)
  if (!team.length) return <Card><Empty icon={<ClipboardCheck />} title="No employees">Add your employees first. You can then list what each of them has been given, for them to sign.</Empty></Card>
  return (
    <Card className="none">
      <div className="cp-list">
        {team.map((s) => {
          const is = handedOf(all, s.id)
          const h = is.now ?? is.signed[0]
          return (
            <Item key={s.id} press={() => (h ? go('person', { id: s.id, tab: 'kit' }) : open(<HandedForm who={s.id} />))}>
              <Face who={s.id} />
              <span className="cp-grow">
                <span className="cp-b" style={{ display: 'block' }}>{s.name}</span>
                <span className="cp-2 cp-sm">{h ? [count(held(h).length), h.query || (h.signed_at ? `signed ${full(dayOf(h.signed_at))}` : is.signed[0] ? `last signed ${full(dayOf(is.signed[0].signed_at!))}` : 'not yet signed')].join(', ') : 'Create a list for them to sign'}</span>
              </span>
              <State of={is.state} />
            </Item>
          )
        })}
      </div>
    </Card>
  )
}

/** Make the list, or change it. */
export function HandedForm({ who, more = [] }: { who: ID; more?: ID[] }) {
  const all = useCp((s) => s.all)
  const s = all.staff[who]
  const [is] = useState(() => handedOf(all, who))
  const [items, setItems] = useState<HandedItem[]>(() => [...startFrom(is), ...(is.now || is.signed.length ? all.kit && more.flatMap((id) => (all.kit[id] ? [fromKit(all.kit[id], newId(), today())] : [])) : missing(all, who, []).map((k) => fromKit(k, newId(), today())))])
  const [words, setWords] = useState(is.now?.words ?? is.signed[0]?.words ?? choicesNow().handed)
  const [wording, setWording] = useState(false)
  const off = missing(all, who, items)
  const put = (i: HandedItem) => setItems((was) => (was.some((x) => x.id === i.id) ? was.map((x) => (x.id === i.id ? i : x)) : [...was, i]))
  const last = is.now ?? is.signed[0]
  const changed = !last || JSON.stringify(items) !== JSON.stringify(startFrom(is)) || words.trim() !== last.words
  const save = () => {
    const row = { items, words: words.trim() }
    const id = is.now?.id ?? add('handovers', { staff_id: who, ...row })
    const back = [is.now ? change('handovers', id, row) : () => del('handovers', id)]
    // the list first: what is on it is not told of a second time
    for (const m of moves(all, who, startFrom(is), items)) back.push(change('kit', m.id, { staff_id: m.staff_id }))
    close()
    // a query is over with once the list has been changed, and could not be put back
    say(`List saved. ${firstName(s)} has been asked to sign it.`, is.now?.query ? undefined : { name: 'Undo', act: () => back.forEach((f) => f()) })
  }
  const drop = () => sure({ title: 'Delete this unsigned list?', children: is.signed.length ? 'The last signed list is kept and becomes the current one again.' : 'Nothing has been signed yet, so no record is kept.', yes: 'Delete', as: 'stop', act: () => (del('handovers', is.now!.id), close(), say('Unsigned list deleted', { name: 'Undo', act: () => add('handovers', is.now!) })) })
  return (
    <Sheet wide title={last ? `Edit equipment list: ${firstName(s)}` : `New equipment list: ${firstName(s)}`} loses={changed && (items.length > 0 || !!last)} foot={<Btn as="lead" big disabled={!items.length || !changed} onClick={save}>Save and request signature</Btn>}>
      {!is.now && is.signed[0] && <Note as="info">The current list was signed on {full(dayOf(is.signed[0].signed_at!))} and is kept as it is. Saving changes here creates a new version for {firstName(s)} to sign.</Note>}
      {is.now?.query && <Note as="bad"><b className="cp-b">Query from {firstName(s)}</b><div>{is.now.query}</div></Note>}
      <Named label={items.length ? `Items (${items.length})` : 'Items'}>
        {items.length > 0 && (
          <ul className="cp-measures edit">
            {items.map((i) => (
              <li key={i.id}>
                <button type="button" className="cp-grow" onClick={() => open(<ItemForm was={i} done={put} />)}>
                  <span className="cp-b">{i.name}{i.qty > 1 && ` × ${i.qty}`}</span>
                  <span className="cp-2 cp-sm">{[i.ident, ITEM_STATE[i.state], i.given_on && `issued ${full(i.given_on)}`, i.note].filter(Boolean).join(' · ')}</span>
                </button>
                {i.back_on && <Pill>Returned</Pill>}
                <Btn small as="plain" icon={i.back_on ? `${i.name} has not been returned` : `Mark ${i.name} as returned`} onClick={() => put({ ...i, back_on: i.back_on ? null : today() })}><Undo2 size={16} /></Btn>
                <Btn small as="plain" icon={`Edit ${i.name}`} onClick={() => open(<ItemForm was={i} done={put} />)}><Pencil size={16} /></Btn>
                <Btn small as="plain" icon={`Remove ${i.name}`} onClick={() => setItems(items.filter((x) => x.id !== i.id))}><Trash2 size={16} /></Btn>
              </li>
            ))}
          </ul>
        )}
        <div className="cp-btns" style={{ marginTop: items.length ? 10 : 0 }}>
          <Btn onClick={() => open(<ItemForm done={put} />)}><Plus size={16} />Add item</Btn>
          <Btn onClick={() => open(<PickKit not={items.map((i) => i.kit_id)} who={who} done={(ids) => setItems([...items, ...ids.map((id) => fromKit(all.kit[id], newId(), today()))])} />)}><PackagePlus size={16} />Choose from your equipment</Btn>
        </div>
        {off.length > 0 && <div className="cp-chips" style={{ marginTop: 10 }}><span className="cp-hint">Assigned to {firstName(s)} and not on this list:</span>{off.map((k) => <Chip key={k.id} press={() => put(fromKit(k, newId(), today()))}><Plus size={15} />{k.name}</Chip>)}</div>}
        <p className="cp-hint" style={{ marginTop: 8 }}>Use the arrow to mark something as returned: it stays on this version with the date, and is left off the next one. Use the bin for anything added by mistake.</p>
      </Named>
      {wording ? <Area label="Declaration" rows={5} value={words} set={(v) => setWords(v.slice(0, 4000))} hint="To change the wording for every new list, go to Settings, Lists." /> : (
        <Named label="Declaration">
          <p className="cp-2 cp-sm cp-words">{words || 'No declaration'}</p>
          <div className="cp-btns" style={{ marginTop: 8 }}><Btn small onClick={() => setWording(true)}><Pencil size={15} />Edit wording</Btn></div>
        </Named>
      )}
      {is.now && <div className="cp-btns"><Btn as="bad" onClick={drop}><Trash2 size={16} />Delete unsigned list</Btn></div>}
    </Sheet>
  )
}
function ItemForm({ was, done }: { was?: HandedItem; done: (i: HandedItem) => void }) {
  const [x, setX] = useState<HandedItem>(was ?? { id: newId(), name: '', ident: '', qty: 1, state: 'good', note: '', given_on: today(), back_on: null, kit_id: null })
  const put = (y: Partial<HandedItem>) => setX((z) => ({ ...z, ...y }))
  return (
    <Sheet mid title={was ? 'Edit item' : 'Add item'} foot={<Btn as="lead" big disabled={!x.name.trim()} onClick={() => (done({ ...x, name: x.name.trim(), ident: x.ident.trim(), note: x.note.trim() }), close())}>{was ? 'Save item' : 'Add to list'}</Btn>}>
      <Text label="Item" value={x.name} set={(name) => put({ name: name.slice(0, 200) })} placeholder="For example, combi drill, two batteries" autoFocus={!was} />
      <div className="cp-two half">
        <Text label="Serial or reg. number" optional value={x.ident} set={(ident) => put({ ident: ident.slice(0, 100) })} />
        <Field label="Quantity">{() => <Stepper label="Quantity" value={x.qty} min={1} max={999} set={(qty) => put({ qty })} />}</Field>
      </div>
      <Group label="Condition">{(Object.keys(ITEM_STATE) as ItemState[]).map((k) => <Chip key={k} on={k === x.state} press={() => put({ state: k })}>{ITEM_STATE[k]}</Chip>)}</Group>
      <div className="cp-two half">
        <Text label="Date issued" type="date" optional value={x.given_on ?? ''} set={(v) => put({ given_on: v || null })} />
        <Text label="Date returned" type="date" optional value={x.back_on ?? ''} set={(v) => put({ back_on: v || null })} />
      </div>
      <Area label="Notes" optional rows={2} value={x.note} set={(note) => put({ note: note.slice(0, 1000) })} placeholder="For example, existing marks, or what is included in the case" />
    </Sheet>
  )
}
/** Some of what is under Vehicles & equipment. */
function PickKit({ not, who, done }: { not: (ID | null)[]; who: ID; done: (ids: ID[]) => void }) {
  const staff = useCp((s) => s.all.staff)
  const [find, setFind] = useState('')
  const [on, setOn] = useState<ID[]>([])
  const some = useRows('kit').filter((k) => !k.retired && !not.includes(k.id) && matches(find, k.name, k.ident, KIT_KIND[k.kind])).sort((a, b) => Number(!!a.staff_id) - Number(!!b.staff_id) || a.name.localeCompare(b.name))
  return (
    <Sheet mid title="Your equipment" foot={<Btn as="lead" big disabled={!on.length} onClick={() => (done(on), close())}>{on.length > 1 ? `Add ${on.length} items` : 'Add item'}</Btn>}>
      <Search value={find} set={setFind} placeholder="Search by name or serial number" />
      {some.length ? (
        <div className="cp-measures">
          {some.map((k) => (
            <button key={k.id} type="button" role="checkbox" aria-checked={on.includes(k.id)} className="cp-check" onClick={() => setOn(on.includes(k.id) ? on.filter((x) => x !== k.id) : [...on, k.id])}>
              <i><Check size={14} strokeWidth={3} /></i>
              <span className="cp-grow"><span className="cp-b">{k.name}</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>{[KIT_KIND[k.kind], k.ident, k.staff_id && k.staff_id !== who ? `currently with ${firstName(staff[k.staff_id])}` : ''].filter(Boolean).join(' · ')}</span></span>
            </button>
          ))}
        </div>
      ) : <Empty icon={<Package />} title={find ? 'No items found' : 'Nothing else to add'}>{!find && 'Vehicles, test instruments and tools that you add under Vehicles & equipment are listed here.'}</Empty>}
    </Sheet>
  )
}

/** Read all of it, and sign. On the creator's own device it is handed over to be signed. */
function SignHanded({ id }: { id: ID }) {
  const me = useMe()
  const h = useRow('handovers', id)
  const s = useCp((x) => x.all.staff[h?.staff_id ?? ''])
  const [rev, setRev] = useState(h?.rev)
  const [name, setName] = useState(s?.name ?? '')
  const [ink, setInk] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false)
  const shut = useShut()
  if (!h || h.signed_at) return <Sheet mid title="Equipment list"><p className="cp-2">{h ? 'This list has been signed.' : 'This list is no longer available.'}</p></Sheet>
  const other = h.rev !== rev
  const save = async () => {
    if (!ink || !name.trim() || busy) return
    setBusy(true)
    try {
      const sign_id = await addFile(new File([ink], 'Signature.png', { type: 'image/png' }), { staff_id: h.staff_id }, 'signature', { caption: name.trim(), for_id: h.id })
      set('handovers', h.id, { sign_id, signed_name: name.trim(), signed_rev: rev })
      shut()
      say(me.boss ? `Signed by ${name.trim()}` : 'Signed. Your manager has been told.')
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  return (
    <Sheet title="Check and sign" foot={other ? <Btn as="lead" big onClick={() => setRev(h.rev)}>I have checked the new list</Btn> : <Btn as="lead" big busy={busy} disabled={!ink || !name.trim()} onClick={() => void save()}><Signature size={17} />Sign for {count(held(h).length)}</Btn>}>
      {me.boss && <Note as="info">Hand this device to {firstName(s)} to check the list and sign it. It is recorded as signed in person.</Note>}
      {other && <Note><b className="cp-b">This list has just been changed</b><div>Check it again before signing.</div></Note>}
      <div className="cp-card none"><Items items={h.items} /></div>
      {h.words && <p className="cp-words">{h.words}</p>}
      {!other && (
        <>
          <Text label="Full name" value={name} set={(v) => setName(v.slice(0, 120))} />
          <Named label="Signature"><Sign got={setInk} /></Named>
        </>
      )}
    </Sheet>
  )
}
function Query({ h }: { h: Handover }) {
  const [text, setText] = useState(h.query)
  const send = (query: string, words: string) => (close(), say(words, { name: 'Undo', act: change('handovers', h.id, { query }) }))
  return (
    <Sheet mid title={h.query ? 'Your query' : 'Raise a query'} foot={<>{h.query && <Btn big onClick={() => send('', 'Query withdrawn')}>Withdraw query</Btn>}<Btn as="lead" big disabled={!text.trim() || text.trim() === h.query} onClick={() => send(text.trim(), 'Your manager has been told')}>{h.query ? 'Update' : 'Send to manager'}</Btn></>}>
      <Area label="What is missing or wrong?" rows={4} value={text} set={(v) => setText(v.slice(0, 2000))} autoFocus placeholder="For example, I was given one battery and not two" />
      <p className="cp-hint">Your manager can correct the list and send it back to you to sign.</p>
    </Sheet>
  )
}

/** A line on their own page that takes them to it. */
export function HandedLink({ who }: { who: ID }) {
  const all = useCp((s) => s.all)
  const is = handedOf(all, who)
  const h = is.now ?? is.signed[0]
  if (!h) return null
  return (
    <Card className="none" title="Equipment list">
      <Item press={() => go('kit')}>
        <ClipboardCheck size={18} />
        <span className="cp-grow"><span className="cp-b" style={{ display: 'block' }}>{count(held(h).length)}</span><span className="cp-2 cp-sm">{h.signed_at ? `Signed ${full(dayOf(h.signed_at))}` : 'Check it and sign it'}</span></span>
        <State of={is.state} />
      </Item>
    </Card>
  )
}
