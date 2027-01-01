// A price of their own, for one customer: regular testing, looking after the place, whatever is agreed.

import { useState } from 'react'
import { addMonths } from '../certs/due'
import { confirmDialog, Field, fmtDate, Modal, Num, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { ask } from './api'
import type { Pack, Test } from './packs'
import type { Person } from './people'
import { pounds, useAccount } from './state'

const months = (years: number | undefined) => (years ? Math.round(years * 12) : undefined)

/** `last`: the last time their place was tested, going by the certificates on their builds: the next is due so long after it. */
export function PackSheet({ who, pack, last, onClose, onDone }: { who: Person; pack?: Pack; last?: Test; onClose: () => void; onDone: () => Promise<void> }) {
  const prices = useAccount((s) => s.prices)
  const [name, setName] = useState(pack?.name ?? 'Testing every 5 years')
  const [covers, setCovers] = useState(pack?.covers ?? '')
  const [price, setPrice] = useState<number>()
  const [includes, setIncludes] = useState(true)
  const [years, setYears] = useState<number | undefined>(pack ? (pack.test_every_months ? pack.test_every_months / 12 : undefined) : 5)
  const [picked, setNext] = useState<string | undefined>(pack ? (pack.next_test ?? '') : undefined)
  const [busy, setBusy] = useState(false)
  // until a day is chosen, it goes by the certificate: what it says, or so long after it
  const from = !pack && picked === undefined ? last : undefined
  const next = picked ?? (last && (last.due ?? (months(years) ? addMonths(last.on, months(years)!) : ''))) ?? ''
  const person = who.name || who.email
  const run = async (body: Record<string, unknown>, done: string) => {
    setBusy(true)
    const ok = await tryTo(() => ask('people', body), done)
    setBusy(false)
    if (!ok) return
    onClose()
    await onDone()
  }
  const save = () =>
    pack
      ? run({ do: 'edit-package', id: pack.id, name, covers, months: months(years), next }, 'Changed.')
      : run({ do: 'package', email: who.email, name, covers, pence: Math.round((price ?? 0) * 100), includes, months: months(years), next }, 'Offered. It shows on their Account page for them to take.')
  const end = async () => {
    const text =
      pack!.status === 'active'
        ? `They stop paying ${pounds(pack!.monthly_pence)} a month for it.${pack!.includes_membership ? ' Their membership was part of it, so that stops too: they are asked if they want to pay the usual price, unless you let them in free.' : ''}`
        : 'It is no longer offered to them.'
    if (await confirmDialog('End this package?', text, 'End it')) await run({ do: 'end-package', id: pack!.id }, 'The package has ended.')
  }
  return (
    <Modal
      title={pack ? `${person}’s package` : `A package for ${person}`}
      onClose={onClose}
      draft
      footer={
        <>
          {pack && (
            <button className="btn danger" disabled={busy} onClick={() => void end()}>
              End it
            </button>
          )}
          <button className="btn primary" disabled={busy || !name.trim() || (!pack && !price)} onClick={() => void save()}>
            {busy ? 'Saving…' : pack ? 'Save' : 'Offer it to them'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        {pack && (
          <>
            <div className="price-big">
              {pounds(pack.monthly_pence)} <small>a month{pack.includes_membership ? ', with their membership in it' : ', on top of their membership'}</small>
            </div>
            <p className="small muted">{pack.status === 'offered' ? 'Waiting for them to take it: it shows on their Account page.' : 'They have taken it.'} To change the price, end this one and offer another: they have to say yes to what they pay.</p>
          </>
        )}
        <Text label="What it is called" value={name} onChange={setName} />
        <Text label="What it covers" area rows={3} value={covers} onChange={setCovers} />
        <div className="grid c2">
          {!pack && <Num label="Price a month" unit="£" value={price} min={1} onChange={setPrice} />}
          <Num label="Test every" unit="years" value={years} min={0} onChange={setYears} />
          <Field label="Next test due" hint={from ? `They were last tested on ${fmtDate(from.on)}: ${from.job.meta.name || 'one of their builds'}.` : undefined}>
            <input type="date" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
        </div>
        {!pack && <Toggle label={`Their usual ${prices ? `${pounds(prices.customer)} a month` : 'membership'} is included in this price`} checked={includes} onChange={setIncludes} />}
      </div>
    </Modal>
  )
}
