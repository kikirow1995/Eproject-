import { Activity, Armchair, ArrowLeft, CirclePlay, CircuitBoard, ClipboardCheck, ClipboardList, DraftingCompass, Ellipsis, Eye, Files, FileText, Film, FlaskConical, Folders, GraduationCap, Home as HomeIcon, Inbox, Library, Lock, MessageSquareWarning, NotebookText, Package, Search, Settings as SettingsIcon, Share2, Sparkles, UserRound, Users, Wrench, X, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Home } from './features/Home'
import { JobSheets } from './features/JobSheets'
import { emptyPages, jobsToDo, openCount, overall } from './model/job'
import { besidePage, closeAi, openAi, putAway, unfinished, useAi, useAsk } from './ai/state'
import { lookedAt, readOnly, useStore, type Tab, type UI } from './model/store'
import { ErrorBoundary, PopUp } from './ui/ErrorBoundary'
import { Hosts } from './ui/Hosts'
import { dialogOpen, fmtDate, Modal } from './ui/kit'
import { TourHost, openTourMenu, useTour } from './tour/state'
import { fetchTheRest, soon, twice } from './ui/lazy'
import { Loading } from './ui/Loading'
import { NewerLine } from './ui/NewerLine'
import { doneImporting, useImporting } from './certs/importing'
import { tellUs, useTelling } from './features/feedback'
import { worksHere } from './features/jobs'
// always to hand: it is wanted most when something will not load
import FeedbackSheet from './features/FeedbackSheet'
import { doneSending, useSending } from './features/sending'
import { askNoMore, useFine, useSeen, watchFaults } from './features/faultList'
import { doneSharing, useShareNote } from './features/shareNote'
import { dropShot, useShot } from './features/shot'
import { doneSendingCert, useSendingCert } from './certs/sending'
import { Logo, useCompany } from './ui/Company'
import { useSide, setSide } from './account/side'
import { doneAsking, doneSaying, learns, onTeam, useAccount, type Role } from './account/state'
import { Sides, toCertiphase } from './account/Sides'
import { Waiting } from './account/TeamBits'
import { useTry } from './try/state'

// what is fetched ahead goes by who is here. At the sign-in page that could be anybody, and what any of them would come in to is on its way
const who = () => useAccount.getState().me?.role
const isCreator = () => who() === 'creator'
const mayBeCustomer = () => !who() || who() === 'customer'

// Home comes with the app; every other page follows it, the ones used most first
const ModelTab = soon(() => import('./features/ModelTab').then((m) => m.ModelTab))
// near the front, for whoever has it: it is a press away from every page, and its things are read ready for it as well
const CertiphaseScreen = __ACCOUNTS__
  ? soon(
      () => import('./account/Certiphase').then((m) => (m.warm(), m.default)),
      Waiting,
      () => onTeam(useAccount.getState().me),
    )
  : () => null
const CircuitsTab = soon(() => import('./features/CircuitsTab').then((m) => m.CircuitsTab))
const TestTab = soon(() => import('./features/TestTab').then((m) => m.TestTab))
const CertsTab = soon(() => import('./certs/CertsTab').then((m) => m.CertsTab))
const NotesTab = soon(() => import('./features/NotesTab').then((m) => m.NotesTab))
const JobsTab = soon(() => import('./features/JobsTab').then((m) => m.JobsTab))
const MoreTab = soon(() => import('./features/MoreTab').then((m) => m.MoreTab))
const JobsScreen = soon(() => import('./features/Jobs').then((m) => m.JobsScreen), undefined, worksHere)
const DocumentsScreen = soon(() => import('./features/Documents').then((m) => m.DocumentsScreen), undefined, worksHere)
const LibraryScreen = soon(() => import('./certs/Library').then((m) => m.LibraryScreen), undefined, worksHere)
const ThingsScreen = soon(() => import('./features/things/Library').then((m) => m.ThingsScreen), undefined, worksHere)
const AssetsTab = soon(() => import('./features/AssetsTab').then((m) => m.AssetsTab))
const ProgressTab = soon(() => import('./features/ProgressTab').then((m) => m.ProgressTab))
const ToolsScreen = soon(() => import('./features/Tools').then((m) => m.ToolsScreen), undefined, worksHere)
const SettingsScreen = soon(() => import('./features/Settings').then((m) => m.SettingsScreen), undefined, worksHere)
const Lab = soon(() => import('./features/Lab').then((m) => m.default))
// only in the app at all where people sign in
const nothing = (): null => null
const Find = soon(() => import('./features/Find').then((m) => m.Find), nothing)
/** Over one of the app's own examples. Nobody's first page is one, so it is not in front of it. */
const ExampleBar = soon(() => import('./features/ExampleBar').then((m) => m.default), nothing)
const RequestsScreen = __ACCOUNTS__ ? soon(() => import('./account/Requests').then((m) => m.default)) : nothing
const PeopleScreen = __ACCOUNTS__ ? soon(() => import('./account/People').then((m) => m.default), undefined, isCreator) : nothing
const AccountScreen = __ACCOUNTS__ ? soon(() => import('./account/Account').then((m) => m.AccountScreen)) : nothing
const CustomerHome = __ACCOUNTS__ ? soon(() => import('./account/CustomerHome').then((m) => m.default), undefined, mayBeCustomer) : nothing
const FeedbackScreen = __ACCOUNTS__ ? soon(() => import('./account/Feedback').then((m) => m.default)) : nothing
const SharedScreen = __ACCOUNTS__ ? soon(() => import('./account/SharedScreen').then((m) => m.default), undefined, worksHere) : nothing
const LearningScreen = __ACCOUNTS__ ? soon(() => import('./learn/Learning').then((m) => m.default), undefined, () => learns(useAccount.getState().me)) : nothing
const FilmsScreen = __ACCOUNTS__ ? soon(() => import('./account/Films').then((m) => m.default), undefined, isCreator) : nothing
const TryScreen = __ACCOUNTS__ ? soon(() => import('./try/TryScreen').then((m) => m.default), undefined, isCreator) : nothing
/** What the Back of a phone does. It comes right behind the first page: until that is up there is nothing to go back to. */
const wayBack = () => twice(() => import('./platform/back'))
const ShareNote = lazy(() => twice(() => import('./features/ShareNote')))
const StepSheet = lazy(() => twice(() => import('./features/StepSheet')))
const WhySheet = lazy(() => twice(() => import('./features/WhySheet')))
const Explained = lazy(() => twice(() => import('./features/Explained')))
const AskHost = __ACCOUNTS__ ? lazy(() => twice(() => import('./account/AskFor'))) : nothing
const WordsHost = __ACCOUNTS__ ? lazy(() => twice(() => import('./account/SendLink'))) : nothing
const Chat = __ACCOUNTS__ ? lazy(() => twice(() => import('./ai/Chat'))) : nothing
const ImportHost = lazy(() => twice(() => import('./certs/ImportCerts')))
const SendPaperHost = lazy(() => twice(() => import('./features/SendPaper')))
const SendCertHost = lazy(() => twice(() => import('./certs/SendCert')))

/** What is on the device is being read. */
let opening = false

/** With nothing drawn, the ones there is a use for: only certificates, or only a quote or an invoice. */
const CERTS_ONLY: Tab[] = ['jobs', 'certs', 'notes', 'more']

/** The tabs of a job. On a phone some are along the bottom; the rest are reached from More. */
const TABS: { id: Tab; label: string; /** What somebody looking at a copy sees. */ client?: ReactNode; icon: ReactNode; phone?: boolean }[] = [
  // both words do not fit along the bottom of a phone
  { id: 'model', label: 'Model', client: <span>Look<span className="desk-only"> round</span></span>, icon: <DraftingCompass size={20} />, phone: true },
  { id: 'jobs', label: 'Jobs', icon: <ClipboardCheck size={20} />, phone: true },
  { id: 'circuits', label: 'Circuits', client: <span><span className="desk-only">Fuse board</span><span className="phone-only">Fuses</span></span>, icon: <CircuitBoard size={20} />, phone: true },
  { id: 'test', label: 'Test', client: 'Readings', icon: <Activity size={20} />, phone: true },
  { id: 'certs', label: 'Certs', icon: <FileText size={20} />, phone: true },
  { id: 'assets', label: 'Assets', icon: <Package size={20} /> },
  { id: 'progress', label: 'Progress', icon: <ClipboardList size={20} /> },
  { id: 'notes', label: 'Notes', icon: <NotebookText size={20} />, phone: true },
  { id: 'more', label: 'More', icon: <Ellipsis size={20} />, phone: true },
]

/** Pressed while that page is showing, its button goes to the start of it. */
const TOP: Partial<Record<UI['screen'], Partial<UI>>> = { tools: { calc: undefined }, jobs: { jobsAt: undefined }, library: { libKind: undefined, libView: 'certs', templateId: undefined }, learning: { lesson: undefined, slide: undefined }, things: { thingId: undefined } }

/** `who`: only for these, where people sign in. Without accounts there is nobody signed in, and it is not there. */
const SCREENS: { id: UI['screen']; label: ReactNode; icon: ReactNode; who?: Role[]; not?: Role[]; phone?: boolean }[] = [
  { id: 'jobs', label: 'Builds', icon: <Folders size={20} />, not: ['customer'], phone: true },
  { id: 'people', label: 'People', icon: <Users size={20} />, who: ['creator'], phone: true },
  { id: 'papers', label: <span><span className="desk-only">Documents</span><span className="phone-only">Docs</span></span>, icon: <Files size={20} />, not: ['customer'], phone: true },
  { id: 'library', label: 'Certs', icon: <Library size={20} />, not: ['customer'], phone: true },
  { id: 'things', label: 'Library', icon: <Armchair size={20} />, not: ['customer'] },
  { id: 'requests', label: 'Requests', icon: <Inbox size={20} />, who: ['creator', 'engineer', 'customer'], phone: true },
  { id: 'shared', label: <span><span className="desk-only">Shared</span><span className="phone-only">Shared jobs and notes</span></span>, icon: <Share2 size={20} />, who: ['creator', 'engineer'] },
  { id: 'learning', label: 'Learning', icon: <GraduationCap size={20} />, who: ['creator', 'engineer'] },
  { id: 'tools', label: 'Calculators', icon: <Wrench size={20} />, not: ['customer'] },
  { id: 'films', label: <span>Films<span className="phone-only"> and builds</span></span>, icon: <Film size={20} />, who: ['creator'] },
  { id: 'try', label: 'Try it out', icon: <FlaskConical size={20} />, who: ['creator'] },
  { id: 'feedback', label: 'Feedback', icon: <MessageSquareWarning size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'account', label: 'Account', icon: <UserRound size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={20} />, not: ['customer'] },
]

/** A way straight back to the page this one was jumped to from, or to the job that is open behind it. */
function BackBar({ inProject, theirs }: { inProject: boolean; /** The bar of another company's job is there, and goes back to where it was opened from. */ theirs?: boolean }) {
  const from = useStore((s) => s.ui.from)
  const screen = useStore((s) => s.ui.screen)
  const job = useStore((s) => s.project?.name)
  const { setUi } = useStore.getState()
  // over an example that a lesson opened, the example’s own bar has the way back to it
  if (theirs && (!from?.project || from.ui.screen === 'learning')) return null
  if (from)
    return (
      <div className="back-bar">
        <button className="back-to ellipsis" onClick={() => void wayBack().then((m) => m.goToPlace(from))}>
          <ArrowLeft size={16} /> <span className="ellipsis">Back to {from.label}</span>
        </button>
        <button className="icon-btn sm" onClick={() => setUi({ from: undefined })} aria-label="Stay here" title="Stay here">
          <X size={15} />
        </button>
      </div>
    )
  if (inProject || !job) return null
  return (
    <div className="back-bar">
      <button className="back-to ellipsis" onClick={() => setUi({ screen: 'project' })}>
        <ArrowLeft size={16} /> <span className="ellipsis">{screen === 'home' ? 'Carry on with' : 'Back to'} {job}</span>
      </button>
    </div>
  )
}

const openFind = (focus = true) => useStore.getState().setUi({ explorer: true, findFocus: focus })

/** Whoever has the Certiphase part as well as this one has a bar along the top of both, to go from one to the other. To anybody else there is only the one. */
export default function App() {
  const both = useAccount((s) => onTeam(s.me) && s.me!.role !== 'employee')
  if (!__ACCOUNTS__) return <Inside />
  return (
    <Sides both={both}>
      <Inside />
    </Sides>
  )
}

function Inside() {
  const ready = useStore((s) => s.ready)
  const screen = useStore((s) => s.ui.screen)
  const tab = useStore((s) => s.ui.tab)
  const hasProject = useStore((s) => !!s.project)
  const done = useStore((s) => (s.project?.progress?.stages.length ? Math.round(overall(s.project.progress)) : undefined))
  const only = useStore((s) => s.project?.only)
  const ro = useStore(readOnly)
  // the same as at the top of the Notes page: what is to be done, and what the app has pointed out that nobody has answered
  const toDo = useStore((s) => (s.project ? openCount(s.project) : 0))
  const seen = useSeen((s) => s.n)
  const todo = toDo + (ro ? 0 : seen)
  const jobs = useStore((s) => (s.project && !readOnly(s) ? jobsToDo(s.project) : 0))
  const shared = useStore((s) => s.project?.shared)
  const viewAs = useStore((s) => !!s.own)
  const bare = useStore((s) => (s.project && (s.project.shared || s.own) ? emptyPages(s.project).join() : ''))
  const company = useCompany()
  const lab = useStore((s) => !!s.ui.labId)
  const finding = useStore((s) => !!s.ui.explorer)
  const locked = useStore((s) => s.locked)
  const from = useStore((s) => (s.project?.example ? undefined : s.project?.from?.name))
  // one of the app's own examples, only looked at, has a strip of its own in the place of the bars here
  const sample = useStore(lookedAt)
  const example = useStore((s) => !!(s.own ?? s.project)?.example)
  const role = useAccount((s) => s.me?.role)
  const signedIn = useAccount((s) => !!s.me && !s.me.madeUp && s.me.role !== 'employee')
  const asks = useAccount((s) => s.asks)
  const told = useAccount((s) => s.told)
  const things = useAccount((s) => s.things)
  const shown = useAccount((s) => (s.shown ?? 0) + (s.written ?? 0))
  const team = useAccount((s) => onTeam(s.me))
  const offers = useAccount((s) => s.offers?.length)
  const learning = useAccount((s) => learns(s.me))
  const lessons = useAccount((s) => s.lessons)
  const fresh = useAccount((s) => !s.me?.membership || s.me.membership.status === 'none')
  const customer = role === 'customer'
  // somebody made up has neither the page they are chosen from nor the demos, which have a made-up world of their own
  const trying = useTry((s) => !!s.on)
  const [menu, setMenu] = useState(false)
  const sending = useSending((s) => !!s.at)
  const sendingCert = useSendingCert((s) => !!s.at)
  const importing = useImporting((s) => !!s.at)
  const telling = useTelling((s) => s.up)
  const passing = useShareNote((s) => !!s.what)
  const stepping = useShot((s) => !!s.shot)
  const fine = useFine((s) => !!s.on)
  const explained = useStore((s) => s.ui.explainId)
  const words = useAccount((s) => !!s.words)
  const asking = useAccount((s) => !!s.asking)
  const ai = useAsk()
  const aiUp = useAi((s) => s.up)
  const aiBusy = useAi((s) => !!s.busy)
  const aiNews = useAi((s) => !!s.news)
  // a demo of the pages starts each of its parts with none of them half used
  const pages = useTour((s) => s.pages)
  const { setUi } = useStore.getState()
  // it opens on the side that was asked for, or that it was on before it was loaded again
  const [landing, setLanding] = useState(() => team && useSide.getState().side === 'certiphase')
  useEffect(() => {
    if (!ready) return
    if (!landing) return setSide(screen === 'certiphase' && team ? 'certiphase' : 'eproject')
    toCertiphase()
    setLanding(false)
  }, [ready, landing, screen, team, setUi])
  // a link to it was followed while the app was open
  useEffect(() => useSide.subscribe((s, was) => void (s.side === 'certiphase' && was.side !== 'certiphase' && onTeam(useAccount.getState().me) && toCertiphase())), [])

  useEffect(() => {
    void wayBack().then((m) => m.startBack()).catch(() => {})
    if (opening || useStore.getState().ready) return
    opening = true
    void useStore
      .getState()
      .init()
      .finally(() => {
        opening = false
        void fetchTheRest()
      })
  }, [])

  useEffect(watchFaults, [])
  // each build is given its job number in the background, once this page is up
  useEffect(() => {
    const t = setTimeout(() => void import('./account/jobNumbers').then((m) => m.keepNumbered()).catch(() => {}), 1200)
    return () => clearTimeout(t)
  }, [])

  // whether they can have the AI is asked once they are in, and something it was in the middle of is gone on with
  useEffect(() => {
    if (!__ACCOUNTS__ || !ready || !signedIn) return
    if (ai && unfinished()) void import('./ai/chat').then((m) => m.pickUp()).catch(() => {})
    const t = setTimeout(() => void import('./ai/ask').then((m) => m.lookForAi()).catch(() => {}), 2500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each time somebody comes in
  }, [ready, signedIn])

  // Find and Undo are one key away, wherever you are
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      const mod = e.ctrlKey || e.metaKey
      if ((mod && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !mod && !e.altKey)) {
        const s = useStore.getState()
        // the Certiphase part finds its own things
        if (s.ui.screen === 'certiphase' || s.ui.calm) return
        // Find counts as a dialog itself, and the same keys put it away again
        if (!s.ready || (dialogOpen() && !s.ui.explorer)) return
        e.preventDefault()
        if (s.ui.explorer && mod) s.setUi({ explorer: false })
        else openFind()
        return
      }
      const key = e.key.toLowerCase()
      if (!mod || typing || (key !== 'z' && key !== 'y')) return
      const s = useStore.getState()
      // with nothing but the view there, nobody would see what was taken back
      if (s.ui.screen !== 'project' || !s.project || s.ui.calm) return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) s.redo()
      else s.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (landing) return <Waiting />
  if (!ready) return <Loading />

  // the page is all its own, under the bar with both of them on it
  if (screen === 'certiphase' && team)
    return (
      <>
        <ErrorBoundary leaveLabel="Go to EProject" onLeave={() => setUi({ screen: 'home' })} onTell={tellUs}>
          <CertiphaseScreen />
        </ErrorBoundary>
        {telling && <FeedbackSheet />}
        <Hosts />
      </>
    )

  const inProject = screen === 'project' && hasProject
  const fallback = <div className="page muted">Loading…</div>
  const screens = SCREENS.filter((t) => (role ? !t.not?.includes(role) && (!t.who || t.who.includes(role)) : !t.who) && !(trying && t.id === 'try') && (learning || t.id !== 'learning'))
  // on a phone there is room for so many along the bottom
  const few = screens.length <= 5
  /** Another company's, opened by the creator. */
  const theirs = !!from && inProject && !viewAs
  const closeTheirs = () => {
    const to = useStore.getState().ui.from
    // back on whoever's card it was opened from
    void wayBack().then((m) => m.goToPlace(to && !to.project ? to : { ui: { screen: 'people' } }))
  }
  const leave = () => (inProject ? void useStore.getState().closeProject() : setUi({ screen: 'home' }))
  // on a phone, what is reached through More lights More up
  const underMore = tab === 'assets' || tab === 'progress'
  // a customer puts jobs of their own on a copy of theirs: that page is there before there is one
  const asksFor = customer && !!shared && !shared.look && !only
  const tabs = TABS.filter((t) => t.id === tab || ((!only || CERTS_ONLY.includes(t.id)) && (!bare.split(',').includes(t.id) || (t.id === 'jobs' && asksFor))))
  // at the foot of the side menu, on every page
  const demos = (
    <>
      <span className="spacer desk-only" />
      {!trying && (
        <button className="nav-item desk-only" onClick={() => void openTourMenu()} title="Demos: watch how everything is done" data-tour="demo">
          <CirclePlay size={20} />
          Demos
        </button>
      )}
    </>
  )
  return (
    <div className={`app ${ro && inProject ? 'ro' : ''}`}>
      <nav
        className="nav"
        aria-label="Main"
        // where the chat lies over the page, choosing another page is a way out of it
        onClickCapture={(e) => aiUp === 'open' && !besidePage() && !(e.target as Element).closest('.nav-ai') && putAway()}
      >
        <button className={`brand ${company.logo ? 'has-logo' : ''}`} onClick={leave} title="Home" aria-label="Home" tabIndex={-1}>
          {company.logo ? <img src={company.logo} alt="" /> : <Zap size={22} />}
        </button>
        {company.name.trim() && <div className="brand-name desk-only">{company.name}</div>}
        <button className={`nav-item nav-home ${screen === 'home' || (screen === 'project' && !hasProject) ? 'on' : ''}`} onClick={leave} title={customer ? 'Home: all your builds' : 'Home: all your builds'} data-tour="nav-home">
          <HomeIcon size={20} />
          Home
          {!!offers && <span className="badge">{offers}</span>}
        </button>
        <button className="nav-item desk-only" onClick={() => openFind()} title="Find anything and go to it  ( / )" data-tour="nav-find">
          <Search size={20} />
          Find
        </button>
        {ai && (
          <button className={`nav-item nav-ai ${aiUp === 'open' ? 'on' : ''}`} onClick={() => (aiUp === 'open' ? putAway() : openAi())} title={customer ? 'Ask anything' : 'Ask anything, or have a property built for you'} aria-pressed={aiUp === 'open'}>
            <Sparkles size={20} className={aiBusy && aiUp !== 'open' ? 'nav-ai-on' : ''} />
            <span>
              <span className="desk-only">Ask </span>AI
            </span>
            {aiNews && <span className="badge" aria-label="It has finished" />}
          </button>
        )}
        {inProject ? (
          <>
            {tabs.map((t) => (
              <button
                key={t.id}
                className={`nav-item ${tab === t.id ? 'on' : ''} ${t.phone ? '' : 'desk-only'} ${t.id === 'more' && underMore ? 'on-phone' : ''}`}
                onClick={() => setUi(t.id === 'more' ? { tab: 'more', moreView: tab === 'more' ? 'menu' : useStore.getState().ui.moreView } : { tab: t.id })}
                data-tour={`nav-${t.id}`}
              >
                {t.icon}
                {(ro && t.client) || t.label}
                {t.id === 'progress' && done !== undefined && (
                  <span className="nav-bar" title={`${done}% of the build done`}>
                    <i style={{ width: `${done}%` }} />
                  </span>
                )}
                {t.id === 'jobs' && jobs > 0 && (
                  <span className="badge" title={`${jobs} still to be done`}>
                    {jobs}
                  </span>
                )}
                {t.id === 'notes' && todo > 0 && (
                  <span className="badge" title={`${todo} still to be dealt with`}>
                    {todo}
                  </span>
                )}
              </button>
            ))}
            {!ro && demos}
          </>
        ) : (
          <>
            {screens.map((t) => (
              <button key={t.id} className={`nav-item ${screen === t.id ? 'on' : ''} ${t.phone || few ? '' : 'desk-only'}`} onClick={() => setUi({ screen: t.id, ...(screen === t.id ? TOP[t.id] : {}) })} data-tour={(t.who || t.id === 'jobs') && `nav-${t.id}`}>
                {t.icon}
                {t.label}
                {t.id === 'requests' && !!asks && <span className="badge">{asks}</span>}
                {t.id === 'feedback' && !!told && <span className="badge">{told}</span>}
                {t.id === 'things' && !!things && <span className="badge">{things}</span>}
                {t.id === 'shared' && shown > 0 && <span className="badge">{shown}</span>}
                {t.id === 'learning' && !!lessons && <span className="badge">{lessons}</span>}
              </button>
            ))}
            {few ? (
              <button className="nav-item phone-only" onClick={() => openFind()}>
                <Search size={20} />
                Find
              </button>
            ) : (
              <button className={`nav-item phone-only ${screens.some((t) => t.id === screen && !t.phone) ? 'on' : ''}`} onClick={() => setMenu(true)} aria-haspopup="dialog">
                <Ellipsis size={20} />
                More
                {(told ?? 0) + (things ?? 0) + shown + (lessons ?? 0) > 0 && <span className="badge">{(told ?? 0) + (things ?? 0) + shown + (lessons ?? 0)}</span>}
              </button>
            )}
            {demos}
          </>
        )}
      </nav>
      <main className="main">
        <BackBar inProject={inProject} theirs={theirs || (inProject && sample)} />
        {!inProject && <NewerLine />}
        {locked && !viewAs && !(inProject && !ro) && screen !== 'account' && (
          <div className="ro-bar" role="status">
            <Lock size={15} />
            <span className="grow">{fresh ? 'Start your membership to draw, wire and certify. Until then, look round and try the demo.' : 'Your membership has stopped: you can look and print, but not change anything.'}</span>
            <button className="btn sm" onClick={() => setUi({ screen: 'account' })}>
              Account
            </button>
          </div>
        )}
        {theirs && (
          <div className="ro-bar" role="status" data-tour="theirs">
            <Users size={15} />
            <span className="grow ellipsis">
              {from}’s build<span className="desk-only">. What you change is saved to it</span>
            </span>
            <button className="btn sm" onClick={closeTheirs}>
              Close it
            </button>
          </div>
        )}
        {/* one that cannot be fetched is said, and leaves the build under it as it was */}
        {inProject && example && (
          <PopUp onGone={nothing}>
            <ExampleBar />
          </PopUp>
        )}
        {ro && inProject && !sample && (shared || viewAs) && (
          <div className="ro-bar" role="status">
            {shared?.by.logo ? <Logo src={shared.by.logo} name={shared.by.name} /> : <Eye size={15} />}
            {!viewAs ? (
              <span className="grow ellipsis">
                {shared?.look ? 'Shared to look at' : 'Read-only'}
                {!shared?.look && <span className="desk-only"> copy</span>}
                {shared?.by.name ? ` ${shared.look ? 'by' : 'from'} ${shared.by.name}` : ''} · {fmtDate(shared?.at)}
              </span>
            ) : (
              <>
                <span className="grow ellipsis">
                  <span className="desk-only">This is what your client sees — nothing can be changed here</span>
                  <span className="phone-only">What your client sees</span>
                </span>
                <button className="btn sm" onClick={() => useStore.getState().viewAsClient(false)}>
                  <span className="desk-only">Back to editing</span>
                  <span className="phone-only">Back</span>
                </button>
              </>
            )}
          </div>
        )}
        <ErrorBoundary key={`${screen}:${inProject ? tab : ''}:${pages}`} leaveLabel="Home" onLeave={leave} onTell={tellUs}>
          <Suspense fallback={fallback}>
            {inProject ? (
              <>
                {tab === 'model' && <ModelTab />}
                {tab === 'jobs' && <JobsTab />}
                {tab === 'circuits' && (lab ? <Lab /> : <CircuitsTab />)}
                {tab === 'test' && <TestTab />}
                {tab === 'certs' && <CertsTab />}
                {tab === 'assets' && <AssetsTab />}
                {tab === 'progress' && <ProgressTab />}
                {tab === 'notes' && <NotesTab />}
                {tab === 'more' && <MoreTab />}
              </>
            ) : screen === 'jobs' && !customer ? (
              <JobsScreen />
            ) : screen === 'settings' ? (
              <SettingsScreen />
            ) : screen === 'tools' ? (
              <ToolsScreen />
            ) : screen === 'papers' && role !== 'customer' ? (
              <DocumentsScreen />
            ) : screen === 'library' ? (
              <LibraryScreen />
            ) : screen === 'things' && !customer ? (
              <ThingsScreen />
            ) : screen === 'account' ? (
              <AccountScreen />
            ) : screen === 'people' && role === 'creator' ? (
              <PeopleScreen />
            ) : screen === 'requests' && role ? (
              <RequestsScreen />
            ) : screen === 'shared' && role && !customer ? (
              <SharedScreen />
            ) : screen === 'learning' && learning ? (
              <LearningScreen />
            ) : screen === 'films' && role === 'creator' ? (
              <FilmsScreen />
            ) : screen === 'try' && role === 'creator' && !trying ? (
              <TryScreen />
            ) : screen === 'feedback' && role ? (
              <FeedbackScreen />
            ) : customer ? (
              <CustomerHome />
            ) : (
              <Home />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      {ai && aiUp && (
        <PopUp onGone={closeAi}>
          <Chat />
        </PopUp>
      )}
      {finding && <Find />}
      <JobSheets />
      {menu && (
        <Modal title="Go to" onClose={() => setMenu(false)}>
          <div className="go-list">
            <button className="go-item" onClick={() => (setMenu(false), openFind())}>
              <Search size={20} /> Find anything
            </button>
            {screens
              .filter((t) => !t.phone)
              .map((t) => (
                <button key={t.id} className={`go-item ${screen === t.id ? 'on' : ''}`} onClick={() => (setMenu(false), setUi({ screen: t.id }))}>
                  {t.icon} {t.label}
                  {t.id === 'feedback' && !!told && <span className="badge">{told}</span>}
                  {t.id === 'things' && !!things && <span className="badge">{things}</span>}
                  {t.id === 'shared' && shown > 0 && <span className="badge">{shown}</span>}
                  {t.id === 'learning' && !!lessons && <span className="badge">{lessons}</span>}
                </button>
              ))}
            {!trying && (
              <button className="go-item" onClick={() => (setMenu(false), void openTourMenu())}>
                <CirclePlay size={20} /> Demos
              </button>
            )}
            {!role && (
              <button className="go-item" onClick={() => (setMenu(false), tellUs())}>
                <MessageSquareWarning size={20} /> Something wrong with the app?
              </button>
            )}
          </div>
        </Modal>
      )}
      {sending && (
        <PopUp onGone={doneSending}>
          <SendPaperHost />
        </PopUp>
      )}
      {sendingCert && (
        <PopUp onGone={doneSendingCert}>
          <SendCertHost />
        </PopUp>
      )}
      {importing && (
        <PopUp onGone={doneImporting}>
          <ImportHost />
        </PopUp>
      )}
      {telling && <FeedbackSheet />}
      {explained && inProject && (
        <PopUp onGone={() => setUi({ explainId: undefined })}>
          <Explained />
        </PopUp>
      )}
      {stepping && inProject && (
        <PopUp onGone={dropShot}>
          <StepSheet />
        </PopUp>
      )}
      {fine && inProject && (
        <PopUp onGone={askNoMore}>
          <WhySheet />
        </PopUp>
      )}
      {passing && inProject && (
        <PopUp onGone={doneSharing}>
          <ShareNote />
        </PopUp>
      )}
      {words && (
        <PopUp onGone={doneSaying}>
          <WordsHost />
        </PopUp>
      )}
      {asking && (
        <PopUp onGone={doneAsking}>
          <AskHost />
        </PopUp>
      )}
      <Hosts />
      <TourHost />
    </div>
  )
}
