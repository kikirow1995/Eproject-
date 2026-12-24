// What comes up over any page, whichever that is: a message, a question, and a PDF to look at. The app
// has them, and so does the page of a customer who has not joined yet.

import { Undo2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useStore } from '../model/store'
import { ConfirmHost } from './kit'
import { twice } from './lazy'
import { usePdf } from './pdf'

const PdfHost = lazy(() => twice(() => import('./PdfView')))

export function Hosts() {
  const toast = useStore((s) => s.ui.toast)
  const pdf = usePdf((s) => !!s.shown)
  return (
    <>
      {toast && (
        <div className="toast" key={toast.id} role="status">
          {toast.text}
          {toast.more && (
            <button className="toast-undo" onClick={toast.more.run}>
              {toast.more.label}
            </button>
          )}
          {toast.undo && (
            <button className="toast-undo" onClick={() => useStore.getState().undo()}>
              <Undo2 size={15} /> Undo
            </button>
          )}
        </div>
      )}
      {pdf && (
        <Suspense>
          <PdfHost />
        </Suspense>
      )}
      <ConfirmHost />
    </>
  )
}
