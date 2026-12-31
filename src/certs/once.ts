// One press that comes twice. A cold or a wet hand presses a thing twice without knowing it. Where the first press gives an
// answer and the next one takes it off again nothing would be left of it, and where it takes a line off the next line would go
// as well. What the first press takes away from under the finger is another matter: see pressed.ts.

import { useRef } from 'react'

/** Two presses on the same thing that are nearer to each other than this, in thousandths of a second, are one: nobody thinks better of it so soon. */
export const AGAIN = 400

/** Whether a press is one of its own, by what is pressed and when. The time is that of the press itself, as on a slow phone the second one may be dealt with long after it was made. */
export function oneOff(): (at: number, what?: string) => boolean {
  let last = { what: '', at: -Infinity }
  return (at, what = '') => {
    const twice = what === last.what && at - last.at < AGAIN
    last = { what, at }
    return !twice
  }
}

/** The same one for as long as what asks for it is on the screen. */
export function useOneOff(): ReturnType<typeof oneOff> {
  const had = useRef<ReturnType<typeof oneOff>>(undefined)
  return (had.current ??= oneOff())
}
