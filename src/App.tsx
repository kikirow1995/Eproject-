import { Activity, ArrowLeft, CirclePlay, CircuitBoard, ClipboardList, DraftingCompass, Ellipsis, Eye, FileText, Folders, Home as HomeIcon, Inbox, Library, Lock, MessageSquareWarning, NotebookText, Package, ReceiptText, Search, Settings as SettingsIcon, UserRound, Users, Wrench, X, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { AssetsTab } from './features/AssetsTab'
import { CircuitsTab } from './features/CircuitsTab'
import { Find } from './features/Find'
import { Home } from './features/Home'
import { JobMenuHost } from './features/JobMenu'
import { JobsScreen } from './features/Jobs'
import { ModelTab } from './features/ModelTab'
import { MoreTab } from './features/MoreTab'
import { NotesTab } from './features/NotesTab'
import { ProgressTab } from './features/ProgressTab'
import { SettingsScreen } from './features/Settings'
import { TestTab } from './features/TestTab'
import { ToolsScreen } from './features/Tools'
import { openCount } from './model/notes'
import { overall } from './model/progress'
import { readOnly, useStore, type Tab, type UI } from './model/store'
import { ErrorBoundary, PopUp } from './ui/ErrorBoundary'
import { Hosts } from './ui/Hosts'
import { dialogOpen, fmtDate, Modal } from './ui/kit'
import { goToPlace, startBack } from './platform/back'
import { TourHost, openTourMenu } from './tour/state'
import { twice } from './ui/lazy'
import { doneImporting, useImporting } from './certs/importing'
import { tellUs, useTelling } from './features/feedback'
// always to hand: it is wanted most when something will not load
import FeedbackSheet from './features/FeedbackSheet'
import { doneSending, useSending } from './features/papers'
import { Logo, useCompany } from './ui/Company'
import { useAccount, type Role } from './account/state'

const CertsTab = lazy(() => twice(() => import('./certs/CertsTab')).then((m) => ({ default: m.CertsTab })))
const LibraryScreen = lazy(() => twice(() => import('./certs/Library')).then((m) => ({ default: m.LibraryScreen })))
// only in the app at all where people sign in
const nothing = (): Promise<{ default: ComponentType }> => Promise.resolve({ default: () => null })
const AccountScreen = lazy<ComponentType>(__ACCOUNTS__ ? () => twice(() => import('./account/Account')).then((m) => ({ default: m.AccountScreen })) : nothing)
const PeopleScreen = lazy<ComponentType>(__ACCOUNTS__ ? () => twice(() => import('./account/People')) : nothing)
const RequestsScreen = lazy<ComponentType>(__ACCOUNTS__ ? () => twice(() => import('./account/Requests')) : nothing)
const CustomerHome = lazy<ComponentType>(__ACCOUNTS__ ? () => twice(() => import('./account/CustomerHome')) : nothing)
const FeedbackScreen = lazy<ComponentType>(__ACCOUNTS__ ? () => twice(() => import('./account/Feedback')) : nothing)
const PapersScreen = lazy(() => twice(() => import('./features/Papers')).then((m) => ({ default: m.PapersScreen })))
const ImportHost = lazy(() => twice(() => import('./certs/ImportCerts')))
const SendPaperHost = lazy(() => twice(() => import('./features/SendPaper')))
const Lab = lazy(() => twice(() => import('./features/Lab')))

let started = false

/** With nothing drawn, the ones there is a use for: only certificates, or only a quote or an invoice. */
const CERTS_ONLY: Tab[] = ['certs', 'notes', 'more']

/** The tabs of a job. On a phone some are along the bottom; the rest are reached from More. */
const TABS: { id: Tab; label: string; /** What somebody looking at a copy sees. */ client?: ReactNode; icon: ReactNode; phone?: boolean }[] = [
  // both words do not fit along the bottom of a phone
  { id: 'model', label: 'Model', client: <span>Look<span className="desk-only"> round</span></span>, icon: <DraftingCompass size={20} />, phone: true },
  { id: 'circuits', label: 'Circuits', icon: <CircuitBoard size={20} />, phone: true },
  { id: 'test', label: 'Test', client: 'Readings', icon: <Activity size={20} />, phone: true },
  { id: 'certs', label: 'Certs', icon: <FileText size={20} />, phone: true },
  { id: 'assets', label: 'Assets', icon: <Package size={20} /> },
  { id: 'progress', label: 'Progress', icon: <ClipboardList size={20} /> },
  { id: 'notes', label: 'Notes', icon: <NotebookText size={20} />, phone: true },
  { id: 'more', label: 'More', icon: <Ellipsis size={20} />, phone: true },
]

/** `who`: only for these, where people sign in. Without accounts there is nobody signed in, and it is not there. */
const SCREENS: { id: UI['screen']; label: string; icon: ReactNode; who?: Role[]; not?: Role[]; phone?: boolean }[] = [
  { id: 'jobs', label: 'Jobs', icon: <Folders size={20} />, not: ['customer'], phone: true },
  { id: 'people', label: 'People', icon: <Users size={20} />, who: ['creator'], phone: true },
  { id: 'papers', label: 'Quotes', icon: <ReceiptText size={20} />, not: ['customer'], phone: true },
  { id: 'library', label: 'Certs', icon: <Library size={20} />, not: ['customer'], phone: true },
  { id: 'requests', label: 'Requests', icon: <Inbox size={20} />, who: ['creator', 'engineer', 'customer'], phone: true },
  { id: 'tools', label: 'Tools', icon: <Wrench size={20} />, not: ['customer'] },
  { id: 'feedback', label: 'Feedback', icon: <MessageSquareWarning size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'account', label: 'Account', icon: <UserRound size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={20} />, not: ['customer'] },
]

/** A way straight back to the page this one was jumped to from, or to the job that is open behind it. */
function BackBar({ inProject }: { inProject: boolean }) {
  const from = useStore((s) => s.ui.from)
  const screen = useStore((s) => s.ui.screen)
  const job = useStore((s) => s.project?.name)
  const { setUi } = useStore.getState()
  if (from)
    return (
      <div className="back-bar">
        <button className="back-to ellipsis" onClick={() => void goToPlace(from)}>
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

export default function App() {
  const ready = useStore((s) => s.ready)
  const screen = useStore((s) => s.ui.screen)
  const tab = useStore((s) => s.ui.tab)
  const hasProject = useStore((s) => !!s.project)
  const done = useStore((s) => (s.project?.progress?.stages.length ? Math.round(overall(s.project.progress)) : undefined))
  const todo = useStore((s) => (s.project ? openCount(s.project) : 0))
  const only = useStore((s) => s.project?.only)
  const ro = useStore(readOnly)
  const shared = useStore((s) => s.project?.shared)
  const viewAs = useStore((s) => !!s.own)
  const company = useCompany()
  const lab = useStore((s) => !!s.ui.labId)
  const locked = useStore((s) => s.locked)
  const from = useStore((s) => s.project?.from?.name)
  const role = useAccount((s) => s.me?.role)
  const asks = useAccount((s) => s.asks)
  const told = useAccount((s) => s.told)
  const offers = useAccount((s) => s.offers?.length)
  const fresh = useAccount((s) => !s.me?.membership || s.me.membership.status === 'none')
  const customer = role === 'customer'
  const [menu, setMenu] = useState(false)
  const sending = useSending((s) => !!s.at)
  const importing = useImporting((s) => !!s.at)
  const telling = useTelling((s) => s.up)
  const { setUi } = useStore.getState()

  useEffect(() => {
    if (started) return
    started = true
    startBack()
    void useStore.getState().init()
  }, [])

  // Find and Undo are one key away, wherever you are
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      const mod = e.ctrlKey || e.metaKey
      if ((mod && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !mod && !e.altKey)) {
        const s = useStore.getState()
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
      if (s.ui.screen !== 'project' || !s.project) return
      e.preventDefault()
      if (key === 'y' || e.shiftKey) s.redo()
      else s.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!ready)
    return (
      <div className="row center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}>
        <div className="brand-mark">
          <Zap size={26} />
        </div>
        <div className="muted">Loading…</div>
      </div>
    )

  const inProject = screen === 'project' && hasProject
  const fallback = <div className="page muted">Loading…</div>
  const screens = SCREENS.filter((t) => (role ? !t.not?.includes(role) && (!t.who || t.who.includes(role)) : !t.who))
  // on a phone there is room for so many along the bottom
  const few = screens.length <= 5
  const leave = () => (inProject ? void useStore.getState().closeProject() : setUi({ screen: 'home' }))
  // on a phone, what is reached through More lights More up
  const underMore = tab === 'assets' || tab === 'progress'
  const tabs = only ? TABS.filter((t) => CERTS_ONLY.includes(t.id) || t.id === tab) : TABS
  return (
    <div className={`app ${ro && inProject ? 'ro' : ''}`}>
      <nav className="nav" aria-label="Main">
        <button className={`brand ${company.logo ? 'has-logo' : ''}`} onClick={leave} title="Home" aria-label="Home" tabIndex={-1}>
          {company.logo ? <img src={company.logo} alt="" /> : <Zap size={22} />}
        </button>
        {company.name.trim() && <div className="brand-name desk-only">{company.name}</div>}
        <button className={`nav-item nav-home ${screen === 'home' || (screen === 'project' && !hasProject) ? 'on' : ''}`} onClick={leave} title={customer ? 'Home: all your builds' : 'Home: all your jobs'} data-tour="nav-home">
          <HomeIcon size={20} />
          Home
          {!!offers && <span className="badge">{offers}</span>}
        </button>
        <button className="nav-item desk-only" onClick={() => openFind()} title="Find anything and go to it  ( / )" data-tour="nav-find">
          <Search size={20} />
          Find
        </button>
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
                  <span className="nav-bar" title={`${done}% of the job done`}>
                    <i style={{ width: `${done}%` }} />
                  </span>
                )}
                {t.id === 'notes' && todo > 0 && (
                  <span className="badge" title={`${todo} still to be dealt with`}>
                    {todo}
                  </span>
                )}
              </button>
            ))}
            <button className="nav-item phone-only nav-find" onClick={() => openFind()} data-tour="nav-find-phone">
              <Search size={20} />
              Find
            </button>
            <span className="spacer" />
            {!ro && (
              <button className="nav-item desk-only" onClick={() => void openTourMenu()} title="Guided demo — watch how everything is done" data-tour="demo">
                <CirclePlay size={20} />
                Demo
              </button>
            )}
          </>
        ) : (
          <>
            {screens.map((t) => (
              <button key={t.id} className={`nav-item ${screen === t.id ? 'on' : ''} ${t.phone || few ? '' : 'desk-only'}`} onClick={() => setUi({ screen: t.id })} data-tour={(t.who || t.id === 'jobs') && `nav-${t.id}`}>
                {t.icon}
                {t.label}
                {t.id === 'requests' && !!asks && <span className="badge">{asks}</span>}
                {t.id === 'feedback' && !!told && <span className="badge">{told}</span>}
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
                {!!told && <span className="badge">{told}</span>}
              </button>
            )}
          </>
        )}
      </nav>
      <main className="main">
        <BackBar inProject={inProject} />
        {locked && !viewAs && !(inProject && !ro) && screen !== 'account' && (
          <div className="ro-bar" role="status">
            <Lock size={15} />
            <span className="grow">{fresh ? 'Start your membership to draw, wire and certify. Until then, look round and try the demo.' : 'Your membership has stopped: you can look and print, but not change anything.'}</span>
            <button className="btn sm" onClick={() => setUi({ screen: 'account' })}>
              Account
            </button>
          </div>
        )}
        {from && inProject && !viewAs && (
          <div className="ro-bar" role="status" data-tour="theirs">
            <Users size={15} />
            <span className="grow ellipsis">
              {from}
              <span className="desk-only">’s job. What you change is saved to it</span>
            </span>
            <button className="btn sm" onClick={() => void useStore.getState().closeProject().then(() => setUi({ screen: 'people' }))}>
              Close it
            </button>
          </div>
        )}
        {ro && inProject && (shared || viewAs) && (
          <div className="ro-bar" role="status">
            {shared?.by.logo ? <Logo src={shared.by.logo} name={shared.by.name} /> : <Eye size={15} />}
            {!viewAs ? (
              <span className="grow ellipsis">
                Read-only<span className="desk-only"> copy</span>
                {shared?.by.name ? ` from ${shared.by.name}` : ''} · {fmtDate(shared?.at)}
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
        <ErrorBoundary key={`${screen}:${inProject ? tab : ''}`} leaveLabel="Home" onLeave={leave} onTell={tellUs}>
          <Suspense fallback={fallback}>
            {inProject ? (
              <>
                {tab === 'model' && <ModelTab />}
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
              <Suspense fallback={fallback}>
                <PapersScreen />
              </Suspense>
            ) : screen === 'library' ? (
              <LibraryScreen />
            ) : screen === 'account' ? (
              <AccountScreen />
            ) : screen === 'people' && role === 'creator' ? (
              <PeopleScreen />
            ) : screen === 'requests' && role ? (
              <RequestsScreen />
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
      <Find />
      <JobMenuHost />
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
                </button>
              ))}
            <button className="go-item" onClick={() => (setMenu(false), void openTourMenu())}>
              <CirclePlay size={20} /> Guided demo
            </button>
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
      {importing && (
        <PopUp onGone={doneImporting}>
          <ImportHost />
        </PopUp>
      )}
      {telling && <FeedbackSheet />}
      <Hosts />
      <TourHost />
    </div>
  )
}
