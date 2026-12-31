import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { been } from './platform/been'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { Loading } from './ui/Loading'
import { soon } from './ui/lazy'
// listens for the browser's offer to install from the very start, before any screen asks
import './platform/install'
import { isAway, touching, watchBeside } from './platform/beside'
import { watchKeyboard } from './platform/keyboard'
import { watchScreen } from './platform/screen'
import { watchForOpening } from './platform/opening'
import { watchForFeedback } from './features/feedback'
import { watchForNewer } from './platform/newer'

// first of all: it hears of a box being left before anything on the page does
watchBeside()

// where there are accounts there is a door to come in by; where there are none, straight in
const Start = soon(() => (__ACCOUNTS__ ? import('./account/Gate') : import('./App')).then((m) => m.default), Loading)
// whoever has been in before goes straight through it, so what is behind it is fetched at the same time
if (__ACCOUNTS__ && been()) void import('./App').catch(() => undefined)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Start />
    </ErrorBoundary>
  </StrictMode>,
)

// The shell of the app never scrolls: only lists and panels inside it do. Where a browser slides it anyway — to
// bring a field into view, or as a phone is turned — it is put straight back, so the menus are always where they were.
const typing = () => !isAway() && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')
const settle = (e?: Event) => {
  // a list being scrolled is what it is there for: only the shell itself is put back
  if (e?.target instanceof Element && !e.target.matches('#root, .app, .main, .workspace')) return
  for (const el of document.querySelectorAll<HTMLElement>('#root, .app, .main, .workspace')) {
    if (el.scrollTop) el.scrollTop = 0
    if (el.scrollLeft) el.scrollLeft = 0
  }
  // the page itself is left alone while something is being typed: a phone may have moved it to keep the field in sight
  if (!typing() && !touching() && (window.scrollX || window.scrollY)) window.scrollTo(0, 0)
}
window.addEventListener('scroll', settle, { capture: true, passive: true })
for (const on of ['focusout', 'touchend'] as const) window.addEventListener(on, () => window.setTimeout(() => settle(), 60), { passive: true })
window.addEventListener('orientationchange', () => window.setTimeout(() => settle(), 250))
window.visualViewport?.addEventListener('resize', () => window.setTimeout(() => settle(), 60))

watchKeyboard()
watchScreen()
watchForOpening()
watchForFeedback()

// over a row that runs on to the side the wheel of a mouse moves the row. A finger has no need of that, so it is fetched at the first that is seen of a mouse
const mouse = (e: PointerEvent) => {
  if (e.pointerType !== 'mouse') return
  window.removeEventListener('pointerover', mouse)
  import('./ui/along').then(
    (m) => m.watchWheel(e),
    () => window.addEventListener('pointerover', mouse, { passive: true }),
  )
}
window.addEventListener('pointerover', mouse, { passive: true })

watchForNewer()
