// What was done here and has not reached the account yet. Once it has waited for a minute it is said on every page of a phone and
// beside the menu of a computer, whether there is a signal or not, with what it is and a way to try again. A note or a photo that the
// account would not have is there as well, until whoever it is from has done with it.

import { CloudAlert, CloudOff, CloudUpload, Copy, Download, RotateCw, Send, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { openFile } from '../data/files'
import { doneWith, type NotAdded, upTo, useCp, wake } from '../data/store'
import { type ToGo, toGo } from '../data/waiting'
import { FILE_KIND } from '../model/choices'
import type { Filed } from '../model/types'
import { dayOf, near, saying, timeOf } from '../model/when'
import { Btn, Card, cls, Item, Note, Sheet, useSome } from './kit'
import { close, oops, open, say } from './nav'
import { HELD, Shot } from './photos'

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

/** One that was refused: the words to copy, or the photo to save. */
function Refused({ x }: { x: NotAdded }) {
  const file = 'path' in x ? ({ caption: '', hidden: false, ...x } as Filed) : undefined
  return (
    <Card as="article">
      <div className="cp-col" style={{ gap: 9 }}>
        <div>
          <div className="cp-b">{x.on ?? (file ? FILE_KIND[file.kind] : 'Note')}</div>
          {x.at && <div className="cp-3 cp-sm">{near(dayOf(x.at))} {timeOf(x.at)}</div>}
        </div>
        {'text' in x ? <p className="cp-words">{x.text}</p> : <div className="cp-shots"><Shot f={file!} /></div>}
        <div className="cp-btns">
          {'text' in x ? (
            <Btn small onClick={() => void navigator.clipboard?.writeText(x.text).then(() => say('Note copied'), () => say('Select the words to copy them.'))}><Copy size={15} />Copy</Btn>
          ) : (
            <Btn small onClick={() => void openFile(x).catch(oops)}>{HELD ? <Send size={15} /> : <Download size={15} />}{HELD ? 'Send or save' : 'Download'}</Btn>
          )}
          <Btn small onClick={() => say('text' in x ? 'Note deleted' : 'File deleted', { name: 'Undo', act: doneWith(x) })}><Trash2 size={15} />Delete</Btn>
        </div>
      </div>
    </Card>
  )
}

/** What there is still to go, and why it has not gone, and what would not. */
export function ToUpload() {
  const w = useToGo()
  const { me, notAdded } = useCp()
  const [refused, more] = useSome(notAdded, 12)
  const busy = useCp((s) => s.busy)
  // until something has got through it is not known that anything will
  const going = useCp((s) => s.busy && s.online) && navigator.onLine
  return (
    <Sheet mid title={notAdded.length && !w.n ? 'Not added' : 'To upload'} foot={w.n && !going ? <Btn as="lead" big busy={busy} onClick={wake}><RotateCw size={17} />Try again now</Btn> : <Btn as="lead" big onClick={close}>Done</Btn>}>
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
        !notAdded.length && <Note as="good">Everything has been uploaded.</Note>
      )}
      {notAdded.length > 0 && (
        <>
          <Note>{notAdded.length === 1 ? 'This could not be added, and is' : 'These could not be added, and are'} only on this device.{!notAdded.some((x) => x.on) ? '' : me.boss ? ' The job has most likely been deleted.' : ' The job may have been archived or deleted, or you may no longer be on it. Send what is needed to your manager.'}</Note>
          {refused.map((x) => <Refused key={x.id} x={x} />)}
          {more}
        </>
      )}
    </Sheet>
  )
}

/** Beside the bell on a phone. `tight`: there is a way back and a longer name in the bar as well. */
export function UpTop({ tight }: { tight?: boolean }) {
  const w = useLate()
  const not = useCp((s) => s.notAdded.length)
  if (!w && !not) return null
  const [n, words] = w ? [w.n, 'to upload'] : [not, 'not added']
  return (
    <button type="button" className={cls('cp-to-go', tight && 'tight')} aria-label={`${n} ${words}`} title={`${n} ${words}`} onClick={() => open(<ToUpload />)}>
      {w ? <CloudUpload size={17} /> : <CloudAlert size={17} />}
      <span>
        <b>{n}</b> <i>{words}</i>
      </span>
    </button>
  )
}

/** The same in the menu of a computer, and on the More page of a phone, which say as well when there is no connection. */
export function UpLine({ rail }: { rail?: boolean }) {
  const online = useCp((s) => s.online)
  const late = useLate()
  const all = useToGo()
  const not = useCp((s) => s.notAdded.length)
  const w = online ? late : all
  if (online && !w && !not) return null
  const at = online ? undefined : upTo()
  const name = w?.n ? `${w.n} to upload` : online ? `${not} not added` : 'Offline'
  const under = [w?.n && !online ? 'Offline' : '', not && (w?.n || !online) ? `${not} not added` : '', at ? `Last updated ${saying(dayOf(at))} ${timeOf(at)}` : ''].filter(Boolean).join('. ')
  const see = w?.n || not ? () => open(<ToUpload />) : undefined
  const Icon = !online ? CloudOff : w ? CloudUpload : CloudAlert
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
