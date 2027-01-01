// A certificate that came from outside: the PDF it is, and what the lists go by, all of which can be put right.

import { ArrowLeft, ArrowUpRight, CalendarPlus, FileCheck2, FileDown, FolderInput, History, RefreshCw, Send, Trash2, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'
import { uid } from '../model/ops'
import { downloadBlob } from '../model/actions'
import { readOnly, useProject, useStore } from '../model/store'
import type { Certificate } from '../model/types'
import { NeedsSignal, openPdf, Shut } from '../platform/pdf'
import { putPdf } from '../platform/pictures'
import { fmtDate } from '../ui/kit'
import { showPdf } from '../ui/pdf'
import { UndoRedo } from '../ui/Undo'
import { heldPdf } from './again'
import { covering, deleteCertificate, startRemedial, toCalendar } from './actions'
import { detailsOf, readIn, setDetails, type Details } from './bring'
import { MoveCert } from './ChangeForm'
import './certs.css'
import { convertible, wordsOf, type InTheWay } from './convert'
import { EASYCERT, isEasyCert, STAYS } from './easycert'
import { DetailBoxes } from './DetailBoxes'
import { PickCerts } from './ImportCerts'
import { called, certShort, certTitle } from './names'
import { certNo } from './numbering'
import { registerRow, remedialsFor, statusChip, statusLabel, unsettled } from './register'
import { str } from './schema'
import { sendCert } from './sending'

/** Why nothing came of turning it into a certificate. */
const NOT: Record<InTheWay, string> = {
  away: 'Its PDF is not on this device, and could not be fetched. Try again with a connection.',
  broken: 'Its PDF could not be opened, so it stays as it is.',
  other: `It was not made in ${EASYCERT}, so it stays a PDF.`,
  kind: STAYS.kind,
  unread: STAYS.laid,
  several: STAYS.several,
  another: 'That PDF is a different certificate: the number on it is not the same.',
  room: 'There is no room on this device for the photos that are in it. Free some space, or convert it on another device.',
}

export function FileCert({ cert }: { cert: Certificate }) {
  const p = useProject()
  const viewer = useStore((s) => readOnly(s))
  const { mutate, setUi, toast, toastUndo } = useStore.getState()
  const file = cert.file!
  const [pdf, setPdf] = useState<{ blob: Blob; name: string }>()
  const [look, setLook] = useState('')
  const [gone, setGone] = useState(false)
  /** Why there is no picture of its first page. */
  const [shut, setShut] = useState('')
  const [move, setMove] = useState(false)
  const [busy, setBusy] = useState(false)
  /** It was made in an app whose certificates can be turned into ones here. */
  const [turnInto, setTurnInto] = useState(false)

  // got ready straight away: a phone only opens its Share sheet straight after a tap
  useEffect(() => {
    let live = true
    setLook('')
    setPdf(undefined)
    setGone(false)
    setShut('')
    void (async () => {
      const blob = await heldPdf(cert, p)
      if (!live) return
      if (!blob) return setGone(true)
      setPdf({ blob, name: file.name })
      let why = 'It could not be shown here'
      const doc = await openPdf(blob).catch((e: unknown) => {
        if (e instanceof Shut && e.password) why = 'It has a password on it'
        else if (e instanceof NeedsSignal) why = 'It is a kind of scan that needs a signal the first time one is opened here'
      })
      const pic = await doc?.page(1, 1000).catch(() => undefined)
      let words = doc && !viewer ? [await doc.words(1).catch(() => [])] : []
      // the front of some says nothing of what made it, and another of its pages does
      if (doc && doc.pages > 1 && !isEasyCert(words) && /certificate number/i.test(words.flat().map((w) => w.s).join(' '))) words = await wordsOf(doc)
      if (live) setTurnInto(isEasyCert(words))
      doc?.close()
      if (!live) return
      if (pic) setLook(pic.data)
      else setShut(why)
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.id, file.name, file.was])

  const named = pdf && { blob: pdf.blob, name: /\.pdf$/i.test(file.name) ? file.name : `${file.name.replace(/\.\w+$/, '')}.pdf` }
  const open = () => named && showPdf({ ...named, ...covering(cert, p) })
  const set = (d: Details, key?: string) =>
    mutate(
      (x) => {
        const c = x.certificates.find((y) => y.id === cert.id)
        if (!c?.file) return
        setDetails(c, d)
        c.updated = new Date().toISOString()
      },
      key ? `cert${cert.id}${key}` : undefined,
    )
  const swap = async (files: File[]) => {
    setBusy(true)
    try {
      const got = await readIn(files)
      if (!got.pdf) return toast(got.wrong ?? 'That file could not be opened.', 6000)
      const id = uid()
      const { blob, pages, mark } = got.pdf
      await putPdf(id, blob)
      mutate((x) => {
        const c = x.certificates.find((y) => y.id === cert.id)
        if (!c?.file) return
        Object.assign(c.file, { id, name: got.name, pages, size: blob.size, mark })
        delete c.file.was
        c.updated = new Date().toISOString()
      })
      toastUndo('PDF changed')
    } catch {
      toast('There was no room on this device for that file.', 6000)
    } finally {
      setBusy(false)
    }
  }
  /** The page of circuits as it came in, and the way it is laid out now. */
  const again = !!file.was && file.was !== file.id
  const turn = () => {
    mutate((x) => {
      const f = x.certificates.find((y) => y.id === cert.id)?.file
      if (!f?.was) return
      if (again) f.id = f.was
      else delete f.was
    })
    toastUndo(again ? 'The PDF is as it came in' : 'Its circuits are laid out the new way')
  }
  const convert = async () => {
    setBusy(true)
    let why = 'unread' as InTheWay
    const into = await convertible(cert, (x) => void (why = x)).catch(() => undefined)
    setBusy(false)
    if (!into) {
      // there is no more to be read of it the next time
      if (why === 'kind' || why === 'unread' || why === 'several') setTurnInto(false)
      return toast(NOT[why], 6000)
    }
    mutate((x) => void x.certificates.filter((y) => y.id === cert.id && y.file).forEach(into))
    toastUndo(`It is one of your own certificates now${into.look.length ? `, with ${into.look.length === 1 ? 'one thing' : `${into.look.length} things`} to look at` : ''}`)
  }
  const row = registerRow(p, cert)
  const due = row?.due
  const remedials = remedialsFor(p, cert)
  const faults = !viewer && unsettled(p, cert)
  const facts: [string, string][] = [
    ['Number', certNo(cert)],
    ['Date on it', cert.issued ? fmtDate(cert.issued) : ''],
    ['Next one due', due ? fmtDate(due) : ''],
    ['Result', row?.outcome?.label ?? ''],
    ['Issued by', file.by ?? ''],
    ['Client', str(cert.data.clientName)],
    ['Address', str(cert.data.siteAddress)],
  ]

  return (
    <>
      <div className="topbar cx-top">
        <button className="icon-btn" onClick={() => setUi({ certId: undefined })} aria-label="Back to certificates">
          <ArrowLeft size={19} />
        </button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title ellipsis">{certShort(cert)}</div>
          <div className="tiny muted ellipsis">{certNo(cert) || file.name}</div>
        </div>
        {!viewer && <UndoRedo />}
        <button className="btn" disabled={!named} onClick={() => named && sendCert({ cert, p, file: named })}>
          <Send size={16} /> Send
        </button>
        <button className="btn primary" disabled={!named} onClick={open}>
          <FileDown size={16} /> Look at it
        </button>
      </div>
      <div className="page cx-root">
        <div className="page-inner col gap12">
          <div className="cx-file">
            <button type="button" className="cx-page" disabled={!named} onClick={open} aria-label={`Look at ${called(cert)}${file.pages ? `, ${file.pages} page${file.pages === 1 ? '' : 's'}` : ''}`}>
              {look ? <img src={look} alt="" /> : <span className="small muted">{gone ? 'The PDF is not on this device' : shut || 'Opening it…'}</span>}
              {look && <span className="cx-pages">{file.pages === 1 ? 'Tap to read it' : `Page 1 of ${file.pages}: tap to read it`}</span>}
            </button>
            <div className="col gap12" style={{ minWidth: 0 }}>
              <div className="card col gap8">
                <h1 style={{ fontSize: 18, lineHeight: 1.25 }}>{certTitle(cert)}</h1>
                <div className="row wrap" style={{ gap: 6 }}>
                  <span className={`chip ${statusChip(cert)}`}>{statusLabel(cert)}</span>
                  {row?.outcome && <span className={`chip ${row.outcome.cls}`}>{row.outcome.label}</span>}
                  {due && <span className={`chip ${row?.state === 'overdue' ? 'warn' : ''}`}>{row?.state === 'overdue' ? 'Was due' : 'Next due'} {fmtDate(due)}</span>}
                </div>
                {gone && <p className="small muted">Its PDF is not on this device, and could not be fetched just now. {viewer ? 'Try again with a connection.' : 'Try again with a connection, or open it on the device it was imported on. You can also put the PDF back with “Change the PDF”.'}</p>}
                {shut && <p className="small muted">{shut}. The PDF is kept just as it was: save it to open it in another app.</p>}
                {!viewer && <p className="small muted">Imported from outside, so what it says stays as it was written. What you find it by, below, can be changed whenever you like.</p>}
                {again && !viewer && <p className="small muted">Its page of circuits has been set out the new way. Every figure on it is the same.</p>}
                <div className="row wrap" style={{ gap: 8 }}>
                  <button type="button" className="btn sm" disabled={!named} onClick={() => named && void downloadBlob(named.blob, named.name)}>
                    <FileDown size={14} /> Save the PDF
                  </button>
                  {due && row && (
                    <button type="button" className="btn sm" onClick={() => toCalendar([row], `${called(cert)}-next-due`)}>
                      <CalendarPlus size={14} /> Add to calendar
                    </button>
                  )}
                  {!viewer && (
                    <>
                      <button type="button" className="btn sm" onClick={() => setMove(true)}>
                        <FolderInput size={14} /> Wrong build?
                      </button>
                      <PickCerts className="btn sm" disabled={busy} onPick={(f) => void swap(f)}>
                        <RefreshCw size={14} /> {busy ? 'Changing…' : 'Change the PDF'}
                      </PickCerts>
                      {file.was && (
                        <button type="button" className="btn sm" onClick={turn}>
                          <History size={14} /> {again ? 'Go back to the old circuit page' : 'Use the new circuit page'}
                        </button>
                      )}
                      <button type="button" className="btn sm ghost danger" onClick={() => void deleteCertificate(cert)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
              {turnInto && (
                <div className="cx-banner cx-ok" style={{ marginTop: 0 }}>
                  <FileCheck2 size={17} />
                  <div className="cx-grow">
                    <b>Made in {EASYCERT}.</b> It can become one of your own certificates, with everything that is on it. The original is kept.
                  </div>
                  <button type="button" className="btn sm primary" disabled={busy} onClick={() => void convert()}>
                    {busy ? 'Reading it…' : 'Convert it'}
                  </button>
                </div>
              )}
              {faults && (
                <div className="cx-banner cx-warn" style={{ marginTop: 0 }}>
                  <Wrench size={17} />
                  <div className="cx-grow">
                    <b>No remedial work is confirmed yet.</b> List what has been put right, and give the client a confirmation to keep with this report.
                  </div>
                  <button type="button" className="btn sm" onClick={() => startRemedial(cert)}>
                    {remedials.some((c) => c.status !== 'issued') ? 'Go on with it' : 'Start remedial work'}
                  </button>
                </div>
              )}
              {remedials
                .filter((c) => c.status === 'issued')
                .map((c) => (
                  <div key={c.id} className="cx-banner cx-ok" style={{ marginTop: 0 }}>
                    <Wrench size={17} />
                    <div className="cx-grow">
                      <b>{certNo(c)}</b> confirms remedial work, issued {fmtDate(c.issued)}.
                    </div>
                    <button type="button" className="btn sm" onClick={() => setUi({ certId: c.id })}>
                      Open it <ArrowUpRight size={14} />
                    </button>
                  </div>
                ))}
              <div className="card">
                {viewer ? (
                  <dl className="cx-facts">
                    {facts
                      .filter(([, v]) => v.trim())
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt className="tiny muted">{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                  </dl>
                ) : (
                  <DetailBoxes d={detailsOf(cert)} set={set} id={cert.id} />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {move && <MoveCert cert={cert} onClose={() => setMove(false)} />}
    </>
  )
}
