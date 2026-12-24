// What a customer sees of the quotes and invoices sent to them: to open, to keep, and to say yes or no to.
// They are there whether or not they pay for a membership.

import { Check, Eye, FileText, ReceiptText, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fmtDate } from '../ui/kit'
import { showPdf } from '../ui/pdf'
import { money } from '../model/quote'
import { useStore } from '../model/store'
import { tryTo } from './Account'
import './account.css'
import { answerPaper, lookForPapers, paperPdf, seePaper, usePapers, type PaperSent } from './papers'
import { useAccount } from './state'

export default function MyPapers() {
  const list = usePapers((s) => s.list)
  const synced = useAccount((s) => s.synced)
  const [busy, setBusy] = useState('')
  useEffect(() => void lookForPapers(), [synced])
  // come back to after a while: there may be another by now
  useEffect(() => {
    const back = () => document.visibilityState === 'visible' && void lookForPapers()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  if (!list?.length) return null
  const today = new Date().toISOString().slice(0, 10)
  const look = async (x: PaperSent) => {
    setBusy(x.id)
    await tryTo(async () => {
      const name = `${x.kind === 'invoice' ? 'Invoice' : 'Quote'} ${x.number}`.trim()
      showPdf({ blob: await paperPdf(x), name: `${name.replace(/[^\w-]+/g, '-')}.pdf`, title: `${name} — ${x.title}` })
      await seePaper(x)
    })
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
    <div className="col gap12" data-tour="my-papers">
      <h2>Quotes and invoices</h2>
      {list.map((x) => {
        const past = !!x.until && x.until < today
        return (
          <div key={x.id} className="card who" data-sent={x.id}>
            <div className="who-line">
              <span className="proj-ico">{x.kind === 'invoice' ? <ReceiptText size={18} /> : <FileText size={18} />}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="bold ellipsis">{x.title}</div>
                <div className="small muted">
                  {x.kind === 'invoice' ? 'Invoice' : 'Quote'} {x.number} from {x.by_name || 'your electrician'}, {fmtDate(x.sent_at)}
                </div>
              </div>
              <b style={{ fontSize: 17 }}>{money(x.total_pence / 100)}</b>
            </div>
            <div className="small muted">
              {x.kind === 'invoice' ? (x.paid ? 'Paid, thank you.' : x.until ? `To be paid by ${fmtDate(x.until)}. How to pay is on the invoice.` : 'How to pay is on the invoice.') : x.answer === 'yes' ? `You accepted it on ${fmtDate(x.answered_at!)}.` : x.answer === 'no' ? `You said no to it on ${fmtDate(x.answered_at!)}.` : x.until ? (past ? `It stood until ${fmtDate(x.until)}. Ask if it still does.` : `It stands until ${fmtDate(x.until)}.`) : ''}
            </div>
            <div className="acts">
              <button className="btn primary" disabled={busy === x.id} onClick={() => void look(x)}>
                <Eye size={16} /> {busy === x.id ? 'One moment…' : 'Look at it'}
              </button>
              {x.kind === 'quote' && !x.answer && (
                <>
                  <button className="btn" disabled={busy === x.id} onClick={() => void say(x, 'yes')}>
                    <Check size={16} /> Accept it
                  </button>
                  <button className="btn ghost" disabled={busy === x.id} onClick={() => void say(x, 'no')}>
                    <X size={16} /> No thanks
                  </button>
                </>
              )}
              {x.kind === 'quote' && x.answer && (
                <button className="btn ghost" disabled={busy === x.id} onClick={() => void say(x, null)}>
                  Change my answer
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
