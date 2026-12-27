// What a customer sees of the quotes and invoices sent to them: to open, to keep, and to say yes or no to.
// They are there whether or not they pay for a membership.

import { Box, Check, Eye, HandHelping, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { money } from '../model/quote'
import { today } from '../model/ops'
import { useStore } from '../model/store'
import { Some } from '../ui/Arrange'
import { PaperIcon } from '../ui/Kind'
import { fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { answerPaper, lookAt, lookForPapers, usePapers, type PaperSent } from './papers'
import { buildFor, seeOffer } from './proposing'
import { askFor } from './requests'
import { useAccount } from './state'

/** It is still waiting for the customer: to be answered, or to be paid. */
const waiting = (x: PaperSent, now: string): boolean => (x.kind === 'invoice' ? !x.paid : !x.answer && (!x.until || x.until >= now))

/** Where it has got to, for whoever it was sent to. */
function where(x: PaperSent, now: string): { words: string; late?: boolean } {
  const past = !!x.until && x.until < now
  if (x.kind === 'quote') {
    if (x.answer === 'yes') return { words: `You accepted it on ${fmtDate(x.answered_at!)}.` }
    if (x.answer === 'no') return { words: `You said no to it on ${fmtDate(x.answered_at!)}.` }
    return { words: !x.until ? '' : past ? `The price stood until ${fmtDate(x.until)}.` : `The price stands until ${fmtDate(x.until)}.` }
  }
  if (x.paid) return { words: 'Paid, thank you.' }
  const some = x.paid_pence ? `${money(x.paid_pence / 100)} of ${money(x.total_pence / 100)} has been paid. ` : ''
  return { words: `${some}${x.until ? `${past ? 'It was to be paid by' : 'To be paid by'} ${fmtDate(x.until)}. ` : ''}How to pay is on the invoice.`, late: past }
}

/** `only`: the ones waiting for them, or all the others. With neither, every one, the ones waiting first. */
export default function MyPapers({ only }: { only?: 'waiting' | 'rest' }) {
  const list = usePapers((s) => s.list)
  const synced = useAccount((s) => s.synced)
  const builds = useStore((s) => s.index)
  const [busy, setBusy] = useState('')
  useEffect(() => void lookForPapers(), [synced])
  // come back to after a while: there may be another by now
  useEffect(() => {
    if (only === 'rest') return
    const back = () => document.visibilityState === 'visible' && void lookForPapers()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [only])
  const now = today()
  const open = list?.filter((x) => waiting(x, now)) ?? []
  const rest = list?.filter((x) => !waiting(x, now)) ?? []
  const shown = only === 'waiting' ? open : only === 'rest' ? rest : [...open, ...rest]
  if (!shown.length) return null
  const look = async (x: PaperSent) => {
    setBusy(x.id)
    await tryTo(() => lookAt(x))
    setBusy('')
  }
  const say = async (x: PaperSent, said: 'yes' | 'no' | null) => {
    setBusy(x.id)
    const was = x.answer
    const ok = await tryTo(() => answerPaper(x, said))
    setBusy('')
    if (ok) useStore.getState().toastWith(said === 'yes' ? `Accepted. ${x.by_name || 'Your electrician'} will see that.` : said === 'no' ? 'You have said no to it.' : 'Your answer is taken back.', { label: 'Undo', run: () => void tryTo(() => answerPaper(x, was)) })
  }
  return (
    <div className="col gap12" data-tour={only === 'rest' ? 'my-papers-rest' : 'my-papers'}>
      <h2>{only === 'waiting' ? 'Waiting for you' : 'Quotes and invoices'}</h2>
      <Some rows={shown} first={only === 'waiting' ? 20 : 4}>
        {(rows) =>
          rows.map((x) => {
            const { words, late } = where(x, now)
            const build = x.answer === 'no' ? undefined : buildFor(x, builds)
            const old = x.kind === 'quote' && !x.answer && !waiting(x, now)
            return (
              <div key={x.id} className="card who" data-sent={x.id}>
                <div className="who-line">
                  <PaperIcon kind={x.kind} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="bold two-lines">{x.title}</div>
                    <div className="small muted">
                      {x.kind === 'invoice' ? 'Invoice' : 'Quote'} {x.number} from {x.by_name || 'your electrician'}, {fmtDate(x.sent_at)}
                    </div>
                  </div>
                  <b className="my-sum">
                    {money((x.kind === 'invoice' && !x.paid ? x.total_pence - (x.paid_pence ?? 0) : x.total_pence) / 100)}
                    {x.kind === 'invoice' && !x.paid && !!x.paid_pence && <span className="tiny muted">left to pay</span>}
                  </b>
                </div>
                {words && <div className={`small ${late ? 'due-late' : 'muted'}`}>{words}</div>}
                <div className="acts">
                  <button className={`btn ${waiting(x, now) ? 'primary' : ''}`} disabled={busy === x.id} onClick={() => void look(x)}>
                    <Eye size={16} /> {busy === x.id ? 'One moment…' : 'Look at it'}
                  </button>
                  {build && (
                    <button className="btn" onClick={() => void tryTo(() => seeOffer(build.id, x))} title="Where it would all go, on your build" data-tour="offer-3d">
                      <Box size={16} /> See it in 3D
                    </button>
                  )}
                  {x.kind === 'quote' && !x.answer && !old && (
                    <>
                      <button className="btn" disabled={busy === x.id} onClick={() => void say(x, 'yes')}>
                        <Check size={16} /> Accept it
                      </button>
                      <button className="btn ghost" disabled={busy === x.id} onClick={() => void say(x, 'no')}>
                        <X size={16} /> No thanks
                      </button>
                    </>
                  )}
                  {old && (
                    <button className="btn" onClick={() => askFor({ kind: 'work', firm: x.firm_id, title: `Does quote ${x.number} still stand?`, details: x.title })}>
                      <HandHelping size={16} /> Ask if it still stands
                    </button>
                  )}
                  {x.kind === 'quote' && x.answer && (
                    <button className="btn ghost" disabled={busy === x.id} onClick={() => void say(x, null)}>
                      Change my answer
                    </button>
                  )}
                </div>
              </div>
            )
          })
        }
      </Some>
    </div>
  )
}
