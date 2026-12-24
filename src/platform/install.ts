// Putting the app on a phone, tablet or laptop as an app of its own: it opens from the home screen,
// full screen, and works with no signal. Browsers offer this in different ways, so this works out
// which applies here and, where the browser allows it, asks it to install.

import { useSyncExternalStore } from 'react'

/** Where the installable copy of the app lives (built and put up from this repository). */
export const APP_URL: string = import.meta.env?.VITE_APP_URL || 'https://kikirow1995.github.io/Eproject-/'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let offer: InstallPrompt | null = null
let installedNow = false
const subs = new Set<() => void>()
const tell = () => subs.forEach((f) => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // keep the browser's offer for our own button rather than its banner
    e.preventDefault()
    offer = e as InstallPrompt
    tell()
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    installedNow = true
    tell()
  })
}

export type InstallState =
  /** Already running as an installed app. */
  | 'installed'
  /** The browser will install it at the press of a button. */
  | 'prompt'
  /** iPhone or iPad: Share, then Add to Home Screen. */
  | 'ios'
  /** Inside a viewer such as Claude's preview, which cannot install anything: open the app's own address. */
  | 'embedded'
  /** Some other browser: it is in the browser's own menu, if anywhere. */
  | 'manual'

export function installState(): InstallState {
  if (typeof window === 'undefined') return 'manual'
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (standalone || installedNow) return 'installed'
  if (window.top !== window.self) return 'embedded'
  if (offer) return 'prompt'
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) return 'ios'
  return 'manual'
}

/** What they would call the thing in front of them, for the words around installing and saving. */
export function thisDevice(): 'phone' | 'tablet' | 'computer' {
  if (typeof window === 'undefined') return 'computer'
  // said first: a folding phone opened out is as wide as a tablet, and still a phone
  if (/iPhone|iPod|Android.+Mobile/.test(navigator.userAgent)) return 'phone'
  if (!window.matchMedia?.('(pointer: coarse)').matches) return 'computer'
  return Math.min(window.screen.width, window.screen.height) < 600 ? 'phone' : 'tablet'
}

/** Ask the browser to install the app. True if it was installed. */
export async function install(): Promise<boolean> {
  const o = offer
  if (!o) return false
  await o.prompt()
  const { outcome } = await o.userChoice
  offer = null
  if (outcome === 'accepted') installedNow = true
  tell()
  return outcome === 'accepted'
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}

export const useInstall = () => useSyncExternalStore(subscribe, installState, () => 'manual' as InstallState)
