// The certificate being sent from wherever it was being looked at. Its sheet opens over whatever is on the screen.

import { create } from 'zustand'
import type { Certificate, Project } from '../model/types'
import { fmtDate } from '../ui/kit'
import { hadBy } from './front'

export interface Going {
  cert: Certificate
  /** The job it is on, whether or not that is the one open. */
  p: Project
  /** Its PDF, where that has been made already. */
  file?: { blob: Blob; name: string }
}

export const useSendingCert = create<{ at?: Going }>(() => ({}))
export const sendCert = (at: Going): void => useSendingCert.setState({ at })
export const doneSendingCert = (): void => useSendingCert.setState({ at: undefined })

/** To whom it went and when, to go after "sent" wherever a certificate is shown. A notice goes to the network operator, and then to the client. */
export const sentTo = (c: Pick<Certificate, 'sent'>): string => hadBy(c).map((s) => [s.to && `to ${s.to}`, fmtDate(s.at)].filter(Boolean).join(', ')).join('; ')
