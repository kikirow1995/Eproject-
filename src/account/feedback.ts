// What people say about the app, sent to the creator's account, and the answers sent back. What is written is
// kept on the device first, and goes when there is a signal: nobody has to write it twice.

import { create } from 'zustand'
import { appOf, APPS, type AppName, type Feedback } from '../features/feedback'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { storage } from '../platform/storage'
import { db } from './api'
import { useSide } from './side'
import { twoApps, useAccount } from './state'
import { blobOf, FILES } from './sync'

export type Step = 'new' | 'looking' | 'done' | 'no'
export interface FeedbackItem extends Omit<Feedback, 'pics'> {
  id: ID
  user_id: ID
  pictures: number
  status: Step
  talk: { by: 'them' | 'creator'; at: string; words: string }[]
  made_at: string
  sent_at: string
  new_to_creator: boolean
  new_to_them: boolean
}
/** Written here, and not gone yet. */
export interface Waiting extends Feedback {
  id: ID
  at: string
}
/** `app`: which of the two the page is showing what was said about. Neither: both. `news`: what the new ones are about, in words. */
export const useFeedback = create<{ waiting: Waiting[]; app?: AppName; news?: string }>(() => ({ waiting: [] }))

const KEY = 'feedback-waiting'
const kept = async () => (await (await storage()).get<Waiting[]>(KEY)) ?? []
const pictureAt = (id: ID, n: number) => `feedback/${id}/${n}.jpg`

async function post(x: Waiting): Promise<void> {
  const { error } = await db.from('feedback').insert({ id: x.id, kind: x.kind, words: x.words.trim(), place: x.place.slice(0, 120), device: x.device.slice(0, 500), trouble: x.trouble.slice(0, 4000), pictures: x.pics.length, made_at: x.at })
  // the account system is from before there was one of these: to it, that is an idea
  if (error?.code === '23514' && x.kind === 'improvement') return post({ ...x, kind: 'idea' })
  // 23505: it had got there, and only the word back was lost
  if (error && error.code !== '23505') throw new Error(error.message)
  for (const [i, data] of x.pics.entries()) {
    const { error } = await db.storage.from(FILES).upload(pictureAt(x.id, i + 1), await blobOf(data), { upsert: true, contentType: 'image/jpeg' })
    if (error) throw new Error(error.message)
  }
}

let going: Promise<void> | undefined
/** Send whatever is still here. Never twice at once. */
export function sendWaiting(): Promise<void> {
  going ??= (async () => {
    for (const x of await kept()) {
      try {
        await post(x)
      } catch (e) {
        console.warn('Feedback is still to go:', e instanceof Error ? e.message : e)
        continue
      }
      await (await storage()).set(KEY, (await kept()).filter((y) => y.id !== x.id))
    }
    useFeedback.setState({ waiting: await kept() })
  })().finally(() => (going = undefined))
  return going
}

/** Whether it has gone. If not, it is kept here and goes by itself later. */
export async function sendFeedback(x: Feedback): Promise<boolean> {
  const mine: Waiting = { ...x, id: crypto.randomUUID(), at: new Date().toISOString() }
  await (await storage()).set(KEY, [...(await kept()), mine])
  // one that is under way may have been past the point of seeing this
  await going
  await sendWaiting()
  return !(await kept()).some((y) => y.id === mine.id)
}

/** Think better of one that has not gone. */
export async function dropWaiting(id: ID): Promise<void> {
  await (await storage()).set(KEY, (await kept()).filter((y) => y.id !== id))
  useFeedback.setState({ waiting: await kept() })
}

const fine = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

export async function listFeedback(): Promise<FeedbackItem[]> {
  const { data, error } = await db.from('feedback').select('*').order('sent_at', { ascending: false }).limit(500)
  fine(error)
  return data as FeedbackItem[]
}
export const changeFeedback = async (id: ID, x: Pick<Feedback, 'kind' | 'words' | 'place'>) => fine((await db.from('feedback').update({ kind: x.kind, words: x.words.trim(), place: x.place }).eq('id', id)).error)
export const sayFeedback = async (id: ID, said: string) => fine((await db.rpc('say_feedback', { item: id, said })).error)
export const unsayFeedback = async (id: ID, nth: number) => fine((await db.rpc('unsay_feedback', { item: id, nth })).error)
export const markFeedback = async (id: ID, step: Step) => fine((await db.rpc('mark_feedback', { item: id, step })).error)
export async function deleteFeedback(x: FeedbackItem): Promise<void> {
  if (x.pictures) await db.storage.from(FILES).remove(Array.from({ length: x.pictures }, (_, i) => pictureAt(x.id, i + 1)))
  fine((await db.from('feedback').delete().eq('id', x.id)).error)
}
export async function feedbackPicture(id: ID, n: number): Promise<Blob | undefined> {
  return (await db.storage.from(FILES).download(pictureAt(id, n))).data ?? undefined
}

/** Whether there is anything on it that whoever is signed in has not seen. */
export const unseen = (x: FeedbackItem, creator: boolean) => (creator ? x.new_to_creator : x.new_to_them)

export async function sawFeedback(ids: ID[]): Promise<void> {
  for (const id of ids) await db.rpc('seen_feedback', { item: id })
  await countFeedback()
}

/** Which of the two these are about, in words. Somebody who has only EProject knows it as the app. */
const appsIn = (list: { place: string }[]): string => {
  if (!twoApps(useAccount.getState().me)) return 'the app'
  return [...new Set(list.map((x) => APPS[appOf(x.place)]))].sort().reverse().join(' and ') || 'the app'
}

/** How many there are with something new on them, for the number beside the page's name. */
export async function countFeedback(): Promise<void> {
  const me = useAccount.getState().me
  if (!me) return
  const creator = me.role === 'creator'
  const { data, count, error } = await db
    .from('feedback')
    .select('place', { count: 'exact' })
    .eq(creator ? 'new_to_creator' : 'new_to_them', true)
    .order('sent_at', { ascending: false })
    .limit(20)
  // not there to be asked yet, or out of reach: it is asked again next time round
  if (error || count === null) return
  const was = useAccount.getState().told
  useAccount.setState({ told: count })
  useFeedback.setState({ news: appsIn(data) })
  const s = useStore.getState()
  // what was there already as the app came up is on the menu, and in Home's list. On the Certiphase side it would be in the way
  if (was !== undefined && count > was && s.ui.screen !== 'feedback' && s.ui.screen !== 'home' && useSide.getState().side !== 'certiphase') s.toastWith(creator ? (count - was > 1 ? `${count - was} new things have been said about ${appsIn(data)}.` : `Somebody has said something about ${appsIn(data)}.`) : `You have an answer to something you said about ${appsIn(data)}.`, { label: 'Look', run: () => useStore.getState().setUi({ screen: 'feedback' }) })
}

/** Next time round: send what is waiting, then see what has come. */
export async function lookForFeedback(): Promise<void> {
  await sendWaiting()
  await countFeedback()
}
