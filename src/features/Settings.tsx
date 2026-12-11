import { ImagePlus, Moon, Plus, Sun, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { uid } from '../model/ops'
import { useStore } from '../model/store'
import { requestPersistence } from '../platform/storage'
import { Seg, Text } from '../ui/kit'
import { SignaturePad } from '../ui/Signature'

/** Scale an uploaded image down so it stores and prints sensibly. */
function readImage(file: File, max: number, cb: (dataUrl: string) => void) {
  const r = new FileReader()
  r.onload = () => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      cb(c.toDataURL('image/png'))
    }
    img.src = String(r.result)
  }
  r.readAsDataURL(file)
}

export function SettingsScreen() {
  const s = useStore((x) => x.settings)
  const storageKind = useStore((x) => x.storageKind)
  const { setSettings, toast } = useStore.getState()
  const logo = useRef<HTMLInputElement>(null)
  const co = s.company
  const setCo = (k: keyof typeof co, v: string) => setSettings((d) => void (d.company[k] = v))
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
            <div className="section-title">Your company — printed on every certificate</div>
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
                  if (f) readImage(f, 480, (d) => setCo('logo', d))
                  e.target.value = ''
                }}
              />
              <div className="grid c2 grow" style={{ minWidth: 240 }}>
                <Text label="Trading name" value={co.name} onChange={(v) => setCo('name', v)} />
                <Text label="Phone" type="tel" value={co.phone} onChange={(v) => setCo('phone', v)} />
                <Text label="Address" className="span2" area rows={2} value={co.address} onChange={(v) => setCo('address', v)} />
                <Text label="Postcode" value={co.postcode} onChange={(v) => setCo('postcode', v)} />
                <Text label="Email" type="email" value={co.email} onChange={(v) => setCo('email', v)} />
                <Text label="Registration body" placeholder="e.g. NICEIC, NAPIT" value={co.scheme} onChange={(v) => setCo('scheme', v)} />
                <Text label="Registration / enrolment number" value={co.registration} onChange={(v) => setCo('registration', v)} />
              </div>
            </div>
            {co.logo && (
              <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setCo('logo', '')}>
                Remove logo
              </button>
            )}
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
                <button className="btn sm ghost danger" style={{ alignSelf: 'flex-start' }} onClick={() => setSettings((d) => void d.engineers.splice(i, 1))}>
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

          <div className="card col gap12">
            <div className="section-title">Storage</div>
            <p className="small muted">
              Everything is stored on this device ({storageKind === 'indexeddb' ? 'browser database' : storageKind === 'localstorage' ? 'browser local storage' : 'this session only — downloads are the only way to keep work here'}). Nothing is uploaded. Install the app to your home screen to use it
              offline, and download project backups regularly.
            </p>
            <div className="row wrap">
              <button className="btn" onClick={() => void requestPersistence().then((ok) => toast(ok ? 'This device will keep the data unless you clear it yourself' : 'The browser did not grant protected storage — keep backups'))}>
                Protect storage from clean-up
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
