import type { ReactNode } from 'react'
import { useStore } from '../model/store'
import { run } from './jobs'

/** Two jobs that are finished already, to look round and to try things on. */
export function Examples({ onOpen, children }: { onOpen?: () => void; /** What else there is to say on the same line, before it. */ children?: ReactNode }) {
  const open = (which: true | 'site') => () => {
    onOpen?.()
    run(useStore.getState().createProject('', which))
  }
  return (
    <p className="small muted">
      {children}Only looking? Open an example of{' '}
      <button type="button" className="link" onClick={open(true)}>
        a house
      </button>{' '}
      or{' '}
      <button type="button" className="link" onClick={open('site')}>
        a site
      </button>
      .
    </p>
  )
}
