// While the Certiphase part is on the screen, so is its name on the tab, its colour along the top of a phone, and
// its logo: somebody who puts it on their home screen gets that, and it opens on that side. It also has colours of
// its own, light or dark, for whoever has no settings in EProject to go by.

import { useLayoutEffect } from 'react'
import { useStore } from '../model/store'
import { useAccount } from './state'

function change(find: string, to: Record<string, string>): () => void {
  const el = document.head.querySelector(find)
  if (!el) return () => {}
  const was = Object.keys(to).map((k) => [k, el.getAttribute(k)] as const)
  for (const [k, v] of Object.entries(to)) el.setAttribute(k, v)
  return () => {
    for (const [k, v] of was) if (v === null) el.removeAttribute(k)
    else el.setAttribute(k, v)
  }
}

export function useSkin(): void {
  useLayoutEffect(() => {
    const title = document.title
    document.title = 'Certiphase'
    const back = [
      change('meta[name="theme-color"]', { content: '#16191d' }),
      change('meta[name="apple-mobile-web-app-title"]', { content: 'Certiphase' }),
      change('link[rel="icon"]', { href: './certiphase-192.png', type: 'image/png' }),
      change('link[rel="apple-touch-icon"]', { href: './certiphase-180.png' }),
      change('link[rel="manifest"]', { href: './certiphase.webmanifest' }),
    ]
    return () => {
      document.title = title
      back.forEach((f) => f())
    }
  }, [])
}

export type Look = 'light' | 'dark'
const KEY = 'certiphase-look'
const kept = (): Look | null => {
  try {
    return localStorage.getItem(KEY) as Look | null
  } catch {
    return null
  }
}
/** With the rest of the app, for whoever has that too. Otherwise as they chose it here, or as the device is. */
export function lookNow(): Look {
  const { ready, settings } = useStore.getState()
  if (ready && useAccount.getState().me?.role !== 'employee') return settings.theme
  return kept() ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
}
export function setLook(to: Look): void {
  try {
    localStorage.setItem(KEY, to)
  } catch {
    // it is only for next time
  }
  const { ready, setSettings } = useStore.getState()
  if (ready && useAccount.getState().me?.role !== 'employee') setSettings((s) => void (s.theme = to))
}
