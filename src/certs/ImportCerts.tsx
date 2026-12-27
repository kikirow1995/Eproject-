// Certificates on their way in: what could be read of each, to be put right, and the job it goes on.

import { AlertTriangle, ChevronDown, ChevronUp, FileText, Import, Plus, SplitSquareHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { uid } from '../model/ops'
import { useStore, wayBack } from '../model/store'
import type { ID } from '../model/types'
import { fmtDate, Modal, Toggle } from '../ui/kit'
import { showPdf } from '../ui/pdf'
import { alreadyHere, bringIn, incomingOf, jobAt, jobFor, kindSaid, newJobKey, readIn, sameNumber, takeBack, turnsHere, type Details, type Incoming, type Placed } from './bring'
import './certs.css'
import { DetailBoxes } from './DetailBoxes'
import { CERTS, certFile, doneImporting, notOne, useImporting, type Asked } from './importing'
import { kindOfForm } from './kinds'
import { isPdf } from '../platform/pdf'
import { boards, isSpare, observations } from './schema'

/** Choosing files, for anywhere that takes certificates only. */
export function PickCerts({ onPick, children, className = 'btn', many = true, ...rest }: { onPick: (f: File[]) => void; many?: boolean; className?: string; children: React.ReactNode; disabled?: boolean; title?: string }) {
  const box = useRef<HTMLInputElement>(null)
  const take = async (list: File[]) => {
    const got = await Promise.all(list.map(certFile))
    const not = list.find((_, i) => !got[i])
    if (not) useStore.getState().toast(notOne(not), 7000)
    const files = got.filter((f) => !!f)
    if (files.length) onPick(files)
  }
  return (
    <>
      <button type="button" {...rest} className={className} onClick={() => box.current?.click()}>
        {children}
      </button>
      <input
        ref={box}
        type="file"
        multiple={many}
        accept={CERTS}
        aria-label="Certificates to bring in"
        className="hide"
        onChange={(e) => {
          // the list empties with the box, so it is copied first
          const list = [...(e.target.files ?? [])]
          e.target.value = ''
          void take(list)
        }}
      />
    </>
  )
}

function Sheet({ at }: { at: Asked }) {
  const index = useStore((s) => s.index)
  const jobs = useMemo(() => index.filter((m) => !m.sharedBy), [index])
  const { toast, toastWith, openProject, setUi } = useStore.getState()
  const [list, setList] = useState<Incoming[]>([])
  const [reading, setReading] = useState<{ n: number; of: number }>()
  const [open, setOpen] = useState<ID>()
  const [busy, setBusy] = useState(false)
  const live = useRef(true)
  const here = useRef<ReturnType<typeof alreadyHere> | undefined>(undefined)

  const settle = async (x: Incoming): Promise<Incoming> => {
    const { marks, ids, numbers } = await (here.current ??= alreadyHere())
    const again: Placed | undefined = x.own ? ids.get(x.own.certificate.id) : x.pdf && marks.get(x.pdf.mark)
    const said = { ...x.said, ...(!x.said.by && at.known?.by ? { by: at.known.by } : {}), ...(!x.said.issued && at.known?.issued ? { issued: at.known.issued } : {}), ...(!x.said.client && at.known?.client ? { client: at.known.client } : {}) }
    return { ...x, said, job: (again?.pdf && x.copy ? again.job : at.job) ?? jobAt(x.said.address, jobs) ?? '', again, alike: again || x.own ? undefined : sameNumber(x, numbers), out: !!again && !(again.pdf && x.copy) }
  }
  const read = async (files: File[], own: Asked['own'] = []) => {
    // several photos picked together are most likely the pages of one certificate
    const photos = files.filter((f) => !isPdf(f))
    const groups = [...files.filter(isPdf).map((f) => [f]), ...(photos.length ? [photos] : [])]
    const of = groups.length
    for (const o of own) {
      const x = await settle(incomingOf(o.raw, o.name))
      if (live.current) setList((l) => [...l, x])
    }
    for (const [i, g] of groups.entries()) {
      if (!live.current) return
      setReading({ n: i + 1, of })
      const x = await settle(await readIn(g))
      if (live.current) setList((l) => [...l, x])
    }
    if (live.current) setReading(undefined)
  }
  const begun = useRef(false)
  useEffect(() => {
    live.current = true
    if (!begun.current) {
      begun.current = true
      void read(at.files, at.own)
    }
    return () => void (live.current = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (key: ID, patch: Partial<Incoming>) => setList((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const going = list.filter((x) => !x.out && !x.wrong)
  const one = list.length === 1 && !reading
  const waiting = !!reading || (!list.length && (at.files.length > 0 || at.own.length > 0))

  /** What a new job would be called, and what else in the list goes on it. */
  const newName = (x: Incoming) => jobFor(x).name
  const split = async (x: Incoming) => {
    const files = x.photos ?? []
    setList((l) => l.filter((y) => y.key !== x.key))
    for (const [i, f] of files.entries()) {
      setReading({ n: i + 1, of: files.length })
      const y = await settle(await readIn([f]))
      if (live.current) setList((l) => [...l, { ...y, job: x.job, said: { ...x.said, number: '' }, key: uid() }])
    }
    setReading(undefined)
  }

  const save = async () => {
    setBusy(true)
    const st = useStore.getState()
    const from = wayBack(st)
    try {
      const got = await bringIn(going)
      if (!got.done.length) {
        setBusy(false)
        return toast(useStore.getState().locked ? 'Nothing can be added without a membership. Start it on the Account page.' : 'There was no room on this device, so nothing has been brought in.', 7000)
      }
      const n = got.done.length
      const places = [...new Set(got.done.map((x) => x.job))]
      const inside = useStore.getState().ui.screen === 'project' && places.length === 1 && useStore.getState().project?.id === places[0]
      if (n === 1) {
        // straight to it, with a way back to where this was started. On the job already, any way back that there was is kept
        const { job, cert } = got.done[0]
        if (useStore.getState().project?.id !== job) await openProject(job)
        setUi({ screen: 'project', tab: 'certs', certId: cert, from: inside ? st.ui.from : from })
      } else if (inside) setUi({ tab: 'certs', certId: undefined })
      else setUi({ screen: 'library', libView: undefined })
      const where = places.length === 1 ? ` ${got.made.length ? 'on a new job,' : 'on'} ${got.done[0].name}` : ` on ${places.length} jobs`
      toastWith(`${n === 1 ? 'Certificate' : `${n} certificates`} imported${where}${got.missed ? `. There was no room for ${got.missed} more` : ''}`, {
        label: 'Undo',
        run: () => {
          setUi({ certId: undefined })
          void takeBack(got).then(() => useStore.getState().toast(n === 1 ? 'Taken off again' : 'All taken off again'))
        },
      })
      doneImporting()
    } catch (e) {
      console.error(e)
      setBusy(false)
      toast('That did not work. Please try again.')
    }
  }

  /** What was found on one that becomes a certificate here, in a few words. */
  const holds = (x: NonNullable<Incoming['copy']>) => {
    const [all, seen] = [boards(x.data), observations(x.data).length]
    const [n, circuits] = [all.length, all.reduce((t, b) => t + b.circuits.filter((r) => !isSpare(r)).length, 0)]
    const many = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`
    return [circuits && `${many(circuits, 'circuit')} on ${many(n, 'board')}`, seen && many(seen, 'observation'), x.photos.length && many(x.photos.length, 'photo')].filter(Boolean).join(', ')
  }
  const turning = going.filter((x) => x.copy && !x.asPdf).length

  const row = (x: Incoming) => {
    const shown = one || open === x.key
    const what = kindSaid(x.said)
    const job = x.job && jobs.find((m) => m.id === x.job)
    const set = (d: Details) => change(x.key, { said: d })
    return (
      <div key={x.key} className={`card tight cx-in ${x.out ? 'cx-out' : ''}`} data-in={x.name}>
        <div className="cx-in-head">
          {x.pdf ? (
            <button type="button" className="cx-look" title="Look at it" aria-label={`Look at ${x.name}`} onClick={() => showPdf({ blob: x.pdf!.blob, name: /\.pdf$/i.test(x.name) ? x.name : `${x.name.replace(/\.\w+$/, '')}.pdf`, title: what })}>
              {x.pdf.look ? <img src={x.pdf.look} alt="" /> : <FileText size={22} />}
            </button>
          ) : (
            <span className="proj-ico">{x.wrong ? <AlertTriangle size={18} /> : <FileText size={18} />}</span>
          )}
          <div className="cx-grow">
            <div className={x.wrong ? 'bold' : `bold fk-word fk fk-${kindOfForm(x.said.formId)}`}>{x.wrong ? x.name : [what, x.said.number.trim()].filter(Boolean).join(' ')}</div>
            {!shown && !x.wrong && <div className="small muted">{[x.said.issued && fmtDate(x.said.issued), x.said.address.split('\n')[0] || x.said.client].filter(Boolean).join(' · ') || x.name}</div>}
            {shown && !x.wrong && <div className="tiny faint cx-name">{x.name}{x.pdf?.pages ? ` · ${x.pdf.pages} page${x.pdf.pages === 1 ? '' : 's'}` : ''}</div>}
            {x.wrong ? (
              <div className="small" style={{ color: 'var(--warn)' }}>{x.wrong}</div>
            ) : x.out && x.again ? (
              <div className="small" style={{ color: 'var(--warn)' }}>Already here, on {x.again.name}. It will not be brought in again.</div>
            ) : (
              !shown && (
                <div className="tiny muted">
                  {x.copy && !x.asPdf && !turnsHere(x) ? 'Becomes your own certificate. ' : ''}
                  {turnsHere(x) ? `Here as a PDF, on ${x.again!.name}. It becomes your own certificate there.` : job ? `Goes on ${job.name}` : `Goes on a new job: ${newName(x)}`}
                </div>
              )
            )}
          </div>
          {!one && !x.wrong && (
            <button type="button" className="icon-btn" aria-expanded={shown} aria-label={shown ? `Close ${what}` : `Check ${what} ${x.said.number}`.trim()} onClick={() => setOpen(shown ? undefined : x.key)}>
              {shown ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          )}
          {!one && (
            <button type="button" className="icon-btn" title="Leave this one out" aria-label={`Leave out ${x.name}`} onClick={() => setList((l) => l.filter((y) => y.key !== x.key))}>
              <X size={18} />
            </button>
          )}
        </div>
        {!x.out && !x.wrong && x.alike && <div className="small" style={{ color: 'var(--warn)', marginTop: 6 }}>There is one with this number here already, on {x.alike.name}. Leave this out if it is the same one.</div>}
        {x.out && x.again && (
          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={() => change(x.key, { out: false })}>
              Bring it in again anyway
            </button>
            {one && (
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  const { job: to, cert } = x.again!
                  doneImporting()
                  void (useStore.getState().project?.id === to ? Promise.resolve() : openProject(to)).then(() => setUi({ screen: 'project', tab: 'certs', certId: cert }))
                }}
              >
                Open the one that is here
              </button>
            )}
          </div>
        )}
        {shown && !x.wrong && !x.out && (
          <div className="col gap12" style={{ marginTop: 10 }}>
            {x.copy && (
              <div className={`cx-banner ${x.asPdf ? '' : 'cx-ok'}`} style={{ marginTop: 0 }}>
                <div className="cx-grow col gap8">
                  <div>
                    {x.asPdf ? (
                      <>It stays the PDF it is. Only what is below can be changed.</>
                    ) : (
                      <>
                        <b>It becomes one of your own certificates.</b> Everything on it was read{holds(x.copy) ? `: ${holds(x.copy)}, and every other box` : ''}. The original is kept with it.
                      </>
                    )}
                  </div>
                  {!x.asPdf && x.copy.see.length > 0 && (
                    <ul className="cx-changes">
                      {x.copy.see.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  )}
                  <Toggle label="Keep it as a PDF only" checked={!!x.asPdf} onChange={(on) => change(x.key, turnsHere(x) ? { asPdf: on, out: on } : { asPdf: on })} />
                </div>
              </div>
            )}
            {!(x.copy && !x.asPdf) && <p className="small muted">
              {x.own
                ? x.own.certificate.status === 'issued'
                  ? 'Made in EProject, and issued. It comes in just as it is.'
                  : 'Made in EProject, and not issued yet. It comes in ready to carry on with.'
                : x.pdf?.read
                  ? 'This is what could be read from it. Check it against the page, and put right anything that is wrong. You can change it afterwards as well.'
                  : x.pdf?.shut === 'password'
                    ? 'It has a password on it, so it cannot be read here. It is kept just as it is, and asks for the password when it is opened. Fill in what you want to find it by. Anything can be left blank.'
                  : x.pdf?.shut
                    ? 'It could not be opened here, so check that it opens in another app before you rely on it. It is kept just as it is. Fill in what you want to find it by. Anything can be left blank.'
                  : 'This one is a picture, so its words cannot be read. Fill in what you want to find it by. Anything can be left blank.'}
            </p>}
            {(x.photos?.length ?? 0) > 1 && (
              <div className="cx-banner" style={{ marginTop: 0 }}>
                <div className="cx-grow">{x.photos!.length} photos, kept together as the pages of one certificate.</div>
                <button type="button" className="btn sm" disabled={!!reading} onClick={() => void split(x)}>
                  <SplitSquareHorizontal size={14} /> Each is a certificate of its own
                </button>
              </div>
            )}
            {!x.own && <DetailBoxes d={x.said} set={set} id={x.key} few={!!x.copy && !x.asPdf} />}
            {turnsHere(x) ? (
              <p className="small muted">It is here as a PDF already, on {x.again!.name}. That one is turned into the certificate, so there is only one of it.</p>
            ) : (
              <div className="field">
                <label htmlFor={`in-job-${x.key}`}>Which job it goes on</label>
                <select id={`in-job-${x.key}`} value={x.job} onChange={(e) => change(x.key, { job: e.target.value })}>
                  <option value="">A new job: {newName(x)}</option>
                  {jobs.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {!at.job && x.job && jobAt(x.said.address, jobs) === x.job ? <span className="tiny faint">It is at the same address.</span> : null}
                {!x.job && list.some((y) => y !== x && !y.job && !y.out && newJobKey(y.said) === newJobKey(x.said)) ? <span className="tiny faint">Others in this list with the same address go on it too.</span> : null}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <Modal
      title={list.length > 1 ? 'Import certificates' : 'Import a certificate'}
      wide
      onClose={doneImporting}
      dirty={list.length > 0 && !busy}
      footer={
        <>
          <PickCerts className="btn ghost" disabled={busy || !!reading} onPick={(f) => void read(f)}>
            <Plus size={16} /> Add more
          </PickCerts>
          <span className="grow" />
          <button className="btn" onClick={doneImporting}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || waiting || !going.length} onClick={() => void save()} data-tour="import-go">
            <Import size={16} /> {busy ? 'Importing…' : going.length > 1 ? `Import all ${going.length}` : 'Import it'}
          </button>
        </>
      }
    >
      <div className="cx-root col gap12">
        {list.length > 1 && turning > 0 && (
          <p className="small">
            <b>{turning === going.length ? (turning === 1 ? 'It becomes' : 'They all become') : `${turning} of them become${turning === 1 ? 's' : ''}`} your own certificate{turning === 1 ? '' : 's'}</b>, with everything that was on {turning === 1 ? 'it' : 'them'}. The original{turning === 1 ? ' is' : 's are'} kept as well.
          </p>
        )}
        {list.length > 1 && <p className="small muted">Open any of them to check it, or to choose another job. They can all be changed afterwards.</p>}
        {list.map(row)}
        {waiting && (
          <div className="row small muted" role="status">
            {reading && reading.of > 1 ? `Reading ${reading.n} of ${reading.of}…` : 'Reading it…'}
          </div>
        )}
        {!waiting && !list.length && <p className="small muted">There is nothing left to bring in. Add one, or press Cancel.</p>}
      </div>
    </Modal>
  )
}

export default function ImportHost() {
  const at = useImporting((s) => s.at)
  return at ? <Sheet at={at} /> : null
}
