import { create } from 'zustand'
import { whoAsked } from '../try/state'

export interface Shown {
  blob: Blob
  name: string
  title: string
  /** The few words that go with it when it is sent. */
  text?: string
  /** What Send does, where there is more to it than handing the file over. The view stays open behind. */
  send?: () => void
  sendLabel?: string
}

/** The PDF open in the app now, over whatever page asked for it. */
export const usePdf = create<{ shown?: Shown; over?: boolean }>(() => ({}))

/** Show a PDF in the app: to read, zoom into, send or save. */
export const showPdf = (shown: Shown): void => usePdf.setState({ shown, over: !!document.querySelector('.scrim') })
/**
 * For one that takes a while to make: called at the start, it gives back what shows it once it is there. That shows nothing if whoever
 * asked has gone by then: what was asked for as somebody made up is not to come up over the creator's own page, as if it were theirs.
 */
export const showPdfSoon = (): ((shown: Shown) => void) => {
  const still = whoAsked()
  return (shown) => void (still() && showPdf(shown))
}
export const closePdf = (): void => usePdf.setState({ shown: undefined })
