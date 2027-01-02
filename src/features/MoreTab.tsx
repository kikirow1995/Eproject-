// What there is on a job beside its drawing: who it is for and where, its prices, its files and photos, and sending it to
// somebody. And the tools, which belong to no job at all.

import { Armchair, Calculator, ChevronLeft, CirclePlay, ClipboardList, DraftingCompass, FolderInput, FolderOpen, Images, ListChecks, MessageSquareWarning, Package, PoundSterling, Printer, Search, Send, SlidersHorizontal, Workflow } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { accountsOn } from '../account/config'
import { JobThere } from '../account/Sides'
import { useAccount } from '../account/state'
import { inOneLine } from '../model/address'
import { equipmentOf } from '../model/assets'
import { alsoBy, tidyNumber } from '../model/jobno'
import { invoiceStep, paperId, papersOf, setStage, sumsFor } from '../model/papers'
import { JOB_STATUSES, overall } from '../model/progress'
import { emptyPages } from '../model/share'
import { setBuildKind, setPremises } from '../model/site'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { JobStatus, Project } from '../model/types'
import { openTourMenu } from '../tour/state'
import { CompanyStrip, Logo } from '../ui/Company'
import { Field, Fold, Num, Seg, Select, Text } from '../ui/kit'
import { UndoRedo } from '../ui/Undo'
import { BookedFor } from './Booking'
import { DrawingsView } from './Drawings'
import { tellUs } from './feedback'
import { FilesView } from './Files'
import { JobWho } from './JobBoxes'
import { jobMenu, openSettings, run } from './jobs'
import { invoiceIs, trade } from './papers'
import { PhotosView } from './Photos'
import { PricesView } from './Prices'
import { ShareView } from './Share'
import { Reach } from './Who'

type View = NonNullable<ReturnType<typeof useUi>['moreView']>

const VIEW_TITLE: Record<View, string> = {
  menu: 'More',
  project: 'Build details',
  files: 'Files on this build',
  photos: 'Photos',
  prices: 'Materials and prices',
  // the name this page went by before prices were on it
  materials: 'Materials and prices',
  drawings: 'Drawings to print',
  share: accountsOn ? 'Send to a customer or engineer' : 'Share with the client',
}

/** What is the electrician's own, and is not on a copy handed to a client. */
const OWN: View[] = ['prices', 'materials', 'share']

/** The headings of the menu, and what is under each. */
function Tiles({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="col gap8">
      <h2 className="section-title" style={{ margin: 0 }}>
        {title}
      </h2>
      <div className="tiles">{children}</div>
    </section>
  )
}

/** `phone`: it is on the menu down the side wherever there is one, so it is only wanted here on a phone. */
function Tile(props: { icon: ReactNode; title: string; text: string; onClick: () => void; badge?: ReactNode; tone?: string; tour?: string; phone?: boolean }) {
  return (
    <button className={`tile ${props.phone ? 'phone-only' : ''}`} onClick={props.onClick} data-tour={props.tour}>
      <span className="tile-ico" style={props.tone ? { color: props.tone, background: `color-mix(in srgb, ${props.tone} 14%, transparent)` } : undefined}>
        {props.icon}
      </span>
      <span className="tile-text">
        <b>{props.title}</b>
        <span>{props.text}</span>
      </span>
      {props.badge !== undefined && props.badge !== 0 && props.badge !== '' && <span className="tile-badge">{props.badge}</span>}
    </button>
  )
}

export function MoreTab() {
  const p = useProject()
  const ui = useUi()
  const ro = useStore(readOnly)
  const customer = useAccount((s) => s.me?.role) === 'customer'
  const { mutate, setUi, jump } = useStore.getState()
  const view: View = ro && ui.moreView && OWN.includes(ui.moreView) ? 'menu' : ui.moreView && ui.moreView in VIEW_TITLE ? ui.moreView : 'menu'
  // nothing is drawn on this job: leave out what only a drawing can answer
  const bare = !!p.only
  const setView = (v: View) => setUi({ moreView: v })
  // on a copy to look round, what there is none of is left out
  const none = p.shared ? [...emptyPages(p), ...(p.photos?.length ? [] : ['photos'])] : []
  const pct = p.progress?.stages.length ? Math.round(overall(p.progress)) : undefined
  const days = p.progress?.days.length ?? 0
  const papers = papersOf(p).length
  const kit = equipmentOf(p).length
  const title = view === 'menu' ? p.name : view === 'prices' && p.only === 'paper' ? 'Quote and invoice' : VIEW_TITLE[view]

  return (
    <>
      <div className="topbar">
        {view !== 'menu' && (
          <button className="btn ghost" onClick={() => setView('menu')} aria-label="Back to More" style={{ paddingLeft: 6 }}>
            <ChevronLeft size={18} /> More
          </button>
        )}
        <div className="title ellipsis">{title}</div>
        <span className="grow" />
        <UndoRedo />
      </div>
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 900 }}>
          <CompanyStrip phone ask />
          {view === 'menu' && (
            <>
              <Tiles title={ro ? 'On this build' : 'This build'}>
                <Tile phone icon={<Search size={20} />} title="Find anything" text="One box that looks through all of it" onClick={() => setUi({ explorer: true, findFocus: true })} tour="tile-find" />
                <Tile icon={<ListChecks size={20} />} title={ro ? 'The details' : 'Build details'} text={[p.client.name.trim(), inOneLine(p.siteAddress)].filter(Boolean).join(' · ') || (ro ? 'Where it is, and who did it' : 'Who it is for, where it is and the day it is booked in for')} onClick={() => setView('project')} tone="var(--accent)" tour="tile-details" />
                {!ro && <Tile icon={<PoundSterling size={20} />} title={p.only === 'paper' ? 'Quote and invoice' : 'Materials and prices'} text={papers ? `${papers === 1 ? 'A quote or an invoice' : `${papers} quotes and invoices`} on it so far` : 'What to order, a quote and an invoice'} onClick={() => setView('prices')} tone="var(--ok)" tour="tile-prices" />}
                {/* with nothing drawn, the menu down the side leaves it out */}
                {!none.includes('progress') && !(ro && bare) && <Tile phone={!bare} icon={<ClipboardList size={20} />} title={ro ? 'Progress' : 'Progress and daily log'} text={pct !== undefined ? `${pct}% of the build done` : days ? `${days} day${days === 1 ? '' : 's'} in the log` : 'How far on it is, and what was done each day'} onClick={() => jump({ tab: 'progress' })} tone="var(--blue)" tour="tile-progress" />}
                <Tile icon={<FolderOpen size={20} />} title="Files" text={ro ? 'Certificates, photos and drawings, all in one place' : 'Certificates, quotes, photos and drawings, all in one place'} onClick={() => setView('files')} tone="var(--accent)" tour="tile-files" />
                {!none.includes('photos') && <Tile icon={<Images size={20} />} title="Photos" text={p.photos?.length ? 'Each with what it is of' : 'Boards, cable runs and faults, kept with what they are of'} badge={p.photos?.length} onClick={() => setView('photos')} tone="#38bdf8" tour="tile-photos" />}
                {!none.includes('assets') && (!bare || p.assets.length > 0) && <Tile phone={!bare} icon={<Package size={20} />} title="Assets" text={p.assets.length && !kit ? 'Each piece of furniture, its number and where it is' : 'Every piece of equipment, its number, service dates and where it is'} onClick={() => jump({ tab: 'assets' })} badge={kit} tone="var(--blue)" tour="tile-assets" />}
                {!bare && <Tile icon={<Printer size={20} />} title="Drawings to print" text="A plan of each floor, and the chart for the board door" onClick={() => setView('drawings')} tour="tile-drawings" />}
                {!ro && <Tile icon={<Send size={20} />} title={VIEW_TITLE.share} text={accountsOn ? 'Choose them from your list, and see who has it' : 'A read-only copy they can walk round and search'} onClick={() => setView('share')} tone="var(--accent)" tour="tile-share" />}
                {bare && !ro && (
                  <Tile
                    icon={<DraftingCompass size={20} />}
                    title="Draw it"
                    text="Draw the building, wire it and walk round it. What is on the build already stays as it is"
                    onClick={() => {
                      mutate((d) => void delete d.only)
                      setUi({ tab: 'model' })
                    }}
                    tone="var(--accent)"
                    tour="tile-build"
                  />
                )}
                {!ro && <Tile icon={<FolderInput size={20} />} title="Copy it, back it up, file it away" text="And its folder, its stage, or deleting it" onClick={() => jobMenu([p.id])} tour="tile-job" />}
              </Tiles>
              <Tiles title={ro ? 'And' : 'Tools and settings'}>
                {!customer && <Tile icon={<Armchair size={20} />} title="Library" text="Furniture, appliances, finishes and building parts, and your own" onClick={() => jump({ screen: 'things', thingId: undefined })} />}
                {!customer && <Tile icon={<Calculator size={20} />} title="Calculators" text="Cable size, volt drop, highest Zs, maximum demand and more" onClick={() => jump({ screen: 'tools' })} />}
                <Tile icon={<Workflow size={20} />} title="Working diagrams" text="Lighting and control circuits you can switch on and watch" onClick={() => jump({ tab: 'circuits', labId: 'home' })} tone="#f472b6" tour="tile-lab" />
                {!ro && <Tile icon={<SlidersHorizontal size={20} />} title="Settings" text="Your company, engineers, instruments and prices. Light or dark" onClick={() => openSettings()} tour="tile-settings" />}
                {!ro && <Tile phone icon={<CirclePlay size={20} />} title="Demos" text="Watch how everything is done, a part at a time" onClick={() => void openTourMenu()} />}
                <Tile icon={<MessageSquareWarning size={20} />} title="Feedback" text="Something wrong with the app, or an idea for it? Say so" onClick={() => tellUs()} tone="var(--bad)" tour="tile-feedback" />
              </Tiles>
            </>
          )}

          {view === 'project' && (ro ? <ReadOnlyDetails p={p} customer={customer} /> : <Details key={p.id} p={p} />)}
          {view === 'files' && <FilesView />}
          {view === 'photos' && <PhotosView />}
          {(view === 'prices' || view === 'materials') && <PricesView />}
          {view === 'drawings' && <DrawingsView />}
          {view === 'share' && <ShareView />}
        </div>
      </div>
    </>
  )
}

const PREMISES = { domestic: 'Domestic', commercial: 'Commercial', industrial: 'Industrial', other: 'Other' } as const

/**
 * The number that everything about it goes by, in both apps. It is the app's to give, and can be another: it is kept as it is left, and not at
 * every key, as the job in Certiphase goes by it too.
 */
function JobNumber({ p }: { p: Project }) {
  const { mutate } = useStore.getState()
  const others = useStore((s) => alsoBy(s.index, p.ref, p.id).join(', '))
  const [typed, setTyped] = useState<string>()
  const keep = () => {
    const said = tidyNumber(typed ?? p.ref)
    setTyped(undefined)
    if (said !== p.ref) mutate((d) => void (d.ref = said))
  }
  return (
    <Field label="Job number" hint={others ? `Also the number of ${others}.` : p.ref || p.example ? undefined : 'You are given one as soon as there is a signal.'}>
      <input value={typed ?? p.ref} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} onBlur={keep} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </Field>
  )
}

/** What the job is called, how far it has got, who it is for and where it is. */
function Details({ p }: { p: Project }) {
  const { mutate, toastUndo } = useStore.getState()
  const bare = !!p.only
  const owed = p.status === 'paid' ? papersOf(p).find((q) => q.invoice?.sent && invoiceStep(q, sumsFor(p, q, 'invoice', trade().prices).total) !== 'paid') : undefined
  return (
    <>
      <div className="card col gap12">
        <div className="section-title">The build</div>
        <div className="grid c2">
          <Text label="Name" value={p.name} onChange={(v) => mutate((d) => void (d.name = v), 'pn')} />
          <JobNumber p={p} />
          <Select<JobStatus | ''>
            label="Where it has got to"
            value={p.status ?? ''}
            onChange={(v) => {
              let paid: string[] = []
              mutate((d) => void (paid = setStage(d, v || undefined, trade()).map((q) => q.invoice!.number)))
              if (paid.length) toastUndo(paid.length === 1 ? `Invoice ${paid[0]} is paid with it` : `${paid.length} invoices are paid with it`)
            }}
            options={[{ value: '', label: 'Not set' }, ...JOB_STATUSES.map((x) => ({ value: x.id, label: x.label }))]}
          />
          <Field label="Booked in for">
            <BookedFor m={p} />
          </Field>
        </div>
        <JobThere id={p.id} />
        {owed && (
          <div className="note-line soft">
            <span>Invoice {owed.invoice!.number} is still down as not paid.</span>
            <button className="btn sm" onClick={() => run(invoiceIs({ job: p.id, paper: paperId(owed), kind: 'invoice' }, owed.invoice!.number, 'paid'))}>
              Mark it paid
            </button>
          </div>
        )}
      </div>
      <div className="card col gap12">
        <div className="section-title">Who it is for, and where</div>
        <JobWho p={p} />
      </div>
      <div className="card col gap12">
        <Fold title="More about the build" say={[PREMISES[p.premises], bare ? (p.only === 'paper' ? 'only a quote or an invoice' : 'certificates only') : p.kind === 'site' ? 'a site of several buildings' : 'one building', p.occupier?.trim() && `occupied by ${p.occupier}`].filter(Boolean).join(' · ')}>
          <div className="grid c2">
            <Text label="Occupier" value={p.occupier} onChange={(v) => mutate((d) => void (d.occupier = v), 'po')} />
            <Select label="Type of premises" value={p.premises} onChange={(v) => mutate((d) => setPremises(d, v))} options={(Object.keys(PREMISES) as (keyof typeof PREMISES)[]).map((k) => ({ value: k, label: PREMISES[k] }))} />
            <Select<'' | 'certs' | 'paper'>
              label="What this build is for"
              value={p.only ?? ''}
              onChange={(v) => mutate((d) => void (v ? (d.only = v) : delete d.only))}
              options={[
                { value: '', label: 'A drawing to build and wire, with its certificates' },
                { value: 'certs', label: 'Certificates only' },
                { value: 'paper', label: 'Only a quote or an invoice' },
              ]}
              hint={bare ? 'The pages for drawing, wiring and testing are put away. Nothing on them is lost.' : undefined}
            />
            {!bare && (
              <Select<'house' | 'site'>
                label="A house, or a site"
                value={p.kind ?? 'house'}
                onChange={(v) => {
                  mutate((d) => setBuildKind(d, v))
                  toastUndo(v === 'site' ? 'Now a site: add buildings and roads on the site plan' : 'Now a house or single building')
                }}
                options={[
                  { value: 'house', label: 'A house or single building' },
                  { value: 'site', label: 'A site of several buildings' },
                ]}
                hint="Nothing drawn is lost either way"
              />
            )}
            {!bare && <Num label="Cable slack allowance" unit="%" value={p.slackPct} min={0} required hint="Added to the lengths drawn, for terminations and routing" onChange={(v) => mutate((d) => void (d.slackPct = v!), 'ps')} />}
          </div>
        </Fold>
      </div>
      <div className="card col gap12">
        <Text label="Notes about the build" value={p.notes} area rows={4} onChange={(v) => mutate((d) => void (d.notes = v), 'pnotes')} />
      </div>
    </>
  )
}

/** What a client's copy says about the job and who it came from. */
function ReadOnlyDetails({ p, customer }: { p: Project; customer: boolean }) {
  const by = p.shared?.by
  const theme = useStore((s) => s.settings.theme)
  const said: [string, string][] = [
    ['Name', p.name],
    ['Job number', p.ref],
    ['Address', inOneLine(p.siteAddress, p.sitePostcode)],
    ['Client', p.client.name],
  ]
  return (
    <>
      <div className="card col gap8">
        <div className="section-title">{p.shared ? 'This build' : 'The build'}</div>
        <dl className="kv">
          {said
            .filter(([, x]) => x.trim())
            .map(([what, x]) => (
              <div key={what} style={{ display: 'contents' }}>
                <dt>{what}</dt>
                <dd>{x}</dd>
              </div>
            ))}
        </dl>
      </div>
      {by && (by.name || by.phone || by.email) && (
        <div className="card col gap12">
          <div className="section-title">{p.shared?.look ? 'Who shared it' : 'Your electrician'}</div>
          <div className="row" style={{ gap: 12 }}>
            {by.logo && <Logo src={by.logo} name={by.name} />}
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="bold">{by.name}</div>
              {by.website && <div className="small muted ellipsis">{by.website}</div>}
            </div>
          </div>
          <Reach phone={by.phone} email={by.email} />
        </div>
      )}
      <div className="card col gap12">
        <div className="section-title">{p.shared ? 'This copy' : 'How it looks'}</div>
        {p.shared && <p className="small muted">It is to look at, and nothing on it can be changed. {p.shared.look ? 'It shows the build as it stood when it was shared with you.' : customer ? 'It is brought up to date whenever they share it again.' : 'It shows the build as it stood when it was sent to you, and does not update itself: ask for a new copy when work has moved on.'}</p>}
        <Seg
          value={theme}
          onChange={(v) => useStore.getState().setSettings((s) => void (s.theme = v))}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
        />
      </div>
    </>
  )
}
