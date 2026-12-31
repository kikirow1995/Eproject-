// What stands at the top of a certificate that was copied from another app: where it came from, the original to look at, what
// has been put right on it and what still looks out of place, and the way to put right what was read wrong.

import { Check, FileText, PenLine, SquarePen, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Thumb } from '../features/Photos'
import { useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { getPdf, getPicture } from '../platform/pictures'
import { confirmDialog, fmtDate, Fold, Modal, Toggle } from '../ui/kit'
import { showPdfSoon } from '../ui/pdf'
import { CheckRest, CheckRows } from './CheckRows'
import { onlyThePdf } from './convert'
import { asItWas, fixedWords } from './device'
import { useLooked } from './EditorBits'
import { called } from './names'
import type { At } from './parts'
import { said } from './said'
import type { FormDef } from './schema'
import { sentTo } from './sending'

export function CopiedFrom({ cert, form, viewer, fixing, onFix, onAmend, going, set, onGo, number }: {
  cert: Certificate
  form: FormDef
  viewer: boolean
  fixing: boolean
  onFix: (on: boolean) => void
  onAmend?: () => void
  /** An amendment of it has been started: what going on with that is called. */
  going?: string
  set: (fn: (c: Certificate) => void, key?: string) => void
  onGo: (to: At) => void
  number?: ReactNode
}) {
  const p = useProject()
  const from = cert.from!
  // what is missing from it was missing from the original: only what cannot be so, or was read wrong, is worth a word
  const looked = useLooked(form, cert, p, undefined, { on: !viewer, typing: fixing, gaps: false })
  const letters = looked.open.filter((r) => r.code === 'dev-type')
  const others = looked.open.filter((r) => r.code !== 'dev-type')
  const mended = fixedWords(cert.data, from.fixed)
  const { toast, toastUndo } = useStore.getState()
  const [big, setBig] = useState<{ src: string; caption: string }>()
  const look = async () => {
    const show = showPdfSoon()
    const blob = await getPdf(from.pdf.id).catch(() => undefined)
    if (!blob) return toast('The original is not on this device, and could not be fetched. Try again with a connection.', 6000)
    show({ blob, name: /\.pdf$/i.test(from.pdf.name) ? from.pdf.name : `${from.pdf.name}.pdf`, title: `${called(cert)}: the original` })
  }
  const back = async () => {
    if (!(await confirmDialog('Keep only the original PDF?', 'It goes back to being the PDF it was made from. Anything put right on it here is taken off. You can undo this.'))) return
    set(onlyThePdf)
    toastUndo('Kept as the original PDF')
  }
  const photos = (cert.photos ?? []).filter((x) => !x.item)
  return (
    <div className="cx-banner cx-ok cx-copied">
      <FileText size={17} style={{ alignSelf: 'flex-start' }} />
      <div className="cx-grow col gap8">
        <div>
          <b>{cert.issued ? `Issued ${fmtDate(cert.issued)}` : 'Issued'}</b>, in {from.app}. {fixing ? 'Change anything that was not read right. It should say what the original says.' : mended ? 'This is a copy of it, with what stood in the wrong box put right.' : 'This is a copy of it, box for box.'}
          {cert.sent && !viewer ? ` Sent ${sentTo(cert)}.` : ''}
        </div>
        {mended && !viewer && (
          <div className="cx-mended">
            <span>{mended}</span>
            <button type="button" className="btn sm" onClick={() => (set((c) => (Object.assign(c.data, asItWas(c.data, c.from?.fixed ?? [])), void delete c.from?.fixed)), said('As it is on the original'))}>
              <Undo2 size={14} /> Have it as it was
            </button>
          </div>
        )}
        {!viewer && !!from.see?.length && (
          <div>
            <b>To look at against the original</b>
            <ul className="cx-changes">
              {from.see.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <button type="button" className="btn sm" style={{ marginTop: 6 }} onClick={() => (set((c) => void delete c.from?.see), said('Looked at'))}>
              <Check size={14} /> Looked at
            </button>
          </div>
        )}
        {letters.length > 0 && <CheckRows list={letters} cert={cert} setCert={set} onGo={onGo} />}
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
        {(others.length > 0 || looked.know.length > 0 || looked.fine.length > 0) && (
          <div className="cx-rests">
            {others.length > 0 && (
              <Fold title={`Looks wrong: ${others.length}`} say="Misread, perhaps, or so on the original too">
                <CheckRows list={others} cert={cert} setCert={set} onGo={onGo} />
              </Fold>
            )}
            <CheckRest know={looked.know} fine={looked.fine} cert={cert} setCert={set} onGo={onGo} />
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
