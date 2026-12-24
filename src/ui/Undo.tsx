import { Redo2, Undo2 } from 'lucide-react'
import { readOnly, useStore } from '../model/store'

/** Take back the last change to the job, and put it back again: the same two buttons on every page of a job. */
export function UndoRedo({ className = '' }: { className?: string }) {
  const past = useStore((s) => s.past.length)
  const future = useStore((s) => s.future.length)
  const ro = useStore(readOnly)
  const drawing = useStore((s) => !!s.ui.drawing && s.ui.tab === 'model')
  if (ro) return null
  const { undo, redo } = useStore.getState()
  return (
    <span className={`undo-redo ${className}`}>
      <button type="button" className="icon-btn" onClick={undo} disabled={!past && !drawing} aria-label={drawing ? 'Back one corner' : 'Undo'} title={drawing ? 'Back one corner (Ctrl+Z)' : 'Undo (Ctrl+Z)'}>
        <Undo2 size={18} />
      </button>
      <button type="button" className={`icon-btn ${future ? '' : 'none-left'}`} onClick={redo} disabled={!future} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
        <Redo2 size={18} />
      </button>
    </span>
  )
}
