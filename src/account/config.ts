// Accounts are switched on by building the app with the address of the account system (see ACCOUNTS.md).
// Without it there is nothing to sign in to, and none of this is even in the app.

const env = (import.meta.env ?? {}) as Record<string, string | undefined>

declare global {
  /** Put in as the app is built (vite.config.ts), so that a copy without accounts has none of this in it. */
  const __ACCOUNTS__: boolean
  /** When this copy of the app was made, as it is shown to people. */
  const __BUILD__: string
}

export const accountsOn: boolean = typeof __ACCOUNTS__ !== 'undefined' && __ACCOUNTS__
/** Who runs the app and how to reach them, for the terms. Kept out of the code: it is given as the app is built. */
export const CONTACT = (env.VITE_CONTACT ?? '').trim()
export const SERVER = { url: (env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, ''), key: env.VITE_SUPABASE_KEY ?? '' }
