import { Activity, CircuitBoard, CirclePlay, ClipboardList, DraftingCompass, Ellipsis, FileText, FolderOpen, Home as HomeIcon, Library, Package, Settings as SettingsIcon, Wrench, Zap } from 'lucide-react'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { AssetsTab } from './features/AssetsTab'
import { CircuitsTab } from './features/CircuitsTab'
import { Home } from './features/Home'
import { ModelTab } from './features/ModelTab'
import { MoreTab } from './features/MoreTab'
import { ProgressTab } from './features/ProgressTab'
import { SettingsScreen } from './features/Settings'
import { TestTab } from './features/TestTab'
import { ToolsScreen } from './features/Tools'
import { overall } from './model/progress'
import { useStore, type Tab, type UI } from './model/store'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { ConfirmHost } from './ui/kit'
import { Tour } from './tour/Tour'
import { openTourMenu } from './tour/tour'
import { twice } from './ui/lazy'

const CertsTab = lazy(() => twice(() => import('./certs/CertsTab')).then((m) => ({ default: m.CertsTab })))
const LibraryScreen = lazy(() => twice(() => import('./certs/Library')).then((m) => ({ default: m.LibraryScreen })))

let started = false

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'model', label: 'Model', icon: <DraftingCompass size={20} /> },
  { id: 'circuits', label: 'Circuits', icon: <CircuitBoard size={20} /> },
  { id: 'test', label: 'Test', icon: <Activity size={20} /> },
  { id: 'certs', label: 'Certs', icon: <FileText size={20} /> },
  { id: 'assets', label: 'Assets', icon: <Package size={20} /> },
  { id: 'progress', label: 'Progress', icon: <ClipboardList size={20} /> },
  { id: 'more', label: 'More', icon: <Ellipsis size={20} /> },
]

const SCREENS: { id: UI['screen']; label: string; icon: ReactNode }[] = [
  { id: 'home', label: 'Projects', icon: <FolderOpen size={20} /> },
  { id: 'library', label: 'Certs', icon: <Library size={20} /> },
  { id: 'tools', label: 'Tools', icon: <Wrench size={20} /> },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={20} /> },
]

export default function App() {
  const ready = useStore((s) => s.ready)
  const screen = useStore((s) => s.ui.screen)
  const tab = useStore((s) => s.ui.tab)
  const hasProject = useStore((s) => !!s.project)
  const toast = useStore((s) => s.ui.toast)
  const done = useStore((s) => (s.project?.progress?.stages.length ? Math.round(overall(s.project.progress)) : undefined))
  const { setUi } = useStore.getState()

  useEffect(() => {
    if (started) return
    started = true
    void useStore.getState().init()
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
  return (
    <div className="app">
      <nav className="nav" aria-label="Main">
        <button className="brand" onClick={() => (inProject ? void useStore.getState().closeProject() : setUi({ screen: 'home' }))} title="All projects" aria-label="All projects">
          <Zap size={22} />
        </button>
        {inProject ? (
          <>
            {TABS.map((t) => (
              <button key={t.id} className={`nav-item ${tab === t.id ? 'on' : ''}`} onClick={() => setUi({ tab: t.id })} data-tour={`nav-${t.id}`}>
                {t.icon}
                {t.label}
                {t.id === 'progress' && done !== undefined && (
                  <span className="nav-bar" title={`${done}% of the job done`}>
                    <i style={{ width: `${done}%` }} />
                  </span>
                )}
              </button>
            ))}
            <span className="spacer" />
            <button className="nav-item desk-only" onClick={openTourMenu} title="Guided demo — watch how everything is done" data-tour="demo">
              <CirclePlay size={20} />
              Demo
            </button>
            <button className="nav-item desk-only" onClick={() => void useStore.getState().closeProject()}>
              <HomeIcon size={20} />
              Projects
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
            {SCREENS.map((t) => (
              <button
                key={t.id}
                className={`nav-item ${(screen === 'project' ? 'home' : screen) === t.id ? 'on' : ''}`}
                onClick={() => setUi({ screen: t.id })}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </>
        )}
      </nav>
      <main className="main">
        <ErrorBoundary
          key={`${screen}:${inProject ? tab : ''}`}
          leaveLabel={inProject ? 'All projects' : 'Home'}
          onLeave={() => (inProject ? void useStore.getState().closeProject() : setUi({ screen: 'home' }))}
        >
          <Suspense fallback={fallback}>
            {inProject ? (
              <>
                {tab === 'model' && <ModelTab />}
                {tab === 'circuits' && <CircuitsTab />}
                {tab === 'test' && <TestTab />}
                {tab === 'certs' && <CertsTab />}
                {tab === 'assets' && <AssetsTab />}
                {tab === 'progress' && <ProgressTab />}
                {tab === 'more' && <MoreTab />}
              </>
            ) : screen === 'settings' ? (
              <SettingsScreen />
            ) : screen === 'tools' ? (
              <ToolsScreen />
            ) : screen === 'library' ? (
              <LibraryScreen />
            ) : (
              <Home />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      {toast && (
        <div className="toast" key={toast.id} role="status">
          {toast.text}
        </div>
      )}
      <ConfirmHost />
      <Tour />
    </div>
  )
}
