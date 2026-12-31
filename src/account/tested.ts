// What has been tested since the report that a customer has of it. Their first page knows from what was agreed with them, and the certificates of that
// place say the same beside the old report. It is by itself, as those are in the app without accounts as well.

import { create } from 'zustand'
import type { ID } from '../model/types'

/** When the next test is due, by the certificate. */
export const useTested = create<Record<ID, string>>(() => ({}))
