// Telling whoever runs the app that something in it is wrong, or could be better. The page it was on, and what
// it was being used on, go with it, so that nobody has to be asked. Where people sign in it goes to the creator
// (src/account/feedback.ts); where they do not, it is put into words to copy or send on.

import { create } from 'zustand'
import { useStore, type UI } from '../model/store'

export type FeedbackKind = 'problem' | 'idea' | 'improvement' | 'question'
export const KINDS: Record<FeedbackKind, { label: string; ask: string }> = {
  problem: { label: 'Problem', ask: 'What went wrong? Say what you pressed, and what you thought would happen.' },
  idea: { label: 'Idea', ask: 'What would make it better?' },
  improvement: { label: 'Improvement', ask: 'What could be easier, clearer or quicker?' },
  question: { label: 'Question', ask: 'What would you like to know?' },
}

export interface Feedback {
  kind: FeedbackKind
  words: string
  /** The page it is about. */
  place: string
  /** What it was being used on. */
  device: string
  /** What the app itself noticed going wrong. */
  trouble: string
  /** Pictures of it, as data. */
  pics: string[]
}
/** The most pictures with one. */
export const MOST_PICS = 4

type Draft = Pick<Feedback, 'kind' | 'words' | 'place' | 'pics'>
/** The sheet to write it on: up or not, and what has been written on it and not sent. That stays if it is put away, to go and get a picture. */
export const useTelling = create<{ up: boolean; trouble?: string; draft?: Draft }>(() => ({ up: false }))

const TABS: Record<string, string> = { jobs: 'Jobs on a build', circuits: 'Circuits', test: 'Test', certs: 'Certificates', assets: 'Assets', progress: 'Progress', notes: 'Notes' }
const MORE: Record<string, string> = {
  project: 'Build details',
  files: 'Files on a build',
  photos: 'Photos',
  prices: 'Materials and prices',
  materials: 'Materials and prices',
  drawings: 'Drawings to print',
  share: 'Sending a build to somebody',
}
const SCREENS: Partial<Record<UI['screen'], string>> = {
  home: 'Home',
  jobs: 'Builds and folders',
  settings: 'Settings',
  tools: 'Calculators',
  library: 'Certificates',
  things: 'Library',
  shared: 'Shared jobs and notes',
  films: 'Films and builds',
  try: 'Try it out',
  papers: 'Documents',
  people: 'People',
  requests: 'Requests',
  learning: 'Learning',
  account: 'Account',
}
const VIEWS: Record<UI['mode'], string> = { '2d': 'Plan', '3d': '3D', walk: 'Walk' }

/** There are two apps in one here, and the page that something is said about has the other one's name in front of it. */
export type AppName = 'eproject' | 'certiphase'
export const APPS: Record<AppName, string> = { eproject: 'EProject', certiphase: 'Certiphase' }
export const appOf = (place: string): AppName => (/^Certiphase(:|$)/.test(place) ? 'certiphase' : 'eproject')
export const pageOf = (place: string): string => place.replace(/^Certiphase(: |$)/, '')

/** Every page there is to choose from. `theirs`: the ones a customer has. `boss`: only whoever runs the app has it. */
export const PLACES: { name: string; theirs?: boolean; boss?: boolean }[] = [
  { name: 'Home', theirs: true },
  { name: 'Builds and folders' },
  { name: 'Plan', theirs: true },
  { name: '3D', theirs: true },
  { name: 'Walk', theirs: true },
  { name: 'Jobs on a build', theirs: true },
  { name: 'Circuits', theirs: true },
  { name: 'Working diagrams' },
  { name: 'Test', theirs: true },
  { name: 'Certificates', theirs: true },
  { name: 'Assets', theirs: true },
  { name: 'Progress', theirs: true },
  { name: 'Notes', theirs: true },
  { name: 'Files on a build', theirs: true },
  { name: 'Photos', theirs: true },
  { name: 'Build details', theirs: true },
  { name: 'Materials and prices' },
  { name: 'Documents' },
  { name: 'Quotes and invoices', theirs: true },
  { name: 'Drawings to print', theirs: true },
  { name: 'Sending a build to somebody' },
  { name: 'Library' },
  { name: 'Shared jobs and notes' },
  { name: 'Learning' },
  { name: 'Calculators' },
  { name: 'Settings' },
  { name: 'Signing in or paying', theirs: true },
  { name: 'Requests', theirs: true },
  { name: 'Account', theirs: true },
  { name: 'People' },
  { name: 'Films and builds', boss: true },
  { name: 'Try it out', boss: true },
  { name: 'The demos' },
  { name: 'Somewhere else', theirs: true },
]

/** The name of the page that is showing. Undefined: a menu on the way to somewhere, which nobody means. */
export function placeName(ui: Pick<UI, 'screen' | 'tab' | 'mode' | 'moreView' | 'labId'>, inJob: boolean): string | undefined {
  if (ui.screen !== 'project' || !inJob) return ui.screen === 'project' ? 'Home' : SCREENS[ui.screen]
  if (ui.tab === 'model') return VIEWS[ui.mode]
  if (ui.tab === 'more') return MORE[ui.moreView ?? 'menu']
  return ui.tab === 'circuits' && ui.labId ? 'Working diagrams' : TABS[ui.tab]
}

let last = 'Home'
const noticed: { at: number; text: string }[] = []

/** Something has gone wrong in the app itself: kept for a while, in case somebody says so. */
export function noticeTrouble(e: unknown, where = ''): void {
  const text = `${e instanceof Error ? `${e.name}: ${e.message}` : String((e as { message?: string } | null)?.message ?? e)}${where}`.slice(0, 300)
  // a browser grumbling about its own drawing is nothing to anybody
  if (/ResizeObserver|^Script error/.test(text) || noticed[noticed.length - 1]?.text === text) return
  noticed.push({ at: Date.now(), text })
  if (noticed.length > 5) noticed.shift()
}
/** What has gone wrong in the last few minutes. */
export const troubleLately = (now = Date.now()): string => noticed.filter((x) => now - x.at < 10 * 60000).map((x) => x.text).join('\n')

/**
 * What to tell somebody about something that went wrong. A fault in the app itself has no words in it that are any
 * use to them ("e.circuits is not iterable"): they get `otherwise`, and the rest is kept to go with what they say about it.
 */
export function whatWentWrong(e: unknown, otherwise = 'That did not work. If it happens again, say so from Feedback: what went wrong is sent with it.'): string {
  if ((e as { name?: string } | null)?.name === 'QuotaExceededError') return 'There is no room left on this device. Clear some space, then try again.'
  const fault = [TypeError, RangeError, ReferenceError, SyntaxError, DOMException].some((k) => e instanceof k)
  if (fault) noticeTrouble(e)
  const said = e instanceof Error ? e.message : ((e as { message?: string } | null)?.message ?? String(e ?? ''))
  return fault || !said ? otherwise : said
}

/** Keep an eye on which page is showing, and on anything that goes wrong. */
export function watchForFeedback(): void {
  useStore.subscribe((s, was) => {
    if (s.ui === was.ui && s.project === was.project) return
    last = placeName(s.ui, !!s.project) ?? last
  })
  window.addEventListener('error', (e) => noticeTrouble(e.error ?? e.message, e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno}:${e.colno})` : ''))
  window.addEventListener('unhandledrejection', (e) => noticeTrouble(e.reason))
}

/** The page that they are on, or were on before the menu that they are on now. */
export const pageNow = (): string => placeName(useStore.getState().ui, !!useStore.getState().project) ?? last

/** Put the sheet up. `trouble`: what the page that asked for it had just come up against. */
export function tellUs(trouble?: string): void {
  if (trouble) noticeTrouble(trouble)
  const { draft } = useTelling.getState()
  useTelling.setState({ up: true, trouble: troubleLately(), draft: draft && (draft.words.trim() || draft.pics.length) ? draft : { kind: 'problem', words: '', place: pageNow(), pics: [] } })
}

/** Which copy of the app this is: when it was made. */
export const madeAt = (): string => (typeof __BUILD__ === 'undefined' ? '' : __BUILD__)

/** The kind of phone or computer, what is showing the app, how big its screen is, and which copy of the app. */
export function deviceWords(
  n: { userAgent: string; maxTouchPoints: number },
  w: { wide: number; high: number; installed: boolean; seen?: { high: number; top: number }; made: string },
): string {
  const ua = n.userAgent
  const ios = /(?:iPhone )?OS (\d+)[_.](\d+)/.exec(ua)
  const mac = /Macintosh/.test(ua)
  const what = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua) || (mac && n.maxTouchPoints > 1)
      ? 'iPad'
      : /Android/.test(ua)
        ? `Android ${/Mobile/.test(ua) ? 'phone' : 'tablet'}`
        : /Windows/.test(ua)
          ? 'Windows'
          : mac
            ? 'Mac'
            : /CrOS/.test(ua)
              ? 'Chromebook'
              : /Linux/.test(ua)
                ? 'Linux'
                : 'Something else'
  const system = /iPhone|iPad/.test(ua) && ios ? `iOS ${ios[1]}.${ios[2]}` : (/Android ([\d.]+)/.exec(ua)?.[0] ?? '')
  const by = ([[/Edg(?:A|iOS)?\/(\d+)/, 'Edge'], [/SamsungBrowser\/(\d+)/, 'Samsung Internet'], [/OPR\/(\d+)/, 'Opera'], [/(?:FxiOS|Firefox)\/(\d+)/, 'Firefox'], [/(?:CriOS|Chrome)\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari']] as const)
    .map(([re, name]) => ({ name, v: re.exec(ua)?.[1] }))
    .find((x) => x.v)
  const size = `screen ${Math.round(w.wide)} × ${Math.round(w.high)}`
  // where the browser and the page do not agree on how much can be seen, which is behind most things that are cut off
  const cut = w.seen && (Math.abs(w.seen.high - w.high) > 2 || w.seen.top > 2) ? ` (${Math.round(w.seen.high)} of it in sight${w.seen.top > 2 ? `, from ${Math.round(w.seen.top)}` : ''})` : ''
  return [what, system !== what && system, by && `${by.name} ${by.v}`, w.installed ? 'on the home screen' : 'in the browser', size + cut, w.made && `app of ${w.made}`].filter(Boolean).join(' · ')
}

/** What this is being used on, now. */
export function thisDevice(): string {
  const v = window.visualViewport
  return deviceWords(navigator, {
    wide: window.innerWidth,
    high: window.innerHeight,
    installed: !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
    seen: v && v.scale < 1.05 ? { high: v.height, top: v.offsetTop } : undefined,
    made: madeAt(),
  })
}

/** All of it in plain words, to paste into a message to whoever can put it right. */
export function inWords(x: Omit<Feedback, 'pics'> & { pics?: number; who?: string; when?: string }): string {
  return [
    `${KINDS[x.kind].label}${x.place ? ` – ${x.place}` : ''}${x.when ? ` (${x.when})` : ''}`,
    x.words.trim(),
    '',
    x.who && `From: ${x.who}`,
    x.device && `On: ${x.device}`,
    x.pics ? `With ${x.pics} picture${x.pics === 1 ? '' : 's'}` : '',
    x.trouble && `The app noticed: ${x.trouble.split('\n').join('; ')}`,
  ]
    .filter((l, i) => l || i === 2)
    .join('\n')
    .trim()
}
