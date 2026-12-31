// The AI where everything is tried out: it is made up, as everybody there is. It answers in the page, so nothing that is said to it
// goes to anybody and nothing is paid for. It keeps to the same turns as the real one (supabase/functions/_shared/chat.ts): what it
// wants done to a job it asks the app for, and tools.ts really does it on the job that is open. That is what is being tried, all of it
// but Claude. What it knows how to do is a short list, in pretendDoes.ts.

import { type Pic, type Result, tidyResults, tidySent, titleOf } from '../../supabase/functions/_shared/chatSay'
import { USUAL } from '../../supabase/functions/_shared/models'
import { ask, Refused, whichAccount } from '../account/api'
import { MADE_UP } from '../account/state'
import type { ID } from '../model/types'
import type { Row, Tables } from '../tour/server'
import { useTry } from '../try/state'
import { answerTo, type Step, type Steps } from './pretendDoes'
import type { Can, ChatLine, Said } from './state'

/** A chat as it stands in the made-up account. */
interface Chat extends ChatLine {
  owner_id: ID
  job_id: string | null
  stopped: boolean
  made_at: string
}
interface Line extends Said {
  chat_id: ID
  /** What was asked for that this came of, so that it is only ever put down once. */
  event: string | null
}
interface Call {
  id: string
  name: string
  input: Record<string, unknown>
}
/** What it is in the middle of. */
interface Talk {
  steps: Steps
  next?: Step
  /** What it has asked to have done, until that has been. */
  waits?: Call[]
  /** The line that is open to whoever is listening. */
  line?: AbortController
}
const talks = new Map<ID, Talk>()
/** What it says or asks for next, once it has been told what came of the last thing. Nothing: that was all of it. */
const after = (steps: Steps, got: Result[] = []): Step | undefined => {
  const next = steps.next(got)
  return next.done ? undefined : next.value
}

type Hear = (line: Record<string, unknown>) => void
export interface PretendAi {
  ask(body: Row): Promise<unknown>
  live(body: Row, hear: Hear, stop: AbortController): Promise<void>
}

/** How long it thinks for, and how long over three words. As long as it takes to see what is going on, and to press Stop. */
export const pace = { thinks: 700, words: 35 }
/** Not at all while everything is being gone through by itself: nobody is there to see it. */
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, useTry.getState().busy ? 0 : ms))
const now = () => new Date().toISOString()
/** Numbered as everything made up is, so that the real account would have none of it. */
const newChat = (): ID => `${MADE_UP}a1${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')}`
let n = 0
/** For what is only spoken of while it is going on. */
const mark = (what: string) => `made-up-${what}-${++n}`

const SHUT = { month: 'You have used the AI as much as you can this month.', credit: 'There is no AI credit left. Put some more in to carry on.' }
/** Whether it is there for them is the made-up account's to say, as it goes by what they pay for. */
async function letIn(): Promise<void> {
  const can = await ask<Can>('chat', { do: 'state' })
  if (!can.may) throw new Refused('The AI has not been switched on for you.', 403)
  if (can.why) throw new Refused(SHUT[can.why], 402)
}

/** It, for whoever this is in the made-up account. */
export function openAi(t: Pick<Tables, 'ai_chats' | 'ai_said'>, me: { id: ID; role: string }): PretendAi {
  const lines = (id: ID) => (t.ai_said as Line[]).filter((x) => x.chat_id === id)
  const mine = (id: unknown): Chat => {
    const c = (t.ai_chats as Chat[]).find((x) => x.id === id && x.owner_id === me.id)
    if (!c) throw new Refused('That chat could not be found.', 404)
    return c
  }
  const put = (chat: ID, who: Said['who'], words: string, event: string | null = null, more: Said['more'] = {}): Said => {
    const was = event && lines(chat).find((x) => x.event === event)
    const line = was || { id: Math.max(0, ...(t.ai_said as Line[]).map((x) => x.id)) + 1, chat_id: chat, at: now(), who, words, more, event }
    if (!was) t.ai_said.push(line)
    const { chat_id: _chat, event: _event, ...said } = line
    return structuredClone(said)
  }
  /** Something that it was waiting for is not coming. */
  function leave(c: Chat): void {
    for (const x of talks.get(c.id)?.waits ?? []) put(c.id, 'did', '', x.id, { name: x.name, dropped: true })
    talks.delete(c.id)
    Object.assign(c, { status: 'idle' } satisfies Partial<Chat>)
  }

  /** From one step to the next, until there is something for the app to do or it has said all that it has to say. */
  async function goOn(c: Chat, hear: Hear, stop: AbortController): Promise<void> {
    const talk = talks.get(c.id)!
    const of = whichAccount()
    talk.line = stop
    /** Nobody is listening any more: they have stopped it, or they are somebody else by now. */
    const over = () => stop.signal.aborted || of !== whichAccount() || talks.get(c.id) !== talk || talk.line !== stop
    const step = talk.next
    hear({ t: 'thinking' })
    await wait(pace.thinks)
    if (over()) return
    c.last_at = now()
    if (!step) {
      talks.delete(c.id)
      c.status = 'idle'
      return hear({ t: 'end', why: 'done', pence: 0 })
    }
    if ('calls' in step) {
      talk.next = undefined
      talk.waits = step.calls.map(([name, input]) => ({ id: mark('call'), name, input }))
      c.status = 'asking'
      return hear({ t: 'calls', calls: talk.waits, device: c.device })
    }
    const id = mark('words')
    const bits = step.say.match(/\S+\s*/g) ?? []
    for (let i = 0; i < bits.length; i += 3) {
      hear({ t: 'text', id, i: 0, d: bits.slice(i, i + 3).join('') })
      await wait(pace.words)
      if (over()) return
    }
    hear({ t: 'said', m: put(c.id, 'ai', step.say) })
    talk.next = after(talk.steps)
    // the last of what it has to say is the end of it: there is nothing more to think about
    if (talk.next) return goOn(c, hear, stop)
    talks.delete(c.id)
    c.status = 'idle'
    hear({ t: 'end', why: 'done', pence: 0 })
  }

  async function send(body: Row, hear: Hear, stop: AbortController): Promise<void> {
    await letIn()
    const s = tidySent(body)
    if (!s.words && !s.files.length) throw new Refused('There is nothing to send.', 400)
    const was = body.chat ? mine(body.chat) : undefined
    // it was left in the middle of something: that is over with first
    if (was && was.status !== 'idle') leave(was)
    const at = now()
    const working = {
      status: 'working',
      stopped: false,
      device: typeof body.device === 'string' ? body.device : '',
      model: typeof body.model === 'string' ? body.model : USUAL.model,
      effort: typeof body.effort === 'string' ? body.effort : USUAL.effort,
      last_at: at,
      ...(s.job ? { job_id: s.job.id, job_name: s.job.name } : {}),
    } as const
    const c: Chat = was ? Object.assign(was, working) : { id: newChat(), owner_id: me.id, title: titleOf(s), job_id: null, job_name: '', pence: 0, made_at: at, ...working }
    if (!was) t.ai_chats.push(c)
    const line = put(c.id, 'you', s.words, null, s.files.length ? { files: s.files as Pic[] } : {})
    const steps = answerTo({ words: s.words, pics: s.files.length, role: me.role })
    talks.set(c.id, { steps, next: after(steps) })
    hear({ t: 'chat', chat: { id: c.id, title: c.title, model: c.model, effort: c.effort } })
    hear({ t: 'said', m: line })
    await goOn(c, hear, stop)
  }

  /** What was missed, and then on from there. */
  async function listen(body: Row, hear: Hear, stop: AbortController): Promise<void> {
    const c = mine(body.chat)
    if (body.take === true && typeof body.device === 'string') c.device = body.device
    for (const { chat_id: _chat, event: _event, ...m } of lines(c.id)) if (m.id > (Number(body.after) || 0)) hear({ t: 'said', m: structuredClone(m) })
    const talk = talks.get(c.id)
    if (!talk) c.status = 'idle'
    if (c.status === 'idle') return hear({ t: 'end', why: 'done', pence: 0 })
    if (talk!.waits) return hear({ t: 'calls', calls: talk!.waits, device: c.device })
    await goOn(c, hear, stop)
  }

  /** What came of what the app was asked to do. */
  async function results(body: Row, hear: Hear, stop: AbortController): Promise<void> {
    const c = mine(body.chat)
    const talk = talks.get(c.id)
    const got: Result[] = tidyResults(body.results)
    const asked = talk?.waits
    if (!asked || !got.length) throw new Refused('There is nothing waiting for that any more.', 409)
    for (const r of got) hear({ t: 'said', m: put(c.id, 'did', r.did, r.id, { name: asked.find((x) => x.id === r.id)?.name ?? '', ...(r.wrong ? { wrong: true } : {}), ...(r.made ? { made: r.made } : {}) }) })
    talk.waits = undefined
    c.status = 'working'
    // in the order that they were asked for, whatever order they were done in
    talk.next = after(talk.steps, asked.flatMap((x) => got.find((r) => r.id === x.id) ?? []))
    await goOn(c, hear, stop)
  }

  return {
    async ask(body) {
      switch (body.do) {
        // it is there to go with what is said. What is in it is never looked at, and it is not kept
        case 'file':
          await letIn()
          if (typeof body.data !== 'string' || !body.data.startsWith('/9j/')) throw new Refused('That is not a picture.', 400)
          return { id: mark('picture') }
        case 'stop': {
          const c = mine(body.id)
          if (c.status !== 'idle') leave(Object.assign(c, { stopped: true }))
          return { ok: true, pence: 0 }
        }
        case 'delete': {
          const c = mine(body.id)
          leave(c)
          t.ai_chats = t.ai_chats.filter((x) => x.id !== c.id)
          t.ai_said = t.ai_said.filter((x) => x.chat_id !== c.id)
          return { ok: true }
        }
        default:
          throw new Error(`Not in the try-out yet: chat/${String(body.do)}`)
      }
    },
    async live(body, hear, stop) {
      switch (body.do) {
        case 'send':
          return send(body, hear, stop)
        case 'listen':
          return listen(body, hear, stop)
        case 'results':
          return results(body, hear, stop)
        default:
          throw new Error(`Not in the try-out yet: chat/${String(body.do)}`)
      }
    },
  }
}
