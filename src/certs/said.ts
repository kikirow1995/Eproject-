// Saying what has just been done on a certificate, with a way to take it back. The
// same parts of the editor work on a template, which is kept with the settings and
// not with the job: there it is the template's own last change that is taken back.

import { useStore } from '../model/store'

let onTemplate: (() => void) | undefined
/** While a template is open: how its last change is taken back. */
export const undoOnTemplate = (fn?: () => void): void => void (onTemplate = fn)

export function said(text: string): void {
  const s = useStore.getState()
  // once the change itself has gone in
  window.setTimeout(() => (onTemplate ? s.toastWith(text, { label: 'Undo', run: () => onTemplate?.() }) : s.toastUndo(text)), 0)
}
