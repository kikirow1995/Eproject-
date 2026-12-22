// The app open twice on one device — in a browser tab and as the installed app, or in two tabs. They
// share what is saved, so each is told when another has written something and looks again.

const channel = (() => {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return undefined
  try {
    return new BroadcastChannel('eproject')
  } catch {
    return undefined
  }
})()

/** Something has just been saved here. */
export const tellOthers = (): void => channel?.postMessage('saved')

/** Called when another window has saved something, and on coming back to this one, which may have been asleep at the time. */
export function onOthers(look: () => void): void {
  if (channel) channel.onmessage = () => look()
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && look())
}
