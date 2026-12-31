// Making the company's own certificates out of PDFs from another app. Every certificate that is only a PDF is listed,
// whatever has been tried with it, and the creator says which. The ones that were completed in that app are ticked to begin
// with, but for any that have been replaced since. What was in the way of one is said under it, and it can be tried again.

import { CircleCheck, FileCheck2, Paperclip } from 'lucide-react'
import { useEffect, useState } from 'react'
import { known, withPdf } from '../data/files'
import { theHost, useCp, useRows } from '../data/store'
import type { NotTurned } from '../host'
import { CERT_KINDS, shortKind } from '../model/choices'
import { byNewest, clientOf, matches } from '../model/jobs'
import { heldAs, ownTwin } from '../model/own'
import type { Cert, ID } from '../model/types'
import { full } from '../model/when'
import { Btn, Empty, Note, Pill, Search, Sheet, Tick, useAsked, useSome } from '../ui/kit'
import { close, open, say } from '../ui/nav'
import { FileBtn, SeeFile } from '../ui/photos'

/** What is never one of those that can be. They are listed last. */
const NEVER = CERT_KINDS.filter((k) => /^(EV charger|PAT test|Remedial|Risk|Building control)/.test(k))
const FILED = 'Your own version of this certificate is already filed, so this copy can be deleted.'
const certs = (n: number) => `${n} ${n === 1 ? 'certificate' : 'certificates'}`
/** One as it is known in EProject, as things stand now: it may have been put on a job there since the page was drawn. */
const heldNow = (id: ID) => {
  const { all } = useCp.getState()
  const c = all.certs[id]
  const held = c && heldAs(c, all.files[c.file_id ?? ''], Object.values(all.links))
  return held && withPdf(held)
}

/** Files that have still to go to the account from here. Until they have, there is nothing there to be converted. */
const useGoing = () => {
  const queue = useCp((s) => s.queue)
  return new Set(queue.flatMap((o) => (o.do === 'up' ? o.path : [])))
}

/** Over the list: there are some from the other app that nobody has said anything about. */
export function ToConvert({ certs: all }: { certs: Cert[] }) {
  const own = theHost().eproject?.own
  const links = useRows('links')
  const files = useCp((s) => s.all.files)
  const going = useGoing()
  const held = all.flatMap((c) => (c.superseded || ownTwin(c, all, files) || going.has(files[c.file_id ?? '']?.path) ? [] : heldAs(c, files[c.file_id ?? ''], links) ?? []))
  const { got, again } = useAsked(async (): Promise<string[]> => (own ? own.waiting(held.map(withPdf)) : []), [all, links, files, going.size])
  const list = held.filter((h) => got?.includes(h.id))
  const n = list.length
  if (!own || !n) return null
  return (
    <Note as="info">
      <b className="cp-b">{n === 1 ? 'One certificate' : certs(n)} completed in Tysoft EasyCert {n === 1 ? 'is' : 'are'} filed as {n === 1 ? 'a PDF' : 'PDFs'} only.</b> {n === 1 ? 'It' : 'They'} can become your own {n === 1 ? 'certificate' : 'certificates'}, here and in EProject. The {n === 1 ? 'original is' : 'originals are'} kept.
      <div className="cp-btns" style={{ marginTop: 8 }}>
        <Btn small as="lead" onClick={() => open(<Convert />)}><FileCheck2 size={16} />Choose what to convert</Btn>
        <Btn small onClick={() => void own.leave(list).then(again)}>Leave as {n === 1 ? 'a PDF' : 'PDFs'}</Btn>
      </div>
    </Note>
  )
}

/** Where one has got to. */
type How = 'going' | 'done' | NotTurned

export function Convert() {
  const own = theHost().eproject!.own!
  const { jobs, clients, files } = useCp((s) => s.all)
  const all = useRows('certs')
  const links = useRows('links')
  const [find, setFind] = useState('')
  /** What each was found to be. Nothing, until it has been looked at. */
  const [from, setFrom] = useState<Record<ID, boolean | 'away'>>({})
  /** What has been ticked or not by hand. */
  const [said, setSaid] = useState<Record<ID, boolean>>({})
  const [how, setHow] = useState<Record<ID, How>>({})
  /** How many things there are to check on each that has been done. */
  const [looks, setLooks] = useState<Record<ID, number>>({})
  const [busy, setBusy] = useState(false)
  const going = useGoing()

  const only = new Set(own.pdfs(all.flatMap((c) => heldAs(c, files[c.file_id ?? ''], links) ?? [])))
  const about = (c: Cert) => {
    const j = jobs[c.job_id ?? '']
    return { j, x: j ? clientOf(j, clients) : clients[c.client_id ?? ''] }
  }
  // one that has been done stays where it is, so that it can be seen to have been
  const every = all.filter((c) => only.has(c.id) || how[c.id]).sort((a, b) => Number(NEVER.includes(a.kind)) - Number(NEVER.includes(b.kind)) || (b.issued_on ?? '').localeCompare(a.issued_on ?? '') || byNewest(a, b))
  const list = every.filter((c) => {
    const { j, x } = about(c)
    return matches(find, c.kind, c.number, j?.number, j?.title, j?.address, j?.postcode, x?.name, x?.address, x?.postcode)
  })
  const [shown, more] = useSome(list, 40)
  const twin = (c: Cert) => !how[c.id] && !!ownTwin(c, all, files)
  const sending = (c: Cert) => going.has(files[c.file_id ?? '']?.path)
  const picked = (c: Cert) => how[c.id] !== 'done' && !twin(c) && !sending(c) && (said[c.id] ?? (from[c.id] === true && !c.superseded))
  const chosen = every.filter(picked)
  const photos = all.filter((c) => c.file_id && files[c.file_id] && files[c.file_id].type !== 'application/pdf').length

  // each is looked at in turn, from the top: they may have to be downloaded
  const ids = shown.filter((c) => !sending(c)).map((c) => c.id).join()
  useEffect(() => {
    let mine = true
    void (async () => {
      for (const id of ids.split(',')) {
        const h = id && heldNow(id)
        if (!mine) return
        if (!h) continue
        const is = await own.check(h).catch(() => undefined)
        if (mine) setFrom((x) => (x[id] === (is ?? 'away') ? x : { ...x, [id]: is ?? 'away' }))
      }
    })()
    return () => void (mine = false)
  }, [ids, own])

  /** One of them, out of the PDF that is filed or one that has been chosen for it. Whether it is their own now. */
  const one = async (id: ID, pdf?: Blob): Promise<boolean> => {
    const h = heldNow(id)
    if (!h) return false
    setHow((x) => ({ ...x, [id]: 'going' }))
    const { all: now } = useCp.getState()
    const not = ownTwin(now.certs[id], Object.values(now.certs), now.files) ? { why: FILED } : await own.turn(h, pdf, (n) => setLooks((x) => ({ ...x, [id]: n }))).catch((e: Error): NotTurned => ({ why: e.message || 'Something went wrong.' }))
    setHow((x) => ({ ...x, [id]: not ?? 'done' }))
    // it is not tried again unless it is ticked again
    setSaid((x) => ({ ...x, [id]: false }))
    return !not
  }
  const convert = async () => {
    setBusy(true)
    let done = 0
    for (const { id } of chosen) if (await one(id)) done++
    setBusy(false)
    if (done) say(`${certs(done)} converted to your own`)
  }
  const convertFrom = async (id: ID, file: File) => {
    setBusy(true)
    try {
      const pdf = await known(file)
      if (pdf.type !== 'application/pdf') throw new Error('That is not a PDF. Choose the PDF of the certificate.')
      if (await one(id, pdf)) say('Converted to your own certificate')
    } finally {
      setBusy(false)
    }
  }
  /** Its PDF is nowhere to be found, and the creator may well have it. */
  const lost = (c: Cert) => {
    const at = how[c.id]
    return typeof at === 'object' ? !!at.lost : !at && from[c.id] === 'away' && !twin(c) && !sending(c)
  }
  const ends = Object.values(how)
  const [did, not] = [ends.filter((x) => x === 'done').length, ends.filter((x) => typeof x === 'object').length]
  const line = (c: Cert) => {
    const at = how[c.id]
    if (at === 'going') return 'Converting'
    if (at === 'done') return <span className="cp-pick-done"><CircleCheck size={15} />Converted. The original PDF is kept with it.{looks[c.id] ? ` ${looks[c.id] === 1 ? 'One thing' : `${looks[c.id]} things`} to check on it, in EProject.` : ''}</span>
    if (at) return <span className="cp-pick-not"><b className="cp-b">Not converted.</b> {at.why}</span>
    if (twin(c)) return FILED
    if (sending(c)) return 'Still being uploaded'
    const is = from[c.id]
    return is === true ? 'Completed in Tysoft EasyCert' : is === false ? 'Not recognised as a Tysoft EasyCert certificate' : is === 'away' ? 'Its PDF is not on this device, and could not be fetched from your account.' : 'Checking'
  }
  return (
    <Sheet
      title="Convert certificates"
      loses={false}
      foot={
        every.length > 0 && (
          <>
            <p className="cp-hint cp-grow" role="status">{busy ? 'Keep this open until it has finished.' : did || not ? [did > 0 && `${did} converted`, not > 0 && `${not} not converted: the reason is shown under ${not === 1 ? 'it' : 'each'}`].filter(Boolean).join(', ') + '.' : chosen.length ? '' : 'Tick the certificates you want to convert.'}</p>
            {!busy && !chosen.length && did > 0 ? <Btn as="lead" big onClick={close}>Done</Btn> : <Btn as="lead" big disabled={!chosen.length} busy={busy} onClick={() => void convert()}>{chosen.length ? `Convert ${certs(chosen.length)}` : 'Convert'}</Btn>}
          </>
        )
      }
    >
      {every.length ? (
        <>
          <p className="cp-2">Choose which certificates to convert to your own. Any kind completed in Tysoft EasyCert can be converted, and the original PDF is always kept.</p>
          {every.length > 8 && <Search value={find} set={setFind} placeholder="Search by number, client or address" />}
          {shown.length ? (
            <ul className="cp-picks">
              {shown.map((c) => {
                const { j, x } = about(c)
                const name = [shortKind(c.kind), x?.name].filter(Boolean).join(', ')
                return (
                  <li key={c.id}>
                    <Tick on={picked(c)} set={(v) => setSaid((s) => ({ ...s, [c.id]: v }))} disabled={busy || how[c.id] === 'done' || twin(c) || sending(c)}>
                      <span className="cp-b">{name || 'Certificate'}{c.superseded && <> <Pill>Superseded</Pill></>}</span>
                      <span className="cp-2 cp-sm">{[c.number || 'No number', c.issued_on && full(c.issued_on), j?.number].filter(Boolean).join(' · ')}</span>
                      <span className="cp-2 cp-sm">{line(c)}</span>
                    </Tick>
                    <SeeFile id={c.file_id} name={`certificate ${c.number}`} />
                    {lost(c) && (
                      <div className="cp-pick-lost">
                        <FileBtn small any one disabled={busy} take={([f]) => convertFrom(c.id, f)}><Paperclip size={16} />Choose the PDF</FileBtn>
                        <span className="cp-2 cp-sm">If you have it, it will be converted from that.</span>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <Empty title="No certificates found" />
          )}
          {more}
        </>
      ) : (
        <Empty icon={<FileCheck2 />} title="Nothing to convert">Certificates filed as a PDF will be listed here. Your own certificates, and any already converted, are not.</Empty>
      )}
      {photos > 0 && <p className="cp-hint">{photos === 1 ? 'One certificate is filed as a photo' : `${photos} certificates are filed as photos`}, which cannot be converted. Upload the PDF instead.</p>}
    </Sheet>
  )
}
