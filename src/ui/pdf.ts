import { create } from 'zustand'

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
export const closePdf = (): void => usePdf.setState({ shown: undefined })
