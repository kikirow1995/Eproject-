import { Activity, CircuitBoard, CirclePlay, ClipboardList, DraftingCompass, Ellipsis, Eye, FileText, FolderOpen, Home as HomeIcon, Inbox, Library, Lock, NotebookText, Package, Search, Settings as SettingsIcon, Undo2, UserRound, Users, Wrench, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react'
import { AssetsTab } from './features/AssetsTab'
import { CircuitsTab } from './features/CircuitsTab'
import { Find } from './features/Find'
import { Home } from './features/Home'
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
import { ErrorBoundary } from './ui/ErrorBoundary'
import { ConfirmHost, dialogOpen, fmtDate } from './ui/kit'
import { TourHost, openTourMenu } from './tour/state'
import { twice } from './ui/lazy'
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
const Lab = lazy(() => twice(() => import('./features/Lab')))

let started = false

/** With nothing drawn, the ones there is a use for. */
const CERTS_ONLY: Tab[] = ['certs', 'notes', 'more']

/** The tabs of a job. On a phone some are along the bottom; the rest are reached from More. */
const TABS: { id: Tab; label: string; client?: string; icon: ReactNode; phone?: boolean }[] = [
  { id: 'model', label: 'Model', client: 'Look round', icon: <DraftingCompass size={20} />, phone: true },
  { id: 'circuits', label: 'Circuits', icon: <CircuitBoard size={20} />, phone: true },
  { id: 'test', label: 'Test', client: 'Readings', icon: <Activity size={20} />, phone: true },
  { id: 'certs', label: 'Certs', icon: <FileText size={20} />, phone: true },
  { id: 'assets', label: 'Assets', icon: <Package size={20} /> },
  { id: 'progress', label: 'Progress', icon: <ClipboardList size={20} /> },
  { id: 'notes', label: 'Notes', icon: <NotebookText size={20} />, phone: true },
  { id: 'more', label: 'More', icon: <Ellipsis size={20} />, phone: true },
]

/** `who`: only for these, where people sign in. Without accounts there is nobody signed in, and it is not there. */
const SCREENS: { id: UI['screen']; label: string; theirs?: string; icon: ReactNode; who?: Role[]; not?: Role[] }[] = [
  { id: 'home', label: 'Projects', theirs: 'My builds', icon: <FolderOpen size={20} /> },
  { id: 'people', label: 'People', icon: <Users size={20} />, who: ['creator'] },
  { id: 'library', label: 'Certs', icon: <Library size={20} />, not: ['customer'] },
  { id: 'requests', label: 'Requests', icon: <Inbox size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'tools', label: 'Tools', icon: <Wrench size={20} />, not: ['customer'] },
  { id: 'account', label: 'Account', icon: <UserRound size={20} />, who: ['creator', 'engineer', 'customer'] },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={20} />, not: ['customer'] },
]

const openFind = (focus = true) => useStore.getState().setUi({ explorer: true, findFocus: focus })

export default function App() {
  const ready = useStore((s) => s.ready)
  const screen = useStore((s) => s.ui.screen)
  const tab = useStore((s) => s.ui.tab)
  const hasProject = useStore((s) => !!s.project)
  const toast = useStore((s) => s.ui.toast)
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
  const offers = useAccount((s) => s.offers?.length)
  const fresh = useAccount((s) => !s.me?.membership || s.me.membership.status === 'none')
  const customer = role === 'customer'
  const { setUi } = useStore.getState()

  useEffect(() => {
    if (started) return
    started = true
    void useStore.getState().init()
  }, [])

  // Find is one key away, wherever you are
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
      }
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
  const leave = () => (inProject ? void useStore.getState().closeProject() : setUi({ screen: 'home' }))
  // on a phone, what is reached through More lights More up
  const underMore = tab === 'assets' || tab === 'progress'
  const tabs = only === 'certs' ? TABS.filter((t) => CERTS_ONLY.includes(t.id) || t.id === tab) : TABS
  return (
    <div className={`app ${ro && inProject ? 'ro' : ''}`}>
      <nav className="nav" aria-label="Main">
        <button className={`brand ${company.logo ? 'has-logo' : ''}`} onClick={leave} title="All projects" aria-label="All projects">
          {company.logo ? <img src={company.logo} alt="" /> : <Zap size={22} />}
        </button>
        {company.name.trim() && <div className="brand-name desk-only">{company.name}</div>}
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
            <button className="nav-item desk-only" onClick={() => void useStore.getState().closeProject()}>
              <HomeIcon size={20} />
              {customer ? 'My builds' : 'Projects'}
            </button>
          </>
        ) : (
          <>
            {hasProject && (
              <button className="nav-item" onClick={() => setUi({ screen: 'project' })} title="Back to the open project">
                <DraftingCompass size={20} />
                Project
              </button>
            )}
            {SCREENS.filter((t) => (role ? !t.not?.includes(role) && (!t.who || t.who.includes(role)) : !t.who)).map((t) => (
              <button key={t.id} className={`nav-item ${(screen === 'project' ? 'home' : screen) === t.id ? 'on' : ''}`} onClick={() => setUi({ screen: t.id })} data-tour={t.who && `nav-${t.id}`}>
                {t.icon}
                {(customer && t.theirs) || t.label}
                {t.id === 'requests' && !!asks && <span className="badge">{asks}</span>}
                {t.id === 'home' && !!offers && <span className="badge">{offers}</span>}
              </button>
            ))}
            <button className="nav-item phone-only" onClick={() => openFind()}>
              <Search size={20} />
              Find
            </button>
          </>
        )}
      </nav>
      <main className="main">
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
        <ErrorBoundary key={`${screen}:${inProject ? tab : ''}`} leaveLabel={inProject ? 'All projects' : 'Home'} onLeave={leave}>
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
            ) : screen === 'settings' ? (
              <SettingsScreen />
            ) : screen === 'tools' ? (
              <ToolsScreen />
            ) : screen === 'library' ? (
              <LibraryScreen />
            ) : screen === 'account' ? (
              <AccountScreen />
            ) : screen === 'people' && role === 'creator' ? (
              <PeopleScreen />
            ) : screen === 'requests' && role ? (
              <RequestsScreen />
            ) : customer ? (
              <CustomerHome />
            ) : (
              <Home />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      <Find />
      {toast && (
        <div className="toast" key={toast.id} role="status">
          {toast.text}
          {toast.undo && (
            <button className="toast-undo" onClick={() => useStore.getState().undo()}>
              <Undo2 size={15} /> Undo
            </button>
          )}
        </div>
      )}
      <ConfirmHost />
      <TourHost />
    </div>
  )
}
