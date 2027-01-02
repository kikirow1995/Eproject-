// The 3D with nothing said in it and nothing to press but the doors: for looking, and for showing somebody. How it is begun is in
// three/calm.ts, which comes with the 3D. This is only how it is left, which the Back of a phone has to know as well.

import { readOnly, useStore } from './store'

/** Back to how the 3D was before, in the view that it was begun from. The doors that were opened are as they are drawn again. */
export function leaveCalm() {
  const s = useStore.getState()
  const { calm, mode, doors } = s.ui
  if (!calm) return
  s.setUi({ calm: undefined, doors: readOnly(s) ? doors : undefined, ...(mode === '2d' ? {} : { mode: calm.from }) })
}
