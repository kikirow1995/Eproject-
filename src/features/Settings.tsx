// Everything that is set once and used on every job, on one page: a line for each part that says how it stands, and opens.

import { BadgePoundSterling, Building2, FileText, Gauge, ImagePlus, MessageSquareWarning, Moon, Plus, Send, Sun, SunMoon, Tags, Trash2, Users, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { accountsOn } from '../account/config'
import { useAccount } from '../account/state'
import { formShort } from '../certs/names'
import { forget, keyLabel } from '../certs/phrases'
import { STANDARD_LONG } from '../elec/bs7671'
import { safeName } from '../model/actions'
import { companyFile, type Company as Co } from '../model/company'
import { uid } from '../model/ops'
import { money, numberFor, saysHow, tradeOf } from '../model/quote'
import { useHints, useStore } from '../model/store'
import type { Engineer, ID } from '../model/types'
import { readLogo } from '../platform/logo'
import { iAm, knownHere, whoIsHere } from '../platform/me'
import { sendFile } from '../platform/send'
import { Fold, Num, Seg, Select, Text, Toggle } from '../ui/kit'
import { twice } from '../ui/lazy'
import { SignaturePad } from '../ui/Signature'
import { madeAt, tellUs } from './feedback'
import { useSettingsAt, type SettingsPart } from './jobs'
import { OnThisDevice } from './OnThisDevice'
import { setTrade } from './papers'
import { PayBoxes } from './PayBoxes'
import { PriceList } from './PriceList'

const TeamNames = __ACCOUNTS__ ? lazy(() => twice(() => import('../account/TeamNames'))) : undefined

const st = () => useStore.getState()

/** The company's details in a file, for someone else's copy of the app. */
async function giveCompany(co: Co) {
  try {
    await sendFile(new Blob([JSON.stringify(companyFile(co))], { type: 'application/json' }), `${safeName(co.name || 'company')}-details.eproject.json`, `${co.name || 'Company'} details for EProject`)
  } catch {
    st().toast('The file could not be made. Please try again.')
  }
}

export function SettingsScreen() {
  const made = madeAt()
  return (
    <>
      <div className="topbar">
        <div className="title grow">Settings</div>
      </div>
      <div className="page">
        <div className="page-inner col gap12" style={{ maxWidth: 900 }}>
          <Company />
          <People />
          <Instruments />
          <Money />
          <Prices />
          <Wording />
          <Looks />
          <Here id="device">
            <OnThisDevice />
          </Here>
          <div className="col gap8">
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => tellUs()}>
              <MessageSquareWarning size={16} /> Say something about the app
            </button>
            <p className="tiny faint">
              Design checks and certificate layouts follow {STANDARD_LONG}. The values built into the app are there to help: whoever signs a certificate is responsible for the design, inspection and testing, and should check them against the current standard.{made && ` This copy of the app was made on ${made}.`}
            </p>
          </div>
        </div>
      </div>
    </>
  )
}

/** Somewhere on the page that can be come straight to from elsewhere. */
function Here({ id, className, children }: { id: SettingsPart; className?: string; children: ReactNode }) {
  const here = useSettingsAt((x) => x.part === id)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!here) return
    box.current?.scrollIntoView({ block: 'start' })
    useSettingsAt.setState({ part: undefined })
  }, [here])
  return (
    <div ref={box} className={className} data-part={id}>
      {children}
    </div>
  )
}

/** One part of the settings, folded to a line until it is wanted. */
function Part({ id, icon, title, say, start, children }: { id: SettingsPart; icon: ReactNode; title: string; say: ReactNode; start?: boolean; children: ReactNode }) {
  const [here] = useState(() => useSettingsAt.getState().part === id)
  return (
    <Here id={id} className="card col gap12">
      <Fold title={title} say={say} icon={icon} start={start || here}>
        {children}
      </Fold>
    </Here>
  )
}
const said = (parts: (string | false | undefined)[], none: string): string => parts.map((x) => x && x.trim()).filter(Boolean).join(' · ') || none

function Company() {
  const co = useStore((x) => x.settings.company)
  const logo = useRef<HTMLInputElement>(null)
  // in a firm with an account, whoever set it up keeps the badge and details, and everybody else has the same
  const kept = useAccount((x) => !!x.me?.firm && !x.me.firm.owner)
  const setCo = (k: keyof typeof co) => (v: string) => st().setSettings((d) => void (d.company[k] = v))
  const some = !!(co.logo || co.name.trim())
  return (
    <Part id="company" icon={co.logo ? <img className="set-logo" src={co.logo} alt="" /> : <Building2 size={19} />} title="Your company" say={said([co.name, co.phone, co.registration.trim() && `${co.scheme} ${co.registration}`], 'Goes on every page, certificate, quote and printout. Nothing filled in yet')} start={!some && !kept}>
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
                  .then((d) => st().changeSettings('Logo put on', (x) => void (x.company.logo = d)))
                  .catch(() => st().toast('That picture could not be read. Save the logo as a PNG or a JPEG and try again.', 7000))
              e.target.value = ''
            }}
          />
          <div className="grid c2 grow" style={{ minWidth: 240 }}>
            <Text label="Trading name" value={co.name} onChange={setCo('name')} />
            <Text label="Phone" type="tel" value={co.phone} onChange={setCo('phone')} />
            <Text label="Address" className="span2" area rows={2} value={co.address} onChange={setCo('address')} />
            <Text label="Postcode" value={co.postcode} onChange={setCo('postcode')} />
            <Text label="Email" type="email" value={co.email} onChange={setCo('email')} />
            <Text label="Website" type="url" className="span2" placeholder="e.g. www.example.co.uk" value={co.website} onChange={setCo('website')} />
            <Text label="Registration body" placeholder="e.g. NICEIC, NAPIT" value={co.scheme} onChange={setCo('scheme')} />
            <Text label="Registration / enrolment number" value={co.registration} onChange={setCo('registration')} />
          </div>
        </div>
        <div className="row wrap gap8">
          {co.logo && (
            <button className="btn sm ghost" onClick={() => st().changeSettings('Logo removed', (d) => void (d.company.logo = ''))}>
              Remove logo
            </button>
          )}
          {!accountsOn && some && (
            <button className="btn sm" onClick={() => void giveCompany(co)}>
              <Send size={15} /> Give these to someone in the firm
            </button>
          )}
        </div>
      </fieldset>
      {!accountsOn && some && <div className="tiny muted">That makes a small file with only what is in this box. They open the app, press Bring in files, and choose it.</div>}
    </Part>
  )
}

function People() {
  const s = useStore((x) => x.settings)
  const [fresh, setFresh] = useState<ID>()
  // whose device it is lives with the device and not with the settings, so this page has to be told when it changes
  const [, again] = useState(0)
  const several = s.engineers.length > 1
  const mine = several && knownHere(s) ? whoIsHere(s) : undefined
  const change = (e: Engineer, fn: (x: Engineer) => void) =>
    st().setSettings((d) => {
      const x = d.engineers.find((y) => y.id === e.id)
      if (x) fn(x)
    })
  const add = () => {
    const id = uid()
    setFresh(id)
    st().setSettings((d) => void d.engineers.push({ id, name: '', position: 'Electrician', signature: '' }))
  }
  return (
    <Part id="people" icon={<Users size={19} />} title="Engineers and signatures" say={said([s.engineers.map((e) => e.name.trim()).filter(Boolean).join(', ')], 'Whoever designs, installs, tests and signs. Their names and signatures then go on in one press')}>
      {s.engineers.map((e) => (
        <div key={e.id} className="card tight col gap12 set-one">
          <Fold title={e.name.trim() || 'No name yet'} say={said([e.position, e.signature ? 'signature kept' : 'no signature yet', mine === e && 'this device is theirs'], '')} start={e.id === fresh}>
            <div className="grid c2">
              <Text
                label="Name"
                value={e.name}
                onChange={(v) => {
                  if (mine === e) iAm({ name: v })
                  change(e, (x) => void (x.name = v))
                }}
              />
              <Text label="Position" value={e.position} onChange={(v) => change(e, (x) => void (x.position = v))} />
            </div>
            <SignaturePad value={e.signature} onChange={(v) => change(e, (x) => void (x.signature = v))} />
            {several && e.name.trim() && (
              <Toggle
                label="This device is mine: start with my name and signature"
                checked={mine === e}
                onChange={(on) => {
                  iAm(on ? e : undefined)
                  again((n) => n + 1)
                }}
              />
            )}
            <button className="btn sm ghost danger" style={{ alignSelf: 'flex-start' }} onClick={() => st().changeSettings(`${e.name.trim() || 'Engineer'} removed. Certificates already signed are not changed`, (d) => void (d.engineers = d.engineers.filter((x) => x.id !== e.id)))}>
              <Trash2 size={14} /> Remove
            </button>
          </Fold>
        </div>
      ))}
      <button className={`btn ${s.engineers.length ? '' : 'primary'}`} style={{ alignSelf: 'flex-start' }} onClick={add}>
        <Plus size={16} /> Add {s.engineers.length ? 'another' : 'an engineer'}
      </button>
      {TeamNames && (
        <Suspense>
          <TeamNames />
        </Suspense>
      )}
    </Part>
  )
}

const TESTERS = { mft: 'Multifunction tester', continuity: 'Continuity', insulation: 'Insulation resistance', loop: 'Earth fault loop impedance', rcd: 'RCD', electrode: 'Earth electrode resistance' } as const

function Instruments() {
  const its = useStore((x) => x.settings.instruments)
  const all = Object.keys(TESTERS) as (keyof typeof TESTERS)[]
  return (
    <Part id="instruments" icon={<Gauge size={19} />} title="Test instruments" say={said(all.map((k) => its[k].trim() && `${TESTERS[k]} ${its[k]}`), 'Their serial numbers, put on every certificate. None yet')}>
      <div className="grid c2">
        {all.map((k) => (
          <Text key={k} label={TESTERS[k]} value={its[k]} onChange={(v) => st().setSettings((d) => void (d.instruments[k] = v))} />
        ))}
      </div>
    </Part>
  )
}

/** The electrician's usual: what a new quote and a new invoice start with. */
function Money() {
  const t = tradeOf(useStore((x) => x.settings))
  return (
    <Part id="money" icon={<BadgePoundSterling size={19} />} title="Prices and payment" say={said([`${money(t.rate)} an hour`, `${t.markup}% on materials`, t.vat === undefined ? 'no VAT' : t.reverse ? 'reverse charge' : `VAT at ${t.vat}%`, !saysHow(t) && 'your bank details are not filled in'], '')}>
      <p className="small muted">What every new quote and invoice starts with. Ones already made are not changed.</p>
      <div className="grid c2">
        <Num label="Labour, an hour" unit="£" value={t.rate} min={0} required onChange={(v) => setTrade((x) => void (x.rate = v ?? 0))} />
        <Num label="Mark-up on materials" unit="%" value={t.markup} min={0} required onChange={(v) => setTrade((x) => void (x.markup = v ?? 0))} />
        <Select
          label="VAT"
          value={t.vat === undefined ? 'none' : t.reverse ? 'reverse' : 'vat'}
          options={[
            { value: 'none', label: 'Not VAT registered' },
            { value: 'vat', label: 'Add VAT' },
            { value: 'reverse', label: 'Reverse charge (working for another builder)' },
          ]}
          onChange={(v) =>
            setTrade((x) => {
              if (v === 'none') delete x.vat
              else x.vat ??= 20
              if (v === 'reverse') x.reverse = true
              else delete x.reverse
            })
          }
        />
        <Select
          label="How the price is shown"
          value={t.detail}
          options={[
            { value: 'total', label: 'One price for the job' },
            { value: 'sections', label: 'Labour and materials separately' },
            { value: 'lines', label: 'Every line, with its price' },
          ]}
          onChange={(v) => setTrade((x) => void (x.detail = v))}
        />
        {t.vat !== undefined && (
          <>
            <Num label="VAT rate" unit="%" value={t.vat} min={0} required onChange={(v) => setTrade((x) => void (x.vat = v ?? 0))} />
            <Text label="Your VAT number" value={t.vatNo} onChange={(v) => setTrade((x) => void (x.vatNo = v))} />
          </>
        )}
        <Num label="A quote is good for" unit="days" value={t.validDays} min={1} required onChange={(v) => setTrade((x) => void (x.validDays = v ?? 30))} />
        <Num label="An invoice is to be paid within" unit="days" value={t.dueDays} min={0} required onChange={(v) => setTrade((x) => void (x.dueDays = v ?? 14))} />
        <Text label="Your terms" className="span2" area rows={2} value={t.terms} placeholder="Such as: 30% deposit, the rest on completion." onChange={(v) => setTrade((x) => void (x.terms = v))} />
        <Num label="Next quote number" value={t.quoteSeq} min={1} dp={0} required hint={numberFor('quote', t.quoteSeq)} onChange={(v) => setTrade((x) => void (x.quoteSeq = v ?? 1))} />
        <Num label="Next invoice number" value={t.invoiceSeq} min={1} dp={0} required hint={numberFor('invoice', t.invoiceSeq)} onChange={(v) => setTrade((x) => void (x.invoiceSeq = v ?? 1))} />
      </div>
      <div>
        <div className="section-title">Payment details</div>
        <p className="small muted" style={{ margin: 0 }}>Printed on every invoice.</p>
      </div>
      <PayBoxes value={t} onChange={setTrade} />
    </Part>
  )
}

function Prices() {
  const n = useStore((x) => Object.values(x.settings.trade?.prices ?? {}).filter((p) => p.cost !== undefined).length)
  return (
    <Part id="prices" icon={<Tags size={19} />} title="Your price list" say={n ? `${n} thing${n === 1 ? ' has' : 's have'} a price` : 'What you pay for things and how long they take to fit. Nothing has a price yet'}>
      <PriceList />
    </Part>
  )
}

/** Wording kept from certificates, to look through and take out what is not wanted again. */
function Wording() {
  const phrases = useStore((x) => x.settings.phrases)
  const [open, setOpen] = useState<string | null>(null)
  const keys = Object.keys(phrases ?? {}).filter((k) => phrases![k].length)
  const n = keys.reduce((a, k) => a + phrases![k].length, 0)
  return (
    <Part id="certs" icon={<FileText size={19} />} title="Wording for certificates" say={n ? `${n} piece${n === 1 ? '' : 's'} of wording kept, and offered on the next one` : 'What you type on certificates is kept and offered again. Nothing yet'}>
      <p className="small muted">What you type in the longer boxes and on observations is offered again on the next certificate. Take out anything you do not want offered.</p>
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
                <button type="button" className="icon-btn sm" aria-label={`Forget “${t.slice(0, 40)}”`} onClick={() => st().changeSettings('It will not be offered again', (s) => void forget(s, k, t))}>
                  <X size={14} />
                </button>
              </div>
            ))}
        </div>
      ))}
    </Part>
  )
}

/** Dark or light, and whether the app may remark on wiring that looks unusual. */
function Looks() {
  const theme = useStore((x) => x.settings.theme)
  const hints = useHints()
  return (
    <Part id="looks" icon={<SunMoon size={19} />} title="How it looks, and what it tells you" say={said([theme === 'light' ? 'Light' : 'Dark', hints ? 'says when something looks wrong' : 'takes your wiring as you draw it'], '')}>
      <Seg
        value={theme}
        onChange={(v) => st().setSettings((d) => void (d.theme = v))}
        options={[
          {
            value: 'dark',
            label: (
              <>
                <Moon size={15} /> Dark
              </>
            ),
          },
          {
            value: 'light',
            label: (
              <>
                <Sun size={15} /> Light
              </>
            ),
          },
        ]}
      />
      <Toggle label="Tell me when something looks wrong" checked={hints} onChange={(v) => st().setSettings((s) => void (s.hints = v))} />
      <div className="tiny muted">Off: cables, switching and routes are taken just as you draw them, with nothing marked or questioned. On: anything unusual is pointed out on the plan and in the panels. Test results and the design figures for each circuit are not affected.</div>
    </Part>
  )
}
