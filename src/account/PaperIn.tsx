// On a quote or an invoice: whose account it is in, whether they have opened it, and what they said.

import { CloudCheck, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PaperAt } from '../features/papers'
import { useProject } from '../model/store'
import { confirmDialog, fmtDate } from '../ui/kit'
import { tryTo } from './Account'
import './account.css'
import { tidy } from './contacts'
import { lookForPapers, sentFor, takeBackPaper, usePapers } from './papers'

export default function PaperIn({ at }: { at: PaperAt }) {
  const p = useProject()
  const list = usePapers((s) => s.list)
  const [busy, setBusy] = useState(false)
  useEffect(() => void lookForPapers(), [])
  const mine = sentFor(list, p, at.paper, at.kind)
  if (!mine.length) return null
  return (
    <div className="col gap8">
      {mine.map((x) => (
        <div key={x.id} className="who-line" style={{ flexWrap: 'wrap' }}>
          <CloudCheck size={17} color="var(--ok)" />
          <div className="small" style={{ flex: '1 1 0', minWidth: 170 }}>
            In {(tidy(p.client.email) === x.customer_email && p.client.name.trim()) || x.customer_email}’s account since {fmtDate(x.sent_at)}.{' '}
            {x.answer ? <b>{x.answer === 'yes' ? 'They accepted it' : 'They said no'} on {fmtDate(x.answered_at!)}.</b> : x.seen_at ? `They opened it on ${fmtDate(x.seen_at)}.` : 'They have not opened it yet.'}
          </div>
          <button
            className="btn sm ghost"
            disabled={busy}
            onClick={async () => {
              if (!(await confirmDialog('Take it back?', 'It goes from their account. It stays here, and you can send it again.', 'Take it back'))) return
              setBusy(true)
              await tryTo(() => takeBackPaper(x), 'Taken back.')
              setBusy(false)
            }}
          >
            <Trash2 size={15} /> Take it back
          </button>
        </div>
      ))}
    </div>
  )
}
