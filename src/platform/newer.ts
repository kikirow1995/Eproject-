// Working with no signal, and newer versions of the app. The one that is open goes on just as it is, with every part of it
// kept on the device, until whoever is using it asks for the newer one or next opens the app.

import { create } from 'zustand'
import { useStore } from '../model/store'

/** `ready`: a newer version is on the device, waiting to be loaded. */
export const useNewer = create<{ ready: boolean; loading?: boolean }>(() => ({ ready: false }))

let kept: ServiceWorkerRegistration | undefined
let asked = false

export function watchForNewer(): void {
  // not inside another page, where nothing can be kept
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || import.meta.env.MODE === 'embed' || window.top !== window.self) return
  // none before this one: it is the first visit, and there is nothing older to be newer than
  let had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (asked) return location.reload()
    // it was asked for in another window. What this one has not fetched yet may have gone with the old version
    if (had) useNewer.setState({ ready: true })
    had = true
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(
      (reg) => {
        // some browsers say yes and then keep nothing
        if (!reg) return
        kept = reg
        const look = () => void (reg.waiting && navigator.serviceWorker.controller && useNewer.setState({ ready: true }))
        look()
        reg.addEventListener('updatefound', () => {
          const next = reg.installing
          next?.addEventListener('statechange', () => next.state === 'installed' && look())
        })
        // an app that is never closed still hears of one: when it is come back to, but not more than once an hour
        let last = Date.now()
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible' || Date.now() - last < 3_600_000) return
          last = Date.now()
          void reg.update().catch(() => undefined)
        })
      },
      () => {
        // it works all the same, for as long as there is a signal
      },
    )
  })
}

/** Load the newer version, with everything saved first. */
export async function loadNewer(): Promise<void> {
  useNewer.setState({ loading: true })
  await useStore.getState().save()
  asked = true
  const next = kept?.waiting
  // already in charge, from another window
  if (!next) return location.reload()
  next.postMessage({ type: 'SKIP_WAITING' })
  // should it say nothing back
  setTimeout(() => location.reload(), 4000)
}
