// Who can have the AI, what it does for them and which Claude it is, as the creator says it: for everybody of a kind, and for anybody by name. What has not
// been said of somebody by name is as it is for everybody like them.

import { type Effort, EFFORTS, MODELS, type Open } from '../../supabase/functions/_shared/models'
import { type Side, SKILLS } from '../../supabase/functions/_shared/skills'
import type { ID } from '../model/types'
import { db } from './api'

/** What is so for everybody that nothing else has been said of. */
export interface AiRules {
  /** Engineers in the creator's own company, at other companies, and customers; and the people who work in Certiphase. */
  company: boolean
  engineers: boolean
  customers: boolean
  staff: boolean
  /** On top of what Anthropic charge and the card company keep, in per cent. */
  fee: number
  /** What a dollar costs, in pounds. */
  rate: number
  open: Open
  cp_open: Open
  turn_cents: number
  month_cents: number
  put_in_cents: number | null
  put_in_at: string | null
}
const RULES = 'company,engineers,customers,staff,fee,rate,open,cp_open,turn_cents,month_cents,put_in_cents,put_in_at'
/** The account system is from before this could be said. */
export class TooOld extends Error {}
export async function rulesNow(): Promise<AiRules> {
  const { data, error } = await db.from('ai_settings').select(RULES).single()
  if (error) throw error.code === '42703' ? new TooOld() : new Error(error.message)
  const x = data as unknown as AiRules
  return { ...x, rate: Number(x.rate) }
}

/** Say how it is for everybody. */
export async function sayForAll(x: Partial<AiRules>): Promise<void> {
  const { error } = await db.from('ai_settings').update(x).eq('one', true)
  if (error) throw new Error(error.message)
}

/** What has been said of somebody by name. */
export interface AiPerson {
  id: ID
  eproject: boolean | null
  certiphase: boolean | null
  /** What it does not do for them: see SKILLS. */
  off: string[]
  open: Open | null
  cp_open: Open | null
  /** The creator pays for what they use, though others like them pay for their own. */
  free: boolean
  /** The most that they can use in a month, in US cents, where the creator pays. */
  month_cents: number | null
}
export const plain = (id: ID): AiPerson => ({ id, eproject: null, certiphase: null, off: [], open: null, cp_open: null, free: false, month_cents: null })
export async function saidOfThem(id: ID): Promise<AiPerson> {
  const { data, error } = await db.from('ai_people').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return { ...plain(id), ...(data as unknown as AiPerson | null) }
}
/** Said at once: it is so for them in a few seconds, in the middle of a chat as well. */
export async function say(id: ID, x: Partial<Omit<AiPerson, 'id'>>): Promise<void> {
  const { error } = await db.from('ai_people').upsert({ id, ...x })
  if (error) throw new Error(error.message)
}
/** Nothing is said of them by name any more. */
export async function asEverybody(id: ID): Promise<void> {
  const { error } = await db.from('ai_people').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** What matters of somebody here. */
export interface Whom {
  id: ID
  kind: 'engineer' | 'customer'
  /** In the creator's own company. */
  ours: boolean
}
/** How the switch is for everybody like them. */
export const usually = (p: Pick<Whom, 'kind' | 'ours'>, side: Side, s: Pick<AiRules, 'company' | 'engineers' | 'customers' | 'staff'>): boolean => (side === 'certiphase' ? s.staff : p.kind === 'customer' ? s.customers : p.ours ? s.company : s.engineers)
/** Switch it on or off for somebody. As it is for everybody like them, there is nothing to say of them by name, and they go along with any change to that. */
export const switchTo = (p: Whom, side: Side, on: boolean, s: Parameters<typeof usually>[2]): Partial<AiPerson> => ({ [side]: on === usually(p, side, s) ? null : on })
/** Whether the creator pays for what they use in EProject. In Certiphase that is always so. */
export const onTheHouse = (p: Pick<Whom, 'ours'>, x: Pick<AiPerson, 'free'>): boolean => p.ours || x.free
/** Whether there is anything for it to do there yet. */
export const isIn = (side: Side): boolean => SKILLS.some((s) => s.side === side)

/** What a model can be had at is one thing more, or one fewer. Nothing: that would leave none of them, and then it is the switch that is wanted. */
export function setLevel(open: Open, model: string, effort: Effort, on: boolean): Open | undefined {
  const next = { ...open, [model]: EFFORTS.filter((e) => (e === effort ? on : !!open[model]?.includes(e))) }
  return MODELS.some((m) => next[m.id]?.length) ? next : undefined
}
/** The whole of a model, on or off. Opened, it is as hard as the hardest of the others can think, or up to High. */
export function setModel(open: Open, model: string, on: boolean): Open | undefined {
  const top = Math.max(EFFORTS.indexOf('high'), ...MODELS.filter((m) => m.id !== model).flatMap((m) => (open[m.id] ?? []).map((e) => EFFORTS.indexOf(e))))
  const next = { ...open, [model]: on ? EFFORTS.slice(0, top + 1) : [] }
  return MODELS.some((m) => next[m.id]?.length) ? next : undefined
}
