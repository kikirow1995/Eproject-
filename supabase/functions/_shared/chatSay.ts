// What is said to Claude for somebody in a chat, and how what comes back is taken. Nothing in here asks anybody anything, so that it can
// be tested by itself.

type Row = Record<string, unknown>
const row = (x: unknown): Row => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Row) : {})
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
/** A letter that is none at all, as comes in with the words on a page of a PDF, and half of an emoji that was cut in two: the database takes neither. */
const ODD = /[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g
export const clean = (x: string): string => x.replaceAll('\0', '').replace(ODD, (m) => (m.length === 2 ? m : '\ufffd'))
const words = (x: unknown, most: number): string => (typeof x === 'string' ? clean(x.trim().slice(0, most)) : '')

/** A picture that goes with what is said. It is at Anthropic already, by its number there. */
export interface Pic {
  id: string
  name: string
  /** Which room it is of, or what it is. */
  label: string
  /** Anything they said about it. */
  note: string
  kind: 'photo' | 'plan' | 'sketch' | 'page' | 'view'
  /** What the app could read off it by itself: the words and sizes on a page of a PDF, or where each line of a sketch goes. */
  read: string
  /** A small one, for showing in the chat afterwards. */
  thumb: string
}
export interface Sent {
  words: string
  files: Pic[]
  /** What the app says of where they are and what is open. They do not see it. */
  app: string
  job?: { id: string; name: string }
}

const KINDS: Record<Pic['kind'], string> = { photo: 'Photo', plan: 'Floor plan', sketch: 'A sketch they drew', page: 'Page', view: 'A view from the app' }
/** The most pictures with one message, and the most letters. */
export const MOST_FILES = 40
export const MOST_WORDS = 20000
/** How much of a line there is room for where it is kept, in letters, and some to spare. */
const ROOM = 540000
/** What goes with a line as it will fit there. All that Claude is told of each picture is kept; of the small ones that are only for showing it in the chat, as many as there is the room for. */
function fitting(files: Pic[]): Pic[] {
  let left = ROOM - files.reduce((n, f) => n + JSON.stringify({ ...f, thumb: '' }).length, 0)
  return files.map((f) => ((left -= f.thumb.length) < 0 ? { ...f, thumb: '' } : f))
}

export function tidySent(raw: unknown): Sent {
  const x = row(raw)
  const job = row(x.job)
  // the app does not send so much. One that is older does, and then it is not to be taken for the whole of it
  const over = typeof x.words === 'string' && x.words.trim().length > MOST_WORDS
  return {
    words: `${words(x.words, MOST_WORDS)}${over ? '\n(There was more than this. It was too long to send at once, so the rest of it was left out.)' : ''}`,
    app: words(x.app, 60000),
    files: fitting(
      list(x.files)
        .map((f) => {
          const y = row(f)
          const kind = (Object.keys(KINDS) as Pic['kind'][]).find((k) => k === y.kind) ?? 'photo'
          const thumb = typeof y.thumb === 'string' && y.thumb.length < 16000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(y.thumb) ? y.thumb : ''
          return { id: words(y.id, 200), name: words(y.name, 120), label: words(y.label, 80), note: words(y.note, 2000), kind, read: words(y.read, 6000), thumb }
        })
        .filter((f) => /^[\w-]{4,200}$/.test(f.id))
        .slice(0, MOST_FILES),
    ),
    ...(typeof job.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(job.id) ? { job: { id: job.id, name: words(job.name, 300) } } : {}),
  }
}

export type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'file'; file_id: string } | { type: 'base64'; media_type: 'image/jpeg'; data: string } }
const say = (text: string): Block => ({ type: 'text', text })

const about = (f: Pic, n: number) => `${KINDS[f.kind]} ${n}${f.label ? `: ${f.label}` : ''}${f.note ? `. They say: ${JSON.stringify(f.note)}` : ''}${f.read ? `\n${f.kind === 'sketch' ? 'As they drew it' : 'Written on it'}:\n${f.read}` : ''}`

/** One message, as Claude gets it: what the app says first, then each picture under what it is of, and last what they said. */
export function contentOf(s: Sent, before?: { recap: string; files: Pic[] }): Block[] {
  const out: Block[] = []
  if (before?.recap) out.push(say(`<so_far>\nThis chat was already under way. What has been said in it, oldest first:\n${before.recap}\n</so_far>`))
  before?.files.forEach((f, i) => out.push(say(`Sent earlier. ${about(f, i + 1)}`), { type: 'image', source: { type: 'file', file_id: f.id } }))
  if (s.app) out.push(say(`<app>\n${s.app}\n</app>`))
  s.files.forEach((f, i) => out.push(say(about(f, i + 1)), { type: 'image', source: { type: 'file', file_id: f.id } }))
  out.push(say(s.words || (s.files.length ? 'These are for you to look at.' : 'Hello.')))
  return out
}

export interface Line {
  id?: number
  who: string
  words: string
  more?: { files?: Pic[]; name?: string } | null
}
const NAMES: Record<string, string> = { you: 'Them', ai: 'You', did: 'You had the app do this', note: 'The app' }
/** What has been said so far, short enough to be said again: the newest of it, when there is a lot. */
export function recapOf(lines: readonly Line[], most = 40000): string {
  const out: string[] = []
  let left = most
  for (const l of [...lines].reverse()) {
    const pics = l.more?.files?.length ? ` [with ${l.more.files.length} pictures: ${l.more.files.map((f) => f.label || f.name || f.kind).join(', ').slice(0, 400)}]` : ''
    const text = `${NAMES[l.who] ?? l.who}: ${l.words.length > 4000 ? `${l.words.slice(0, 4000)}…` : l.words}${pics}`
    if (text.length > left) {
      out.push('(There was more before this.)')
      break
    }
    left -= text.length + 1
    out.push(text)
  }
  return out.reverse().join('\n')
}
/** The pictures worth showing again to one that has not seen them: the last of them. */
export const filesIn = (lines: readonly Line[], most = 20): Pic[] =>
  lines
    .flatMap((l) => l.more?.files ?? [])
    .slice(-most)
    .map((f) => ({ ...f, read: f.read ?? '' }))

/** What a chat goes by until they call it something else. */
export function titleOf(s: Pick<Sent, 'words' | 'files'>): string {
  const first = s.words.split('\n').map((x) => x.trim()).find(Boolean) ?? s.files.map((f) => f.label || f.name).filter(Boolean).join(', ')
  return !first ? 'A new chat' : first.length > 70 ? `${clean(first.slice(0, 67)).replace(/\s+\S*$/, '')}…` : first
}

export interface Result {
  id: string
  text: string
  pics: string[]
  wrong: boolean
  /** What was done, in a line, for whoever reads the chat. */
  did: string
  /** Which one in their library it was about, so that the chat can show it. */
  made?: string
}
/** What the app says came of what it was asked to do. */
export const tidyResults = (raw: unknown): Result[] =>
  list(raw)
    .slice(0, 60)
    .map((r) => {
      const y = row(r)
      return {
        id: words(y.id, 200),
        text: words(y.text, 80000) || 'Done.',
        pics: list(y.pics).filter((p): p is string => typeof p === 'string' && p.length < 4000000 && /^[A-Za-z0-9+/]+=*$/.test(p.slice(0, 400))).slice(0, 4),
        wrong: y.wrong === true,
        did: words(y.did, 400),
        ...(typeof y.made === 'string' && /^[\w-]{1,60}$/.test(y.made) ? { made: y.made } : {}),
      }
    })
    .filter((r) => r.id)

export const resultContent = (r: Result): Block[] => [say(r.text), ...r.pics.map((data): Block => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }))]

/** How a turn came to its end, and what is said about it where it did not end by itself. */
export function endOf(stop: string, error: { type?: string; message?: string } | undefined, o: { pays: boolean; stopped: boolean }): { why: string; words?: string } {
  if (o.stopped) return { why: 'stopped' }
  if (error?.type === 'billing_error' || /credit balance|spend limit/i.test(error?.message ?? '')) return { why: 'billing', words: NO_MONEY }
  switch (stop) {
    case 'end_turn':
      return { why: 'done' }
    case 'budget_reached':
      return o.pays ? { why: 'budget', words: 'That is as far as the AI credit goes for one request, or as far as what is left of it. It has stopped where it was: say “carry on” and it will.' } : { why: 'budget', words: 'It has come to the most that one request can cost, so it has stopped where it was. Say “carry on” and it will.' }
    case 'refusal':
      return { why: 'refusal', words: 'Claude would not go on with that. Try asking for it another way.' }
    case 'retries_exhausted':
      return { why: 'busy', words: 'Claude is busy just now, so it stopped there. Wait a minute, then say “carry on”.' }
    default:
      return { why: 'over', words: 'It came to a stop before it was finished. Say “carry on” to go on from here.' }
  }
}
export const NO_MONEY = 'The credit that this app has with Anthropic has run out. Whoever runs the app needs to add some at platform.claude.com.'
