// Letting Claude read what people have said about the app, and say how far each has got, so that the creator does not
// have to copy it across. It is done with a key that opens that and nothing else (supabase/functions/_shared/feedback.ts), and is off until it is
// switched on here.

import { Copy, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { copyWords } from '../ui/copy'
import { confirmDialog, Modal, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { db } from './api'
import { SERVER } from './config'

interface Standing {
  on: boolean
  made_at?: string
  used_at?: string | null
}
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const ask = async (fn: string) => {
  const { data, error } = await db.rpc(fn)
  if (error) throw new Error(error.message)
  return data as unknown
}

export function FeedbackKey() {
  const [at, setAt] = useState<Standing>()
  const [key, setKey] = useState<string>()
  const [busy, setBusy] = useState(false)
  // where the account system is from before there was one of these, it says nothing, and there is nothing to switch
  const look = useCallback(() => ask('feedback_key_state').then((x) => setAt((x as Standing | null) ?? undefined)).catch(() => undefined), [])
  useEffect(() => void look(), [look])
  if (!at) return null

  const doIt = async (fn: () => Promise<unknown>, done?: string) => {
    if (busy) return
    setBusy(true)
    await tryTo(fn, done)
    await look()
    setBusy(false)
  }
  const make = () => doIt(async () => setKey((await ask('make_feedback_key')) as string))
  const stop = async () => (await confirmDialog('Stop Claude reading the feedback?', 'It stops at once. If you switch it on again there is a new key to give it.', 'Switch it off')) && (await doIt(() => ask('stop_feedback_key'), 'Off. Claude cannot see the feedback now.'))
  const again = async () => (await confirmDialog('Make a new key?', 'The one that Claude has now stops working, and you give it this one instead.', 'New key', false)) && (await make())
  const address = new URL(SERVER.url).host

  return (
    <div className="row wrap" style={{ gap: '4px 14px' }} data-tour="feedback-key">
      <Toggle label="Let Claude read and mark the feedback" checked={at.on} onChange={(on) => void (on ? make() : stop())} />
      {at.on && (
        <>
          <span className="tiny muted">{at.used_at ? `Last read ${when(at.used_at)}` : 'Not read yet'}</span>
          <button className="btn sm ghost" disabled={busy} onClick={() => void again()}>
            <RefreshCw size={14} /> New key
          </button>
        </>
      )}
      {key && (
        <Modal
          title="Give these to Claude"
          onClose={() => setKey(undefined)}
          footer={
            <button className="btn primary" onClick={() => setKey(undefined)}>
              I have done both
            </button>
          }
        >
          <div className="col gap16">
            <p className="small muted">Claude can then read what people have said here, see their pictures, and see whether it came from a customer, an engineer or an employee. It can also say how far each has got, such as done, and whoever sent it sees that. It is not given their names or email addresses, cannot change what they said, answer or delete, and cannot see anything else in the app.</p>
            <Give nth={1} what="The address" how="Paste this into the chat. It is not a secret." words={address} />
            <Give nth={2} what="The key" how="Paste this only into the secure box that Claude brings up, never into the chat. It is shown this once: if it is lost, make a new one." words={key} />
          </div>
        </Modal>
      )}
    </div>
  )
}

function Give({ nth, what, how, words }: { nth: number; what: string; how: string; words: string }) {
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="bold">
        {nth}. {what}
      </div>
      <div className="small muted">{how}</div>
      <div className="row" style={{ gap: 10 }}>
        <span className="mono tiny grow" style={{ minWidth: 0, overflowWrap: 'anywhere', userSelect: 'all', WebkitUserSelect: 'all' }}>
          {words}
        </span>
        <button className="btn sm" onClick={() => void copyWords(words, `${what} has been copied.`)} aria-label={`Copy ${what.toLowerCase()}`}>
          <Copy size={15} /> Copy
        </button>
      </div>
    </div>
  )
}
