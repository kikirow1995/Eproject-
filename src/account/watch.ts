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

/** What has changed for them, as they are told of it. `ai`: the app that the AI has come to, where it can be opened from what they are told. */
export function news(was: Standing, now: Standing): { words: string; ai?: App }[] {
  const out: { words: string; ai?: App }[] = []
  if (!onTeam(was) && onTeam(now)) out.push({ words: 'You have been given Certiphase as well. Its button is at the top of the page.' })
  if (onTeam(was) && !onTeam(now)) out.push({ words: 'You no longer have Certiphase. Everything you have in EProject is as it was.' })
  if (was.role === 'employee' && inEProject(now)) out.push({ words: 'You have been given EProject as well. Its button is at the top of the page.' })
  const has: Record<App, boolean> = { eproject: inEProject(now), certiphase: onTeam(now) }
  const gone = (on: boolean) => APPS.filter((app) => has[app] && was.ai && now.ai && was.ai[app] !== now.ai[app] && now.ai[app] === on)
  for (const on of [true, false]) {
    const apps = gone(on)
    // which of them is only said to somebody who has both, and not where it is the same in both
    const where = has.eproject && has.certiphase && apps.length === 1 ? ` in ${NAMES[apps[0]]}` : ''
    if (apps.length) out.push({ words: `The AI has been switched ${on ? 'on' : 'off'} for you${where}.`, ...(on ? { ai: apps.length > 1 && inTeam(now) ? 'certiphase' : apps[0] } : {}) })
  }
  return out
}
type App = 'eproject' | 'certiphase'
const APPS: readonly App[] = ['eproject', 'certiphase']
const NAMES: Record<App, string> = { eproject: 'EProject', certiphase: 'Certiphase' }
/** What they have in front of them is the company's side of the app. Whoever has only that has nothing of the other: none of its pages, and none of its messages. */
const inTeam = (now: Standing): boolean => now.role === 'employee' || useStore.getState().ui.screen === 'certiphase'

/** Open the AI of one of the two, going there first. */
async function openIn(app: App, now: Standing): Promise<void> {
  if (app === 'eproject') {
    if (inTeam(now)) (await import('./Sides')).leave()
    ;(await import('../ai/state')).openAi()
    return
  }
  if (!inTeam(now)) (await import('./Sides')).toCertiphase()
  ;(await import('../ai/team/state')).openTeamAi()
}

/** Opened some other way, the message about it has been answered, and would be in front of it. */
async function goneOnceOpen(ai: App, gone: () => void): Promise<void> {
  const its = ai === 'eproject' ? (await import('../ai/state')).useAi : (await import('../ai/team/state')).useTeamAi
  const stop = its.subscribe((s) => {
    if (s.up !== 'open') return
    stop()
    gone()
  })
}

async function tell(was: Standing, now: Standing): Promise<void> {
  const { toast, toastWith, ui, setUi } = useStore.getState()
  if (ui.screen === 'certiphase' && !onTeam(now)) setUi({ screen: 'home' })
  // what it does for them may be another thing now, and so may which Claude they can choose
  const other = was.ai?.mark !== now.ai?.mark
  if (inEProject(now) && (other || was.ai?.eproject !== now.ai?.eproject)) await import('../ai/ask').then((m) => m.lookForAi()).catch(() => {})
  if (onTeam(now) && (other || was.ai?.certiphase !== now.ai?.certiphase)) await import('../ai/team/ask').then((m) => m.lookForTeamAi()).catch(() => {})
  for (const { words, ai } of news(was, now)) {
    const go = ai && (() => void openIn(ai, now).catch((e) => console.warn('It could not be opened:', e)))
    if (now.role === 'employee') {
      const hush = (await import('../certiphase/ui/nav')).saying(words.replace(/\.$/, ''), go && { name: 'Open it', act: go })
      if (ai) await goneOnceOpen(ai, hush)
    } else if (ai && go) {
      toastWith(words, { label: 'Open it', run: go })
      const it = useStore.getState().said?.id
      await goneOnceOpen(ai, () => useStore.getState().said?.id === it && useStore.setState({ said: undefined }))
    } else toast(words, 9000)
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
