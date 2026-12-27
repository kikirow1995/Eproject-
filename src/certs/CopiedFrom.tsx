// What stands at the top of a certificate that was copied from another app: where it came from, the original to look at, and
// the way to put right what was read wrong.

import { FileText, PenLine, SquarePen, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Thumb } from '../features/Photos'
import { useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { getPdf, getPicture } from '../platform/pictures'
import { confirmDialog, fmtDate, Modal, Toggle } from '../ui/kit'
import { showPdf } from '../ui/pdf'
import { onlyThePdf } from './convert'
import { called } from './names'
import { sentTo } from './sending'

export function CopiedFrom({ cert, viewer, fixing, onFix, onAmend, going, set, number }: {
  cert: Certificate
  viewer: boolean
  fixing: boolean
  onFix: (on: boolean) => void
  onAmend?: () => void
  /** An amendment of it has been started: what going on with that is called. */
  going?: string
  set: (fn: (c: Certificate) => void, key?: string) => void
  number?: ReactNode
}) {
  const from = cert.from!
  const { toast, toastUndo } = useStore.getState()
  const [big, setBig] = useState<{ src: string; caption: string }>()
  const look = async () => {
    const blob = await getPdf(from.pdf.id).catch(() => undefined)
    if (!blob) return toast('The original is not on this device, and could not be fetched. Try again with a connection.', 6000)
    showPdf({ blob, name: /\.pdf$/i.test(from.pdf.name) ? from.pdf.name : `${from.pdf.name}.pdf`, title: `${called(cert)}: the original` })
  }
  const back = async () => {
    if (!(await confirmDialog('Keep only the original PDF?', 'It goes back to being the PDF it was made from. Anything put right on it here is taken off. You can undo this.'))) return
    set(onlyThePdf)
    toastUndo('Kept as the original PDF')
  }
  const photos = (cert.photos ?? []).filter((x) => !x.item)
  return (
    <div className="cx-banner cx-ok">
      <FileText size={17} style={{ alignSelf: 'flex-start' }} />
      <div className="cx-grow col gap8">
        <div>
          <b>{cert.issued ? `Issued ${fmtDate(cert.issued)}` : 'Issued'}</b>, in {from.app}. {fixing ? 'Change anything that was not read right. It should say what the original says.' : 'This is a copy of it, box for box.'}
          {cert.sent && !viewer ? ` Sent ${sentTo(cert)}.` : ''}
        </div>
        {fixing && (
          <>
            {number}
            <label className="field" style={{ maxWidth: 220 }}>
              <span>Issued on</span>
              <input type="date" className="input" value={cert.issued ?? ''} onChange={(e) => set((c) => void (e.target.value ? (c.issued = e.target.value) : delete c.issued), 'issued')} />
            </label>
            <Toggle label="Say on the PDF that it is a copy" checked={!from.quiet} onChange={(on) => set((c) => void (c.from && (on ? delete c.from.quiet : (c.from.quiet = true))))} />
          </>
        )}
        {photos.length > 0 && (
          <div className="photo-grid cx-few">
            {photos.map((x) => (
              <Thumb key={x.id} x={{ id: x.id, caption: x.caption, on: { t: 'job' }, created: from.at, w: 0, h: 0 }} onClick={() => void getPicture(x.id).then((src) => (src ? setBig({ src, caption: x.caption }) : toast('That photo is not on this device.')))} />
            ))}
          </div>
        )}
        <div className="row wrap" style={{ gap: 6 }}>
          <button type="button" className="btn sm" onClick={() => void look()}>
            <FileText size={14} /> The original
          </button>
          {!viewer && (
            <button type="button" className={`btn sm ${fixing ? 'primary' : ''}`} onClick={() => onFix(!fixing)}>
              <SquarePen size={14} /> {fixing ? 'Done' : 'Put it right'}
            </button>
          )}
          {!viewer && !fixing && onAmend && (
            <button type="button" className="btn sm" onClick={onAmend}>
              <PenLine size={14} /> {going || 'Amend'}
            </button>
          )}
          {!viewer && fixing && (
            <button type="button" className="btn sm ghost" onClick={() => void back()}>
              <Undo2 size={14} /> Keep only the original
            </button>
          )}
        </div>
      </div>
      {big && (
        <Modal title={big.caption || 'Photo'} wide onClose={() => setBig(undefined)}>
          <img src={big.src} alt={big.caption} style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }} />
        </Modal>
      )}
    </div>
  )
}
