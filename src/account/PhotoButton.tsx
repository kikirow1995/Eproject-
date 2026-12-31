// On a certificate: having the circuit details filled in from photos of the board, and how one that is being read is getting on.

import { Camera, CircleAlert, ListChecks, LoaderCircle } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Data, SetFn } from '../certs/EditorParts'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { couldRead, lookForBoards, readsFor, useBoards, whatCan } from './boardPhoto'
import FromPhoto from './FromPhoto'
import { useAccount } from './state'
import './photo.css'

export default function PhotoButton({ cert, form, data, set, first, draw, onDone }: { cert: ID; form: string; data: Data; set: SetFn; /** There is nothing on the schedules yet. */ first: boolean; /** How it looks where it is not one of a row of buttons. */ draw?: (press: () => void) => ReactNode; onDone: (board: ID) => void }) {
  const me = useAccount((s) => s.me)
  const { can, list, open } = useBoards()
  const job = useStore((s) => s.project?.id)
  const replaces = useStore((s) => s.project?.certificates.find((c) => c.id === cert)?.replaces)
  const [sheet, setSheet] = useState<'new' | ID>()
  useEffect(() => {
    void whatCan().catch(() => {})
    void lookForBoards().catch(() => {})
  }, [])
  const mine = readsFor(list ?? [], job, { id: cert, replaces })
  // sent here to go through one of them
  useEffect(() => {
    if (!open || !mine.some((x) => x.id === open)) return
    setSheet(open)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mine.length])
  const c = can ?? couldRead()
  // the creator is shown how to switch it on. Nobody else is told of something they cannot have
  const offer = !!me && (me.role === 'creator' || (me.role === 'engineer' && !!c?.on && c.may))
  const close = () => {
    setSheet(undefined)
    useBoards.setState({ open: undefined })
  }
  const read = mine.find((x) => x.id === sheet)
  return (
    <>
      {offer &&
        (draw ? (
          draw(() => setSheet('new'))
        ) : (
          <button type="button" className={`btn sm ${first ? 'primary' : ''}`} onClick={() => setSheet('new')} data-tour="board-photo" title="Take a photo of the board, and have its circuits filled in">
            <Camera size={14} /> Fill in from a photo
          </button>
        ))}
      {mine.map((x) => (
        <button key={x.id} type="button" className={`bp-line ${x.status}`} onClick={() => setSheet(x.id)}>
          {x.status === 'reading' ? <LoaderCircle size={16} className="spin" /> : x.status === 'done' ? <ListChecks size={16} /> : <CircleAlert size={16} />}
          <span className="grow">{x.status === 'reading' ? 'Reading a board from your photos' : x.status === 'done' ? 'Circuits read from your photos' : 'A board could not be read'}</span>
          <b>{x.status === 'reading' ? 'See' : x.status === 'done' ? 'Check them' : 'See why'}</b>
        </button>
      ))}
      {sheet && (sheet === 'new' || read) && (
        <FromPhoto
          key={sheet}
          cert={cert}
          form={form}
          data={data}
          set={set}
          can={c}
          read={read}
          onRead={setSheet}
          onClose={close}
          onDone={(b) => {
            close()
            onDone(b)
          }}
        />
      )}
    </>
  )
}
