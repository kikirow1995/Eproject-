// The box that files are chosen with, for whichever page has a button for it.

import { useRef, type ReactNode } from 'react'
import { ACCEPT, importFiles } from '../certs/importing'
import type { ID } from '../model/types'
import { run } from './jobs'

/** Choosing what to bring in: a backup, one build, a copy that was sent, or certificates as PDFs or photos. `box` has to be somewhere on the screen. `job`: the one that certificates are for. */
export function useImport(job?: ID): { pick: () => void; box: ReactNode } {
  const file = useRef<HTMLInputElement>(null)
  return {
    pick: () => file.current?.click(),
    box: (
      <input
        ref={file}
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Files to bring in"
        className="hide"
        onChange={(e) => {
          // the list empties with the box, so it is copied first
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) run(importFiles(files, job))
        }}
      />
    ),
  }
}
