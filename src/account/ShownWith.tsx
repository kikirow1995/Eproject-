// Under a note on its own job: who it has been shared with.

import { Share2 } from 'lucide-react'
import { useEffect } from 'react'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { called, lookForShown, useShown, whoHas } from './shown'

export default function ShownWith({ id }: { id: ID }) {
  const job = useStore((s) => s.own ?? s.project)
  const sent = useShown((s) => s.sent)
  // looked for once: every note on the page asks
  useEffect(() => {
    if (useShown.getState().sent || useShown.getState().wrong) return
    useShown.setState({ sent: [] })
    void lookForShown()
  }, [])
  const list = job ? whoHas(sent, job, id) : []
  if (!list.length) return null
  return (
    <span className="note-with" title={list.map((x) => `${called(x)}: ${x.seen_at ? 'has looked at it' : 'not looked at yet'}`).join('\n')}>
      <Share2 size={12} /> <span className="two-lines">Shared with {list.length > 2 ? `${called(list[0])} and ${list.length - 1} others` : list.map(called).join(' and ')}</span>
    </span>
  )
}
