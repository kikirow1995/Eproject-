// A button that is a way to choose files, and what each kind of picture is called.

import type { ReactNode } from 'react'
import { useFront } from './front'
import type { Att, PicKind } from './state'

/** What each kind of picture is called, where nobody has said what it is. */
export const KIND: Record<PicKind, string> = { photo: 'Photo', plan: 'Floor plan', sketch: 'Drawn by hand', page: 'Page', view: 'From the app' }

/** `as`: what they are, where it is known. `pdf`: a PDF will do as well. `camera`: straight to the camera, one at a time. */
export function Choose({ icon, label, as, pdf, camera, onFiles }: { icon: ReactNode; label: string; as?: PicKind; pdf?: boolean; camera?: boolean; onFiles?: (got: Att[]) => void }) {
  const { hold } = useFront()
  return (
    <label className="ai-tile">
      {icon}
      <span>{label}</span>
      <input
        type="file"
        accept={pdf ? 'image/*,application/pdf' : 'image/*'}
        {...(camera ? { capture: 'environment' as const } : { multiple: true })}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void hold.addFiles(files, as).then(onFiles)
        }}
      />
    </label>
  )
}
