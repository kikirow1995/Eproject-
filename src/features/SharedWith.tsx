// Under a note, or a job explained step by step, where it was written: who it has been shared with. The app with no accounts
// has nothing of this in it.

import { lazy, Suspense } from 'react'
import { useRole } from '../account/state'
import type { ID } from '../model/types'

const ShownWith = __ACCOUNTS__ ? lazy(() => import('../account/ShownWith')) : undefined

export function SharedWith({ id }: { id: ID }) {
  const role = useRole()
  if (!ShownWith || (role !== 'creator' && role !== 'engineer')) return null
  return (
    <Suspense fallback={null}>
      <ShownWith id={id} />
    </Suspense>
  )
}
