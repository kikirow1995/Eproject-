import { ImagePlus, MessageSquareWarning, Moon, Plus, Send, Sun, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { formShort } from '../certs/names'
import { forget, keyLabel } from '../certs/phrases'
import { uid } from '../model/ops'
import { useStore } from '../model/store'
import type { Engineer } from '../model/types'
import { requestPersistence } from '../platform/storage'
import { Seg, Text } from '../ui/kit'
import { safeName } from '../model/actions'
import { companyFile, type Company } from '../model/company'
import { readLogo } from '../platform/logo'
import { sendFile } from '../platform/send'
import { SignaturePad } from '../ui/Signature'
import { DeviceSettings } from './OnThisDevice'
import { madeAt, tellUs } from './feedback'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'

/** The company's details in a file, for someone else's copy of the app. */
async function giveCompany(co: Company) {
  try {
    await sendFile(new Blob([JSON.stringify(companyFile(co))], { type: 'application/json' }), `${safeName(co.name || 'company')}-details.eproject.json`, `${co.name || 'Company'} details for EProject`)
  } catch {
    useStore.getState().toast('The file could not be made. Please try again.')
  }
}

export function SettingsScreen() {
  const s = useStore((x) => x.settings)
  const storageKind = useStore((x) => x.storageKind)
  const { setSettings, changeSettings, toast } = useStore.getState()
  const logo = useRef<HTMLInputElement>(null)
  const co = s.company
  // in a firm with an account, whoever set it up keeps the badge and details, and everybody else has the same
  const kept = useAccount((x) => !!x.me?.firm && !x.me.firm.owner)
  const setCo = (k: keyof typeof co, v: string) => setSettings((d) => void (d.company[k] = v))
  const removeEngineer = (e: Engineer) => changeSettings(`${e.name.trim() || 'Engineer'} removed. Certificates already signed are not changed`, (d) => void (d.engineers = d.engineers.filter((x) => x.id !== e.id)))
  const setIn = (k: keyof typeof s.instruments, v: string) => setSettings((d) => void (d.instruments[k] = v))
  return (
    <>
      <div className="topbar">
        <div className="title grow">Settings</div>
        <Seg
          value={s.theme}
          onChange={(v) => setSettings((d) => void (d.theme = v))}
          options={[
            { value: 'dark', label: <Moon size={15} /> },
            { value: 'light', label: <Sun size={15} /> },
          ]}
        />
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          <div className="card col gap12">
            <div className="section-title">Your company — on every page, certificate and printout</div>
            {kept && <p className="small muted">These are kept by whoever set up your company’s account, and are the same for everyone in it.</p>}
            <fieldset className="bare" disabled={kept}>
            <div className="row" style={{ alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
              <button className="logo-drop" onClick={() => logo.current?.click()} title="Upload a logo">
                {co.logo ? <img src={co.logo} alt="Company logo" /> : <ImagePlus size={22} />}
              </button>
              <input
                ref={logo}
                type="file"
                accept="image/*"
                className="hide"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f)
                    void readLogo(f)
                      .then((d) => changeSettings('Logo put on', (x) => void (x.company.logo = d)))
                      .catch(() => toast('That picture could not be read. Save the logo as a PNG or a JPEG and try again.', 7000))
                  e.target.value = ''
                }}
              />
              <div className="grid c2 grow" style={{ minWidth: 240 }}>
                <Text label="Trading name" value={co.name} onChange={(v) => setCo('name', v)} />
                <Text label="Phone" type="tel" value={co.phone} onChange={(v) => setCo('phone', v)} />
                <Text label="Address" className="span2" area rows={2} value={co.address} onChange={(v) => setCo('address', v)} />
                <Text label="Postcode" value={co.postcode} onChange={(v) => setCo('postcode', v)} />
                <Text label="Email" type="email" value={co.email} onChange={(v) => setCo('email', v)} />
                <Text label="Website" type="url" className="span2" placeholder="e.g. www.example.co.uk" value={co.website} onChange={(v) => setCo('website', v)} />
                <Text label="Registration body" placeholder="e.g. NICEIC, NAPIT" value={co.scheme} onChange={(v) => setCo('scheme', v)} />
                <Text label="Registration / enrolment number" value={co.registration} onChange={(v) => setCo('registration', v)} />
              </div>
            </div>
            <div className="row wrap gap8">
              {co.logo && (
                <button className="btn sm ghost" onClick={() => changeSettings('Logo removed', (d) => void (d.company.logo = ''))}>
                  Remove logo
                </button>
              )}
              {!accountsOn && (co.logo || co.name.trim()) && (
                <button className="btn sm" onClick={() => void giveCompany(co)}>
                  <Send size={15} /> Give these to someone in the firm
                </button>
              )}
            </div>
            </fieldset>
            {!accountsOn && (co.logo || co.name.trim()) && <div className="tiny muted">That makes a small file with only what is in this box. They open the app, press Import, and choose it.</div>}
          </div>

          <div className="card col gap12">
            <div className="row">
              <div className="section-title grow" style={{ margin: 0 }}>
                Engineers and signatures
              </div>
              <button className="btn sm" onClick={() => setSettings((d) => void d.engineers.push({ id: uid(), name: '', position: 'Electrician', signature: '' }))}>
                <Plus size={14} /> Add engineer
              </button>
            </div>
            {s.engineers.length === 0 && <div className="small muted">Add the people who design, install, inspect and sign. Their name and signature can then be dropped onto a certificate in one tap.</div>}
            {s.engineers.map((e, i) => (
              <div key={e.id} className="work">
                <div className="grid c2">
                  <Text label="Name" value={e.name} onChange={(v) => setSettings((d) => void (d.engineers[i].name = v))} />
                  <Text label="Position" value={e.position} onChange={(v) => setSettings((d) => void (d.engineers[i].position = v))} />
                </div>
                <SignaturePad value={e.signature} onChange={(v) => setSettings((d) => void (d.engineers[i].signature = v))} />
                <button className="btn sm ghost danger" style={{ alignSelf: 'flex-start' }} onClick={() => removeEngineer(e)}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            ))}
          </div>

          <div className="card col gap12">
            <div className="section-title">Test instruments — serial numbers</div>
            <div className="grid c2">
              <Text label="Multifunction tester" value={s.instruments.mft} onChange={(v) => setIn('mft', v)} />
              <Text label="Continuity" value={s.instruments.continuity} onChange={(v) => setIn('continuity', v)} />
              <Text label="Insulation resistance" value={s.instruments.insulation} onChange={(v) => setIn('insulation', v)} />
              <Text label="Earth fault loop impedance" value={s.instruments.loop} onChange={(v) => setIn('loop', v)} />
              <Text label="RCD" value={s.instruments.rcd} onChange={(v) => setIn('rcd', v)} />
              <Text label="Earth electrode resistance" value={s.instruments.electrode} onChange={(v) => setIn('electrode', v)} />
            </div>
          </div>

          <Wording />

          <DeviceSettings />

          <div className="card col gap12">
            <div className="section-title">Storage</div>
            <p className="small muted">
              Everything is stored on this device ({storageKind === 'indexeddb' ? 'browser database' : storageKind === 'localstorage' ? 'browser local storage' : 'this session only — downloads are the only way to keep work here'}). {accountsOn ? 'It is saved to your account as well whenever there is a signal.' : 'Nothing is uploaded.'}
            </p>
            <div className="row wrap">
              <button className="btn" onClick={() => void requestPersistence().then((ok) => toast(ok ? 'This device will keep the data unless you clear it yourself' : 'The browser did not grant protected storage — keep backups'))}>
                Protect storage from clean-up
              </button>
            </div>
          </div>

          <div className="card col gap12">
            <div className="section-title">The app</div>
            <p className="small muted">Something not working, or an idea for making it better? Say so from here or from any job, under More.{madeAt() && ` This copy was made on ${madeAt()}.`}</p>
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => tellUs()}>
              <MessageSquareWarning size={16} /> Say something about the app
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

/** Wording kept from certificates, to look through and take out what is not wanted again. */
function Wording() {
  const phrases = useStore((x) => x.settings.phrases)
  const { changeSettings } = useStore.getState()
  const [open, setOpen] = useState<string | null>(null)
  const keys = Object.keys(phrases ?? {}).filter((k) => phrases![k].length)
  return (
    <div className="card col gap12">
      <div className="section-title">Wording saved from certificates</div>
      <p className="small muted">What you type in the longer boxes and on observations is kept and offered again on the next certificate. Take out anything you do not want offered.</p>
      {keys.length === 0 && <div className="small faint">Nothing saved yet.</div>}
      {keys.map((k) => (
        <div key={k} className="col gap4">
          <button type="button" className="list-item" style={{ minHeight: 40 }} aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
            <span className="grow">{keyLabel(k, formShort)}</span>
            <span className="tiny muted">{phrases![k].length}</span>
          </button>
          {open === k &&
            phrases![k].map((t) => (
              <div key={t} className="row small" style={{ paddingLeft: 12 }}>
                <span className="grow" style={{ overflowWrap: 'anywhere' }}>
                  {t}
                </span>
                <button type="button" className="icon-btn sm" aria-label={`Forget “${t.slice(0, 40)}”`} onClick={() => changeSettings('It will not be offered again', (s) => void forget(s, k, t))}>
                  <X size={14} />
                </button>
              </div>
            ))}
        </div>
      ))}
    </div>
  )
}
