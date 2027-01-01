// The day that somebody is to come. The customer says which would suit them; the electrician says yes to one of those, or
// offers others for the customer to choose from; and either of them can have it changed afterwards.

import { CalendarCheck, CalendarDays } from 'lucide-react'
import { useState } from 'react'
import { bookIn, run } from '../features/jobs'
import { bookedWord, dayWord } from '../model/dates'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import { readSuits, sameSuit, stillToCome, type Suit, suitsWord, suitTitle, suitWord } from '../model/suits'
import { DayPick } from '../ui/DayPick'
import { confirmDialog, Modal, Seg, Text, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { answerIt, chooseDay, jobOf, moveIt, otherDays, type Request, toChoose, useElectricians } from './requests'
import { useBusy } from './busy'
import { useAccount } from './state'

const on = (s: Suit) => (/^to/.test(dayWord(s.day, today())) ? suitWord(s, today()) : `on ${suitWord(s, today())}`)
const upper = (x: string) => x.replace(/^./, (c) => c.toUpperCase())

/** The days they would like, and what has been offered them, in words. */
export function DaysSaid({ r, ours }: { r: Request; ours?: boolean }) {
  const now = today()
  const [days, offers] = [readSuits(r.days), readSuits(r.offers)]
  const over = r.status === 'declined' || !!r.done_at
  // once a day has been agreed, the ones there were to choose from are of no interest
  const open = !over && (!r.day || !!r.move_at || offers.length > 0)
  if (!open || (!days.length && !offers.length && !r.picked_at)) return r.half && r.day && !over ? <div className="small">{upper(suitWord({ day: r.day, half: r.half }, now))}.</div> : null
  return (
    <div className="col small" style={{ gap: 2 }}>
      {r.day && (
        <div>
          {ours ? 'Booked in' : 'They are coming'} {on({ day: r.day, half: r.half ?? '' })}, until another day is agreed.
        </div>
      )}
      {days.length > 0 && (
        <div>
          <b>{ours ? 'They would like' : 'You asked for'}:</b> {suitsWord(days, now)}
        </div>
      )}
      {ours && offers.length > 0 && (
        <div>
          <b>You offered:</b> {suitsWord(offers, now)}
        </div>
      )}
    </div>
  )
}

/** Who it is with, by the name that the customer knows them by. */
export function useWho(r: Request): string {
  const build = useStore((s) => s.index.find((m) => m.id === r.copy_id)?.sharedBy)
  const asked = useElectricians((s) => s.list?.find((x) => x.id === r.firm_id)?.name)
  return asked || build || 'your electrician'
}

/** The days they have been offered, one of which they choose. */
export function Choose({ r, by, onOther }: { r: Request; by: string; onOther: () => void }) {
  const now = today()
  const [busy, setBusy] = useState(false)
  if (!toChoose(r)) return null
  const offers = readSuits(r.offers)
  const good = stillToCome(offers, now)
  const take = async (s: Suit) => {
    if (!(await confirmDialog(`${suitTitle(s, now)}?`, `${upper(by)} will be told that this is the day.`, 'Yes, that suits me', false))) return
    setBusy(true)
    await tryTo(() => chooseDay(r, s), `That is agreed: ${suitWord(s, now)}.`)
    setBusy(false)
  }
  return (
    <div className="offered" data-tour="choose-day">
      <div className="small bold">{good.length ? `${upper(by)} can come on ${good.length > 1 ? 'any of these days. Choose one' : 'this day'}:` : 'The days they offered have gone by. Say which would suit you now.'}</div>
      {good.map((s) => (
        <button key={s.day + s.half} className="btn" disabled={busy} onClick={() => void take(s)} data-offer={s.day}>
          <CalendarCheck size={16} /> {suitTitle(s, now)}
        </button>
      ))}
      <button className="btn ghost sm" disabled={busy} onClick={onOther}>
        {good.length > 1 ? 'None of these suit me' : good.length ? 'That does not suit me' : 'Choose other days'}
      </button>
    </div>
  )
}

/** A customer says which other days would do. */
export function OtherDays({ r, by, onClose }: { r: Request; by: string; onClose: () => void }) {
  const [days, setDays] = useState<Suit[]>([])
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    const ok = await tryTo(() => otherDays(r, days, words.trim()), r.day ? `Sent. It stays ${on({ day: r.day, half: r.half ?? '' })} until ${by} has answered.` : `Sent. ${upper(by)} will see which days suit you.`)
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Modal
      title={r.day ? 'Ask for another day' : 'Which days would suit you?'}
      onClose={onClose}
      draft
      dirty={days.length > 0}
      footer={
        <button className="btn primary" disabled={busy || (!days.length && !words.trim())} onClick={() => void send()} data-tour="other-days-send">
          {busy ? 'Sending…' : 'Send'}
        </button>
      }
    >
      <div className="col gap12">
        <DayPick label="Tap the days that would suit you, the best one first" ranked value={days} onChange={setDays} />
        <Text label="Anything to tell them (optional)" area rows={2} value={words} onChange={setWords} />
      </div>
    </Modal>
  )
}

/** Say yes to a day that they asked for. */
export async function sayYes(r: Request, s: Suit, name: string): Promise<void> {
  const was = { day: r.day, half: r.half }
  if (!(await tryTo(() => moveIt(r, { day: s.day, half: s.half })))) return
  useStore.getState().toastWith(`${name} will see that you are coming ${on(s)}.`, { label: 'Undo', run: () => void tryTo(() => (was.day ? moveIt(r, { day: was.day, half: was.half ?? '' }) : answerIt(r, 'sent'))) })
}

/** The electrician sets the day, or offers a choice of them. */
export function DaysFor({ r, name, start, onClose }: { r: Request; name: string; start: 'one' | 'some'; onClose: () => void }) {
  const mine = useAccount((s) => s.me?.firm?.id)
  const job = useStore((s) => jobOf(r, s.index, mine))
  const now = today()
  const [how, setHow] = useState(start)
  const [one, setOne] = useState<Suit[]>(r.day ? [{ day: r.day, half: r.half ?? '' }] : [])
  const [some, setSome] = useState<Suit[]>(() => stillToCome(readSuits(r.offers), now))
  const [words, setWords] = useState(r.answer)
  // it goes by the day that is agreed unless it is booked in for one of its own
  const own = job?.booked && job.booked.day !== r.day && job.booked.day >= now ? job.booked : undefined
  const [move, setMove] = useState(true)
  const [busy, setBusy] = useState(false)
  const busyOn = useBusy(r)
  const asked = stillToCome(readSuits(r.days), now)
  const [value, setValue] = how === 'one' ? [one, setOne] : [some, setSome]
  const send = async (to: Suit | null) => {
    setBusy(true)
    const ok = await tryTo(
      () => moveIt(r, how === 'some' ? { offers: some, words: words.trim() } : { day: to?.day ?? null, half: to?.half ?? '', words: words.trim() }),
      how === 'some' ? `${name} can choose from ${some.length > 1 ? 'those days' : 'that day'} in the app.` : to ? `${name} will see that you are coming ${on(to)}.` : 'The day is taken off.',
    )
    setBusy(false)
    if (!ok) return
    onClose()
    if (how === 'one' && to && job && own && move) run(bookIn(job, { ...own, day: to.day }))
  }
  const chosen = one[0]
  const same = chosen && r.day && sameSuit(chosen, { day: r.day, half: r.half ?? '' })
  return (
    <Modal
      title="When can you come?"
      onClose={onClose}
      footer={
        <>
          {how === 'one' && r.day && (
            <button className="btn ghost" disabled={busy} onClick={() => void send(null)}>
              No day yet
            </button>
          )}
          <button className="btn primary" disabled={busy || !value.length} onClick={() => void send(chosen ?? null)} data-tour="days-send">
            {busy ? 'Sending…' : how === 'some' ? (some.length > 1 ? 'Offer these days' : 'Offer this day') : same ? 'Save' : 'Tell them'}
          </button>
        </>
      }
    >
      <div className="col gap12">
        <Seg
          value={how}
          onChange={setHow}
          options={[
            { value: 'one', label: 'Set the day' },
            { value: 'some', label: 'Offer a choice' },
          ]}
        />
        <DayPick key={how} label={how === 'one' ? 'The day you are coming' : 'Tap each day you could do. They choose one of them'} most={how === 'one' ? 1 : 8} value={value} onChange={setValue} busy={busyOn} asked={asked} />
        {asked.length > 0 && (
          <p className="small muted">
            <CalendarDays size={14} /> They would like {suitsWord(asked, now)}.
          </p>
        )}
        <Text label="Anything to tell them (optional)" area rows={2} placeholder={how === 'one' ? 'e.g. Between 8 and 10 in the morning' : 'e.g. We are on another job until then'} value={words} onChange={setWords} />
        {how === 'one' && job && own && <Toggle label={`${job.name || 'The build'} is booked in for ${bookedWord(own, now)}. Book it in for this day instead`} checked={move} onChange={setMove} />}
      </div>
    </Modal>
  )
}
