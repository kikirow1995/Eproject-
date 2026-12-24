import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'
// listens for the browser's offer to install from the very start, before any screen asks
import './platform/install'
import { watchKeyboard } from './platform/keyboard'
import { watchForOpening } from './platform/opening'
import { watchForFeedback } from './features/feedback'

// where there are accounts there is a door to come in by; where there are none, straight in
const Start = __ACCOUNTS__ ? lazy(() => import('./account/Gate')) : App

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<div className="row center muted" style={{ height: '100%' }}>Loading…</div>}>
        <Start />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)

// The shell of the app never scrolls: only lists and panels inside it do. Where a browser slides it anyway — to
// bring a field into view, or as a phone is turned — it is put straight back, so the menus are always where they were.
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')
const settle = () => {
  for (const el of document.querySelectorAll<HTMLElement>('#root, .app, .main, .workspace')) {
    if (el.scrollTop) el.scrollTop = 0
    if (el.scrollLeft) el.scrollLeft = 0
  }
  // the page itself is left alone while something is being typed: a phone may have moved it to keep the field in sight
  if (!typing() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
}
window.addEventListener('scroll', settle, { capture: true, passive: true })
window.addEventListener('focusout', () => window.setTimeout(settle, 60))
window.addEventListener('orientationchange', () => window.setTimeout(settle, 250))
window.visualViewport?.addEventListener('resize', () => window.setTimeout(settle, 60))

watchKeyboard()
watchForOpening()
watchForFeedback()

// Offline support. Skipped inside sandboxed embeds, where service workers are unavailable.
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'embed' && window.top === window.self) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    })
  })
}
