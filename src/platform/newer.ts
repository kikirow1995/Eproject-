// Working with no signal, and newer versions of the app. Loading the app again always gives the newest one there is, and one
// that has only just been opened goes over to it by itself. One that is being used goes on just as it is, with every part of
// it kept on the device (public/older.js), and a line says that there is a newer one.

import { create } from 'zustand'
import { isAside, useStore } from '../model/store'

/** `ready`: a newer version is on the device, to be loaded. */
export const useNewer = create<{ ready: boolean; loading?: boolean }>(() => ({ ready: false }))

const MINUTE = 60_000
/** Away for as long as this, it is as if the app had just been opened. */
const AWAY = 30 * MINUTE
const KEY = 'newer-loaded'

let kept: ServiceWorkerRegistration | undefined
/** Nothing has been pressed or typed since it was opened. */
let fresh = true
// a link that somebody was sent, or the way back from paying, is only good for the page that it opened
const plain = typeof location === 'undefined' || (!location.search && (!location.hash || location.hash === '#certiphase'))

/** Whether it can go over to the newer one without being asked: nobody would see more than a blink of it. */
export const canGo = (s: { fresh: boolean; plain: boolean; open: boolean; last: number; now: number }): boolean => s.fresh && s.plain && !s.open && s.now - s.last > 2 * MINUTE
const last = () => {
  try {
    return Number(sessionStorage.getItem(KEY)) || 0
  } catch {
    // nowhere to say that it has been done, so it is never done by itself: it could go round and round
    return Infinity
  }
}
const somethingOpen = () => isAside() || !!document.querySelector('[role="dialog"]') || useStore.getState().ui.screen === 'project'

function newer(): void {
  useNewer.setState({ ready: true })
  if (canGo({ fresh, plain, open: somethingOpen(), last: last(), now: Date.now() })) void loadNewer()
}

/** On the first visit, what was fetched before anything could be kept is asked for once more: what does not come with the app is then kept as well (public/older.js). */
export async function keepWhatCame(): Promise<void> {
  for (const { name } of performance.getEntriesByType('resource')) {
    if (name.startsWith(location.origin) && name.includes('/assets/') && !(await caches.match(name, { ignoreVary: true }))) await fetch(name)
  }
}

export function watchForNewer(): void {
  // not inside another page, where nothing can be kept
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || import.meta.env.MODE === 'embed' || window.top !== window.self) return
  for (const did of ['pointerdown', 'keydown']) window.addEventListener(did, () => (fresh = false), { capture: true, passive: true })
  // none before this one: it is the first visit, and there is nothing older to be newer than
  let had = !!navigator.serviceWorker.controller
  // a browser only tells of the first 250 otherwise
  if (!had) performance.setResourceTimingBufferSize?.(2000)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) newer()
    else void keepWhatCame().catch(() => undefined)
    had = true
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(
      (reg) => {
        // some browsers say yes and then keep nothing
        if (!reg) return
        kept = reg
        // an app that is never closed still hears of one: when it is come back to, but not every time
        let looked = Date.now()
        let left = Date.now()
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible') return void (left = Date.now())
          if (Date.now() - left > AWAY) {
            fresh = true
            if (useNewer.getState().ready) return newer()
          }
          if (Date.now() - looked < 10 * MINUTE) return
          looked = Date.now()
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
  try {
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    // it is only for the next time
  }
  await useStore.getState().save()
  // it has nearly always taken over already
  kept?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  location.reload()
}
