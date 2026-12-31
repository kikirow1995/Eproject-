import { TriangleAlert } from 'lucide-react'
import { useStore } from '../model/store'
import { useSeen } from './faultList'

/** From the Test page to where everything is listed that is to be put right or checked. By itself, as the rules for that come with the list. */
export function FaultsButton() {
  const n = useSeen((s) => s.n)
  return (
    <button className="btn" onClick={() => useStore.getState().jump({ tab: 'notes', noteShow: 'fault' })} title="Everything that is to be put right or checked, with the notes and observations" aria-label={`Faults: ${n}`} data-tour="test-faults">
      <TriangleAlert size={16} color={n ? 'var(--bad)' : undefined} /> <span className="desk-only">Faults</span>
      {n > 0 && <b>{n}</b>}
    </button>
  )
}
