// The frame round every page: the logo, the menu, the bar along the top, what somebody is clocked in to, and
// whatever is open over the page.

import { ArrowLeft, Bell, Ellipsis, MessageSquareText, Moon, Plus, Search, Sparkles, Sun } from 'lucide-react'
import { Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import { readAbout, useOn } from './data/acts'
import { freshen, onTrouble, theHost, useMe, useRow, useRows } from './data/store'
import { running } from './model/when'
import { useCounts } from './ui/counts'
import { Logo } from './ui/brand'
import { Held } from './ui/drag'
import { Guard } from './ui/Guard'
import { Btn, cls, Face, useDay, useNow } from './ui/kit'
import { back, canGoBack, go, hush, open, Opened, say, shutOne, useNav } from './ui/nav'
import { ToUpload, UpLine, UpTop } from './ui/Uploads'
import { phoneWays, titleOf, toEProject, type Way, waysFor } from './ui/ways'
import { Alerts } from './pages/Alerts'
import { FeedbackStrip, GiveFeedback } from './pages/Feedback'
import { Find, QuickAdd } from './pages/QuickAdd'
import { ClockOff } from './pages/later'
import { PAGES } from './pages'

function OnNow({ bar }: { bar?: boolean }) {
  const on = useOn()
  const job = useRow('jobs', on?.job_id)
  const now = useNow(1000)
  if (!on) return null
  return (
    <div className={bar ? 'cp-bar-on' : 'cp-strip'}>
      <span className="cp-live" />
      <button type="button" className="cp-grow" onClick={() => (job ? go('job', { id: job.id }) : go('home'))}>
        <div className="cp-b cp-cut">{job ? job.title || job.number : 'Clocked in'}</div>
        <div className="cp-xs cp-num cp-2 cp-cut">
          {running(now - Date.parse(on.starts))}
          {job && ` · ${job.number}`}
        </div>
      </button>
      <Btn small onClick={() => open(<ClockOff />)}>
        Clock out
      </Btn>
    </div>
  )
}

function Bellring() {
  const n = useCounts().alerts
  return (
    <button type="button" className="cp-round" aria-label={n ? `Notifications: ${n} unread` : 'Notifications'} title="Notifications" onClick={() => open(<Alerts />)}>
      <Bell size={19} />
      {n > 0 && <span className="cp-dot">{n > 99 ? '99+' : n}</span>}
    </button>
  )
}

/** What they think of the app, one press away on every page. Where there is something new to read about it, to that. */
function Say({ phone }: { phone?: boolean }) {
  const me = useMe()
  const n = useCounts().feedback
  const press = () => (me.boss || n ? go('feedback') : open(<GiveFeedback />))
  const name = n ? `App feedback: ${n} new` : me.boss ? 'App feedback' : 'Give feedback about the app'
  return phone ? (
    <button type="button" className="cp-round cp-top-say" aria-label={name} title="App feedback" onClick={press}>
      <MessageSquareText size={20} />
      {n > 0 && <span className="cp-dot">{n}</span>}
    </button>
  ) : (
    <button type="button" className="cp-btn mini cp-bar-say" aria-label={name} onClick={press}>
      <MessageSquareText size={16} />
      <span>Feedback</span>
      {n > 0 && <span className="cp-count">{n}</span>}
    </button>
  )
}

const still = () => () => {}
const none = () => undefined
/** The AI, where whoever is signed in has it, and how it stands. */
function useAi() {
  const { ai } = theHost()
  const is = useSyncExternalStore(ai?.watch ?? still, ai?.now ?? none)
  return ai && is ? { ...ai, ...is } : undefined
}
/** One press away on every page, as it can be asked about whatever is on the screen. */
function AskAi({ phone }: { phone?: boolean }) {
  const ai = useAi()
  if (!ai) return null
  const open = ai.up === 'open'
  return (
    <button
      type="button"
      className={phone ? 'cp-top-ai' : cls('cp-btn mini cp-bar-ai', open && 'on')}
      aria-label={`Ask AI${ai.busy ? ': it is at work' : ai.news ? ': it has answered' : ''}`}
      aria-expanded={open}
      onClick={open ? ai.away : ai.open}
    >
      <Sparkles size={phone ? 18 : 16} className={cls(ai.busy && 'cp-beat')} />
      {phone ? 'AI' : <span>Ask AI</span>}
      {ai.news && !open && <i />}
    </button>
  )
}

export function Shell({ night, flip }: { night: boolean; flip: () => void }) {
  const me = useMe()
  const { at, sheets, toasts } = useNav()
  const ai = useAi()
  useDay()
  const counts = useCounts()
  const main = useRef<HTMLElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const groups = waysFor(me.boss)
  const host = theHost()
  const who = useRow('staff', me.id)
  useEffect(() => onTrouble((w, kept) => say(w, kept && { name: 'View', act: () => open(<ToUpload />) }, true)), [])
  // Ctrl and K, or a / when nothing is being typed, to search
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select')
      if (useNav.getState().sheets.length || !(((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing))) return
      e.preventDefault()
      open(<Find />)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  // each page is started at its top, and somebody listening to the page is taken to it
  const first = useRef(true)
  useEffect(() => {
    main.current?.scrollTo(0, 0)
    if (first.current) first.current = false
    else {
      main.current?.focus({ preventScroll: true })
      // a page that has been gone to is there to be seen
      theHost().ai?.aside()
    }
  }, [at.page, at.id])
  useEffect(freshen, [at.page, at.id, at.tab])
  useEffect(() => {
    if (frame.current) frame.current.inert = sheets.length > 0
  }, [sheets.length])
  // where they are is always in view in the menu down the side, which on a small screen is longer than there is room for
  useEffect(() => void rail.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }), [at.page])
  // gone to see for themselves what they were told about. The calendar shows more than the one thing, so that is left to be read
  const alerts = useRows('alerts')
  useEffect(() => readAbout((a) => (a.page === 'job' ? at.page === 'job' && at.id === a.ref : a.kind === 'handover' && me.boss ? (at.page === 'person' && at.tab === 'kit' && at.id === a.ref) || (at.page === 'kit' && at.tab === 'lists') : a.page === 'papers' ? at.page === 'papers' || (at.page === 'me' && at.tab === 'papers') : a.page === at.page && a.page !== 'calendar')), [at, alerts])
  const here = (w: Way) => w.page === at.page || !!w.has?.includes(at.page)
  const phone = phoneWays(me.boss)
  // the page kept from before the app was loaded again can be one that this version does not have
  const PageNow = PAGES[at.page] ?? PAGES.home
  const deep = at.page === 'job' || at.page === 'client' || at.page === 'person' || (at.page !== 'more' && !phone.some((w) => w?.page === at.page))
  const more = groups.flatMap((g) => g.ways).filter((w) => !phone.includes(w)).reduce((n, w) => n + (w.count ? counts[w.count] : 0), 0)
  return (
    <>
      <div className="cp-frame" ref={frame}>
        <aside className="cp-rail" onClickCapture={ai?.aside}>
          <button type="button" className="cp-rail-logo" onClick={() => go('home')} aria-label="Certiphase Electrical: dashboard">
            <Logo />
            <span>
              <b>Certiphase</b>
              <span>Electrical</span>
            </span>
          </button>
          <div className="cp-rail-ways" ref={rail}>
            {groups.map((g) => (
              <nav className="cp-nav" key={g.name} aria-label={g.name}>
                <h2>{g.name}</h2>
                {g.ways.map((w) => (
                  <button type="button" key={w.page} className={cls(here(w) && 'on')} aria-current={here(w) ? 'page' : undefined} onClick={() => go(w.page)}>
                    <w.icon size={17} strokeWidth={1.9} />
                    {w.name}
                    {w.count && counts[w.count] > 0 && <span className="cp-count">{counts[w.count]}</span>}
                  </button>
                ))}
              </nav>
            ))}
          </div>
          <div className="cp-rail-foot">
            <UpLine rail />
            {host.back && !host.bar && (
              <nav className="cp-nav" aria-label="EProject">
                <button type="button" onClick={toEProject}>
                  <ArrowLeft size={17} strokeWidth={1.9} />
                  Back to EProject
                </button>
              </nav>
            )}
          </div>
        </aside>
        {/* along the top of a computer */}
        <header className="cp-bar">
          <button type="button" className="cp-bar-find" onClick={() => open(<Find />)}>
            <Search size={16} />
            <span className="cp-cut">{me.boss ? 'Search jobs, clients and certificates' : 'Search jobs'}</span>
            <kbd>/</kbd>
          </button>
          <span className="cp-grow" />
          <OnNow bar />
          <Say />
          <AskAi />
          <Btn small onClick={() => open(<QuickAdd />)}>
            <Plus size={16} />
            New
          </Btn>
          <button type="button" className="cp-round" onClick={flip} aria-label={night ? 'Switch to light mode' : 'Switch to dark mode'} title={night ? 'Light mode' : 'Dark mode'}>
            {night ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Bellring />
          <button type="button" className="cp-bar-me" title={me.name} onClick={() => go(me.boss ? 'person' : 'me', me.boss ? { id: me.id } : {})}>
            <Face who={me.id} />
            <span>
              <span className="cp-b cp-sm">{me.name}</span>
              <span className="cp-xs cp-3">{who?.title || (me.boss ? 'Creator' : 'Employee')}</span>
            </span>
          </button>
        </header>
        {/* along the top of a phone */}
        <header className="cp-top">
          <button type="button" className="cp-top-logo" onClick={() => go('home')} aria-label="Certiphase Electrical: dashboard">
            <Logo />
          </button>
          {deep && (
            <button type="button" className="cp-round" onClick={() => (canGoBack() ? back() : go('home'))} aria-label="Back">
              <ArrowLeft size={20} />
            </button>
          )}
          <h1 className="cp-grow cp-cut">{titleOf(at.page, me.boss)}</h1>
          <button type="button" className="cp-round" onClick={() => open(<Find />)} aria-label="Search">
            <Search size={20} />
          </button>
          {/* what they think of the app is under More as well: where there is an AI, its button has the place of that here */}
          {ai ? <AskAi phone /> : <Say phone />}
          <UpTop tight={deep || !!ai} />
          <Bellring />
          {!deep && (
            <button type="button" className="cp-round cp-top-me" onClick={() => go(me.boss ? 'person' : 'me', me.boss ? { id: me.id } : {})} aria-label={me.name}>
              <Face who={me.id} />
            </button>
          )}
        </header>
        <main className="cp-main" ref={main} tabIndex={-1}>
          <Guard key={`${at.page}${at.id ?? ''}`}>
            <PageNow />
            {/* an employee's dashboard has a card for it, and its own page needs no telling */}
            {at.page !== 'feedback' && (me.boss || at.page !== 'home') && <FeedbackStrip />}
          </Guard>
        </main>
        {/* an employee's dashboard says it already */}
        {(me.boss || at.page !== 'home') && <OnNow />}
        {ai?.up && (
          <div className={cls('cp-ai', ai.up)}>
            <Guard gone={ai.away}>
              <Suspense fallback={null}>
                <ai.Chat />
              </Suspense>
            </Guard>
          </div>
        )}
        <nav className="cp-tabs" aria-label="Main" onClickCapture={ai?.aside}>
          {phone.map((w) =>
            w ? (
              <button type="button" key={w.page} className={cls('cp-tab', here(w) && 'on')} aria-current={here(w) ? 'page' : undefined} onClick={() => go(w.page)}>
                <w.icon size={20} strokeWidth={1.9} />
                {w.name}
                {w.count && counts[w.count] > 0 && <span className="cp-dot">{counts[w.count]}</span>}
              </button>
            ) : (
              <button type="button" key="add" className="cp-tab plus" aria-label="New" onClick={() => open(<QuickAdd />)}>
                <i>
                  <Plus size={20} />
                </i>
              </button>
            ),
          )}
          <button type="button" className={cls('cp-tab', (at.page === 'more' || !phone.some((w) => w && here(w))) && 'on')} onClick={() => go('more')}>
            <Ellipsis size={20} strokeWidth={1.9} />
            More
            {more > 0 && <span className="cp-dot">{more}</span>}
          </button>
        </nav>
      </div>
      {sheets.map((s) => (
        <div key={s.key} style={{ display: 'contents' }}>
          <Guard gone={() => shutOne(s.key)}>
            <Opened value={s.key}>{s.node}</Opened>
          </Guard>
        </div>
      ))}
      <Held />
      <div className="cp-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.key} className={cls('cp-toast', t.bad && 'bad')}>
            <span className="cp-grow">{t.words}</span>
            {t.press && (
              <button
                type="button"
                onClick={() => {
                  t.press!.act()
                  hush(t.key)
                }}
              >
                {t.press.name}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  )
}
