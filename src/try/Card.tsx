// The two pages of the card company's, made up, for whoever the creator is being: the one where something is paid for, and the one
// where people change their card, see their receipts and stop. There is nowhere on them to put a card in, and nothing is charged:
// they ask only what is to have happened there, so that what the app does about it can be seen.

import { CalendarX, CreditCard, FlaskConical, RotateCcw, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { pounds } from '../account/state'
import { fmtDate, Modal } from '../ui/kit'
import { type AtTheirPage, type TheirPage, type ToPay, useTry } from './state'

const money = (n: number) => pounds(Math.round(n * 100))

const NotReal = ({ children }: { children: ReactNode }) => (
  <div className="issue warn try-not-real">
    <FlaskConical size={17} />
    <span className="grow">{children}</span>
  </div>
)

export function Paying({ pay }: { pay: ToPay }) {
  const out = (paid: boolean) => {
    useTry.setState({ pay: undefined })
    pay.done(paid)
  }
  return (
    <Modal
      title="Paying, made up"
      className="try-own"
      onClose={() => out(false)}
      footer={
        <>
          <button type="button" className="btn" onClick={() => out(false)}>
            Go back without paying
          </button>
          <button type="button" className="btn primary" onClick={() => out(true)}>
            <CreditCard size={16} /> {pay.free ? 'Start' : `Pay ${money(pay.pounds)}`} (made up)
          </button>
        </>
      }
    >
      <div className="col gap12">
        <NotReal>This is where the card company’s own page comes up. There is no card here, and nobody is charged.</NotReal>
        <div>
          <div className="price-big">
            {money(pay.pounds)} {pay.monthly && <small>a month</small>}
          </div>
          <p className="muted">
            {pay.what}
            {!!pay.free && `. The first ${pay.free} days are free, and nothing is paid until then.`}
          </p>
        </div>
      </div>
    </Modal>
  )
}

export function CardCompany({ page }: { page: TheirPage }) {
  const out = (what?: AtTheirPage) => {
    useTry.setState({ card: undefined })
    page.done(what)
  }
  const until = page.until && fmtDate(page.until)
  const ways: { what: AtTheirPage; icon: ReactNode; name: string; say: string }[] = [
    ...(page.refused ? [{ what: 'paid' as const, icon: <CreditCard size={19} />, name: 'They put in another card, and it is paid', say: 'All is well again, and nothing is owing.' }] : []),
    ...(page.ending
      ? [{ what: 'carry on' as const, icon: <RotateCcw size={19} />, name: 'They carry on after all', say: 'It does not stop, and goes on being paid each month.' }]
      : [{ what: 'stop' as const, icon: <CalendarX size={19} />, name: 'They stop it', say: until ? `It is paid up to ${until}, and they keep everything until then.` : 'They keep everything until the end of what is paid for.' }]),
    { what: 'stopped', icon: <CalendarX size={19} />, name: 'The day has come, and it has stopped', say: 'As it will be for them once what they have paid for has run out.' },
    ...(page.refused ? [] : [{ what: 'refused' as const, icon: <TriangleAlert size={19} />, name: 'The next payment is refused', say: 'Their bank says no when it is asked for.' }]),
  ]
  return (
    <Modal
      title="Card and receipts, made up"
      className="try-own"
      onClose={() => out()}
      footer={
        <button type="button" className="btn" onClick={() => out()}>
          Go back with nothing changed
        </button>
      }
    >
      <div className="col gap12">
        <NotReal>This is where the card company’s own page comes up, with their card and their receipts on it. Press what is to have happened there.</NotReal>
        <p className="small muted">
          {page.what}, {money(page.pounds)} a month.{until && ` ${page.ending ? 'It stops after' : 'Paid up to'} ${until}.`}
          {page.refused && ' The last payment was refused.'}
        </p>
        <div className="go-list">
          {ways.map((w) => (
            <button key={w.what} type="button" className="go-item try-way" onClick={() => out(w.what)}>
              {w.icon}
              <span className="grow">
                {w.name}
                <span className="small muted">{w.say}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}
