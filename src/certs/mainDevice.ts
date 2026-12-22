// The standard a board's main device is made to. Kept apart from the forms so
// the board editor can use it without loading them.

import type { Board } from '../model/types'

export const MAIN_BS: Record<Board['mainType'], string> = {
  switch: 'BS EN 60947-3',
  rcd: 'BS EN 61008',
  mcb: 'BS EN 60898',
  mccb: 'BS EN 60947-2',
  fuse: 'BS 88-2',
}

const STARTING = new Set(Object.values(MAIN_BS))

/** Text that was put there by the app for some kind of device, not typed by anyone. */
export const isStartingBs = (text: string | undefined): boolean => !text?.trim() || STARTING.has(text.trim())

/** What to print: what was entered — unless that is only the starting text of a different kind of device, left behind when the kind was changed. */
export function mainBsOf(b: Pick<Board, 'mainType' | 'mainBs'>): string {
  const typed = (b.mainBs ?? '').trim()
  return isStartingBs(typed) ? (MAIN_BS[b.mainType] ?? typed) : typed
}
