// What comes up over any page, whichever that is: a message, a question, and a PDF to look at. The app
// has them, and so does the page of a customer who has not joined yet.

import { Undo2 } from 'lucide-react'
import { lazy, useLayoutEffect, useRef } from 'react'
import { useStore, type Said } from '../model/store'
import { messagePlace, roomLeft, whatIsOver, whenSettled } from '../plan/clear'
import { PopUp } from './ErrorBoundary'
import { ConfirmHost } from './kit'
import { twice } from './lazy'
import { closePdf, usePdf } from './pdf'

const PdfHost = lazy(() => twice(() => import('./PdfView')))

/** Something said, for a few seconds. Over a drawing it keeps off the buttons that lie on it, as they come and go. */
function Message({ toast }: { toast: Said }) {
  const ref = useRef<HTMLDivElement>(null)
  // whatever is picked up, put down or opened can bring a bar with it
  const ui = useStore((s) => s.ui)
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current
      if (!el) return
      el.removeAttribute('style')
      const drawing = document.querySelector('.workspace')
      if (!drawing || document.querySelector('.scrim')) return
      const box = drawing.getBoundingClientRect()
      // with the chat lying over the drawing there is nothing of it to keep clear of: it goes along the top
      const chat = document.querySelector('.ai')?.getBoundingClientRect()
      if (chat && chat.left < box.right - 1) return
      // nor is it laid over the thumb that somebody is walking with
      const over = whatIsOver(drawing, '.float, .joystick')
      const r = el.getBoundingClientRect()
      const at = { x: r.left + r.width / 2 - box.left, y: r.top - box.top }
      // on the way round what has been pointed out, the next of them is in the middle by the time it says what became of the last
      const [mx, my] = [box.width / 2, box.height / 2]
      const see = ui.looking?.at?.length ? [{ left: mx - 34, right: mx + 34, top: my - 34, bottom: my + 34 }] : []
      const fits = (w: number, h: number) => messagePlace({ ...at, w, h }, box.width, box.height, over, see)
      if (!fits(el.offsetWidth, el.offsetHeight)) return
      // no wider than what is left between the tools and the panel, where that is enough for a few words
      const left = roomLeft(box.width, box.height, over)
      const room = Math.max(210, box.width - left.left - left.right - 16)
      Object.assign(el.style, { width: 'max-content', maxWidth: `${Math.min(room, 520, box.width - 16)}px` })
      const to = fits(el.offsetWidth, el.offsetHeight)
      // it is placed by its middle
      if (to) Object.assign(el.style, { left: `${box.left + to.x - el.offsetWidth / 2}px`, right: 'auto', top: `${box.top + to.y}px`, bottom: 'auto' })
    }
    place()
    return whenSettled(place)
  }, [ui])
  return (
    <div className="toast" ref={ref} role="status">
      <span>{toast.text}</span>
      {[toast.more, toast.also].map(
        (m) =>
          m && (
            <button
              key={m.label}
              className="toast-undo"
              onClick={() => {
                // it has been answered, and whatever the answer has to say comes in its place
                useStore.setState({ said: undefined })
                m.run()
              }}
            >
              {m.label}
            </button>
          ),
      )}
      {toast.undo && (
        <button className="toast-undo" onClick={() => useStore.getState().undo()}>
          <Undo2 size={15} /> Undo
        </button>
      )}
    </div>
  )
}

export function Hosts() {
  const toast = useStore((s) => s.said)
  const pdf = usePdf((s) => !!s.shown)
  return (
    <>
      {toast && <Message key={toast.id} toast={toast} />}
      {pdf && (
        <PopUp onGone={closePdf}>
          <PdfHost />
        </PopUp>
      )}
      <ConfirmHost />
    </>
  )
}
