// Sending a certificate: who it goes to and the words that go with it, all of it filled in and there to be changed, as for
// a quote. Nothing typed here changes the certificate.

import { Check, Download, Eye, Mail, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { downloadBlob } from '../model/actions'
import { readOnly, useStore } from '../model/store'
import { canSend } from '../platform/send'
import { Modal, Text } from '../ui/kit'
import { closePdf, showPdf } from '../ui/pdf'
import { covering, goesTo, makePdf, markSent, passOn } from './actions'
import { Chips } from './Area'
import './certs.css'
import { tellBy } from './front'
import { called } from './names'
import { doneSendingCert, sentTo, useSendingCert, type Going } from './sending'

/** `onSent`: it has gone, as far as can be told from here. */
export function SendBoxes({ cert, p, file: made, onSent }: Going & { onSent?: () => void }) {
  const viewer = useStore((s) => readOnly(s))
  const [file, setFile] = useState(made)
  const [whose] = useState(() => goesTo(cert, p).filter((x, i) => !i || x.name))
  const [who, setWho] = useState(whose[0])
  const [typed, setTyped] = useState<string>()
  // made while the sheet is being read: a phone will only open its Share sheet straight after a tap
  useEffect(() => {
    if (made) return
    let live = true
    void makePdf(cert, p).then((f) => live && setFile(f))
    return () => {
      live = false
    }
  }, [cert, p, made])
  const share = canSend()
  const { title, text: words } = covering(cert, p, who.name)
  const text = typed ?? words
  const go = async () => {
    if (file && (await passOn(cert, p, file, who, title, text))) onSent?.()
  }
  return (
    <div className="col gap12">
      <div className="grid c2">
        <Text label="Who it is going to" value={who.name} onChange={(name) => setWho({ ...who, name })} />
        <Text label="Their email" type="email" value={who.email} onChange={(email) => setWho({ ...who, email })} />
      </div>
      {whose.length > 1 && <Chips options={whose.map((x) => x.name)} on={who.name} onPick={(name) => setWho(whose.find((x) => x.name === name)!)} />}
      <Text label="The message with it" area rows={5} value={text} onChange={setTyped} />
      <div className="row wrap gap8">
        <button className="btn primary" disabled={!file} onClick={() => void go()} title={share ? undefined : 'Saves the PDF and opens an email to them, for you to attach it to'}>
          {share ? <Send size={16} /> : <Mail size={16} />} {!file ? 'Getting it ready…' : share ? 'Send the PDF' : 'Save it and write the email'}
        </button>
        <button className="btn" disabled={!file} onClick={() => file && showPdf({ ...file, title, text, send: closePdf, sendLabel: 'Go on and send it' })}>
          <Eye size={16} /> Look at it
        </button>
        <button className="btn" disabled={!file} onClick={() => file && void downloadBlob(file.blob, file.name)}>
          <Download size={16} /> Save the PDF
        </button>
        {(!cert.sent || tellBy(cert)) && cert.status === 'issued' && !viewer && !p.shared && (
          <button className="btn ghost" onClick={() => void markSent(cert, p, who, 'Marked as sent').then(onSent)}>
            <Check size={16} /> I have sent it another way
          </button>
        )}
      </div>
      <span className="tiny muted">
        {cert.sent ? `Sent ${sentTo(cert)}. ` : ''}
        {share ? 'It can go by email, WhatsApp, text or however you like.' : 'Your email opens with the words in. A web page cannot attach a file for you, so attach the PDF from your downloads.'}
      </span>
    </div>
  )
}

/** Over whatever page it was sent from. */
export default function SendCertHost() {
  const at = useSendingCert((s) => s.at)
  if (!at) return null
  return (
    <Modal
      title={`Send ${called(at.cert)}`}
      onClose={doneSendingCert}
      footer={
        <button className="btn" onClick={doneSendingCert}>
          Close
        </button>
      }
    >
      <div className="cx-root col gap12">
        {at.cert.status !== 'issued' && <p className="small muted">This has not been issued, and every page says so.</p>}
        <SendBoxes key={at.cert.id} {...at} onSent={doneSendingCert} />
      </div>
    </Modal>
  )
}
