// What was done here and has not reached the account yet. Once it has waited for a minute it is said on every page of a phone and
// beside the menu of a computer, whether there is a signal or not, with what it is and a way to try again.

import { CloudOff, CloudUpload, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { upTo, useCp, wake } from '../data/store'
import { type ToGo, toGo } from '../data/waiting'
import { dayOf, near, saying, timeOf } from '../model/when'
import { Btn, Card, cls, Item, Note, Sheet } from './kit'
import { close, open } from './nav'

const LATE = 60_000

function useToGo(): ToGo {
  const queue = useCp((s) => s.queue)
  return useMemo(() => toGo(queue), [queue])
}
/** Until it has waited for a minute it is on its way, and nothing to trouble anybody with. */
function useLate(): ToGo | undefined {
  const w = useToGo()
  const [, look] = useState(0)
  const left = w.since ? LATE - (Date.now() - Date.parse(w.since)) : 0
  const late = w.n > 0 && left <= 0
  useEffect(() => {
    if (!w.n || late) return
    const t = setTimeout(() => look((n) => n + 1), left + 50)
    return () => clearTimeout(t)
  }, [w, late])
  return late ? w : undefined
}

/** What there is still to go, and why it has not gone. */
function ToUpload() {
  const w = useToGo()
  const busy = useCp((s) => s.busy)
  // until something has got through it is not known that anything will
  const going = useCp((s) => s.busy && s.online) && navigator.onLine
  return (
    <Sheet mid title="To upload" foot={w.n && !going ? <Btn as="lead" big busy={busy} onClick={wake}><RotateCw size={17} />Try again now</Btn> : <Btn as="lead" big onClick={close}>Done</Btn>}>
      {w.n ? (
        <>
          <Note as="info">{going ? 'Uploading now. If you close the app before it has finished, the rest uploads the next time you open it.' : `${navigator.onLine ? 'The connection is poor, or the account is not answering.' : 'This device has no connection.'} Everything here is saved on this device. It uploads by itself when the app is open and has a connection.`}</Note>
          <dl className="cp-dl">
            {w.photos > 0 && <><dt>Photos</dt><dd>{w.photos}</dd></>}
            {w.papers > 0 && <><dt>Documents</dt><dd>{w.papers}</dd></>}
            {w.changes > 0 && <><dt>{w.photos + w.papers > 0 ? 'Other changes' : 'Changes'}</dt><dd>{w.changes}</dd></>}
            {w.since && <><dt>Waiting since</dt><dd>{near(dayOf(w.since))} {timeOf(w.since)}</dd></>}
          </dl>
        </>
      ) : (
        <Note as="good">Everything has been uploaded.</Note>
      )}
    </Sheet>
  )
}

/** Beside the bell on a phone. `tight`: there is a way back and a longer name in the bar as well. */
export function UpTop({ tight }: { tight?: boolean }) {
  const w = useLate()
  if (!w) return null
  return (
    <button type="button" className={cls('cp-to-go', tight && 'tight')} aria-label={`${w.n} to upload`} title={`${w.n} to upload`} onClick={() => open(<ToUpload />)}>
      <CloudUpload size={17} />
      <span>
        <b>{w.n}</b> <i>to upload</i>
      </span>
    </button>
  )
}

/** The same in the menu of a computer, and on the More page of a phone, which say as well when there is no connection. */
export function UpLine({ rail }: { rail?: boolean }) {
  const online = useCp((s) => s.online)
  const late = useLate()
  const all = useToGo()
  const w = online ? late : all
  if (online && !w) return null
  const at = online ? undefined : upTo()
  const name = w?.n ? `${w.n} to upload` : 'Offline'
  const under = [w?.n && !online ? 'Offline' : '', at ? `Last updated ${saying(dayOf(at))} ${timeOf(at)}` : ''].filter(Boolean).join('. ')
  const see = w?.n ? () => open(<ToUpload />) : undefined
  const Icon = online ? CloudUpload : CloudOff
  if (!rail)
    return (
      <Card className="none">
        <Item press={see}>
          <Icon size={18} className="cp-3" />
          <span className="cp-grow">
            <span className="cp-b" style={{ display: 'block' }}>{name}</span>
            {under && <span className="cp-2 cp-sm">{under}</span>}
          </span>
        </Item>
      </Card>
    )
  return (
    <nav className="cp-nav cp-rail-up" aria-label="Uploads">
      <button type="button" disabled={!see} onClick={see} title={under || undefined}>
        <Icon size={17} strokeWidth={1.9} />
        {name}
      </button>
    </nav>
  )
}
