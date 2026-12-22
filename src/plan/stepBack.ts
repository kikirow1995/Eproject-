// Undo while something is being drawn corner by corner: it takes back the last
// corner, not whatever was done before the drawing was begun.

import { useEffect, useRef } from 'react'
import { onStepBack, useStore } from '../model/store'

/** `corners` is how many are down; `back` takes one off, and says whether that is all Undo is to do. */
export function useStepBack(corners: number, back: () => boolean) {
  const now = useRef(() => false as boolean)
  now.current = () => corners > 0 && back()
  useEffect(() => onStepBack(() => now.current()), [])
  useEffect(() => {
    const st = useStore.getState()
    if (!!st.ui.drawing !== corners > 0) st.setUi({ drawing: corners > 0 || undefined })
  }, [corners])
  useEffect(() => () => useStore.getState().setUi({ drawing: undefined }), [])
}
