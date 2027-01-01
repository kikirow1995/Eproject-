// What the creator gives somebody, or takes away, is so within moments of its being done. While the app is on the screen it asks every few seconds where
// they stand, and at once when it is come back to: the button for the other app comes or goes with the answer, and so does the AI. It is asked elsewhere as
// well, each time that anything is saved, and they are told of what has changed whichever of them found it. Fetched once they are in.

import { useStore } from '../model/store'
import { check } from './api'
import { inEProject, onTeam, type Standing, useAccount } from './state'

/** It is one small question, and this is as long as anybody waits for a button that they have just been given. */
export const EVERY = 15_000

/** Something is being typed, or a page is up over the one under it. */
const inTheMiddle = (): boolean => {
  const at = document.activeElement
  return !!document.querySelector('[role="dialog"], [aria-modal="true"]') || (at instanceof HTMLElement && at.matches('input, textarea, select, [contenteditable="true"]'))
}

/** What has changed for them, as they are told of it. */
export function news(was: Standing, now: Standing): { words: string; ai?: boolean }[] {
  const out: { words: string; ai?: boolean }[] = []
  if (!onTeam(was) && onTeam(now)) out.push({ words: 'You have been given Certiphase as well. Its button is at the top of the page.' })
  if (onTeam(was) && !onTeam(now)) out.push({ words: 'You no longer have Certiphase. Everything you have in EProject is as it was.' })
  if (was.role === 'employee' && inEProject(now)) out.push({ words: 'You have been given EProject as well. Its button is at the top of the page.' })
  if (was.ai && now.ai && inEProject(now) && was.ai.eproject !== now.ai.eproject) out.push(now.ai.eproject ? { words: 'The AI has been switched on for you.', ai: true } : { words: 'The AI has been switched off for you.' })
  return out
}

async function tell(was: Standing, now: Standing): Promise<void> {
  const { toast, toastWith, ui, setUi } = useStore.getState()
  if (ui.screen === 'certiphase' && !onTeam(now)) setUi({ screen: 'home' })
  const aiChanged = was.ai?.mark !== now.ai?.mark || was.ai?.eproject !== now.ai?.eproject
  // what it does for them may be another thing now, and so may which Claude they can choose
  if (aiChanged) await import('../ai/ask').then((m) => m.lookForAi()).catch(() => {})
  for (const x of news(was, now)) {
    if (x.ai) toastWith(x.words, { label: 'Open it', run: () => void import('../ai/state').then((m) => m.openAi()) })
    else toast(x.words, 9000)
  }
}

/** Begin asking. What is given back stops it. `from`: how they stood as they came in, from what was kept on the device, which may have been told otherwise since. */
export function watchStanding(from?: Standing): () => void {
  const changed = (was: Standing | undefined, now: Standing | undefined) => {
    if (was && now && was !== now && was.id === now.id && !was.madeUp && !now.madeUp) tell(was, now).catch((e) => console.warn('They could not be told of it:', e))
  }
  changed(from, useAccount.getState().me)
  const told = useAccount.subscribe((s, before) => changed(before.me, s.me))
  let asking = false
  let asked = Date.now()
  const look = async () => {
    const was = useAccount.getState().me
    if (asking || !was || was.madeUp || document.visibilityState !== 'visible' || navigator.onLine === false) return
    // whoever has only Certiphase is about to have another page altogether, which waits until they have finished what they are typing
    if (was.role === 'employee' && inTheMiddle()) return
    asking = true
    asked = Date.now()
    try {
      await check()
    } catch (e) {
      console.warn('Where they stand could not be asked:', e)
    } finally {
      asking = false
    }
  }
  const back = () => void (Date.now() - asked > 2000 && look())
  const t = setInterval(() => void look(), EVERY)
  document.addEventListener('visibilitychange', back)
  window.addEventListener('focus', back)
  window.addEventListener('online', back)
  return () => {
    told()
    clearInterval(t)
    document.removeEventListener('visibilitychange', back)
    window.removeEventListener('focus', back)
    window.removeEventListener('online', back)
  }
}
