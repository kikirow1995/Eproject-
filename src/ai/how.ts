// How things are done in the app, in the words of its own demos. They go through every page a step at a time, press the real
// buttons, and are kept true by their tests: so what is told here is what somebody will find.

import type { As, Section, Show, Step } from '../tour/step'

const SMALL = new Set(
  'a an and any app are as at be by can could did do does for from get give go had has have how i if in into is it its just let like make me my need new no not of off on one or our out over put see set should show so some someone somebody something tell than that the their them then there they thing this to too up us use want was way we were what when where which who why will with would you your'.split(' '),
)
/** Who it is done to or for says less about what is being done than any other word does. */
const WHO = new Set(['customer', 'client', 'engineer', 'electrician', 'they', 'people'].map((w) => w.replace(/e$/, '')))
/** Words people use for what the demos call something else. */
const SAME: Record<string, string> = {
  // people say job for the build as well as for the work that is done there
  job: 'build', project: 'build', explain: 'scene', explained: 'scene', step: 'scene', steps: 'scene', task: 'job', instruction: 'scene',
  estimate: 'quote', quotation: 'quote', bill: 'invoice', client: 'customer', homeowner: 'customer', mail: 'email', plug: 'socket', consumer: 'board', fusebox: 'board', fuseboard: 'board', breaker: 'circuit', fuse: 'circuit',
  cert: 'certificate', certs: 'certificate', eicr: 'certificate', eic: 'certificate', report: 'certificate', picture: 'photo', image: 'photo', erase: 'delete', remove: 'delete', storey: 'floor', upstairs: 'floor',
  diary: 'day', calendar: 'day', appointment: 'day', staff: 'engineer', employee: 'engineer', invite: 'link', membership: 'pay', subscription: 'pay', charge: 'price', hours: 'log', tripping: 'off', voltage: 'volt', scale: 'size', patio: 'garden', decking: 'garden',
  couch: 'sofa', settee: 'sofa', armchair: 'chair', stool: 'chair', wardrobe: 'furniture', cupboard: 'furniture', cabinet: 'furniture', shelf: 'furniture', shelves: 'furniture', shelving: 'furniture', racking: 'furniture', carpet: 'furniture', rug: 'furniture', curtain: 'furniture', freezer: 'fridge', tv: 'television', telly: 'television',
}

/** A word without its endings, so that "quotes", "quoting" and "quote" are the same one. */
const root = (w: string) => {
  const bare = w.replace(/(?:ing|ed|es|s)$/, '')
  return (bare.length > 2 ? bare : w).replace(/(.)\1$/, '$1').replace(/e$/, '')
}
const wordsOf = (s: string): string[] => (s.toLowerCase().replace(/[’']s\b/g, '').match(/[a-z0-9]+/g) ?? []).filter((w) => !SMALL.has(w))
const roots = (s: string) => new Set(wordsOf(s).map(root))
/** Each word asked for, and what the demos may call it. */
const asked = (s: string): string[][] => {
  const all = wordsOf(s).map((w) => {
    const same = SAME[w] ?? SAME[w.replace(/s$/, '')]
    return [...new Set([root(w), ...(same ? [root(same)] : [])])]
  })
  return all.filter((a, i) => all.findIndex((b) => b[0] === a[0]) === i)
}

interface Part {
  show: Show
  section: Section
  /** The steps of it that say how. */
  steps: Step[]
}

/** The most steps that are told of a part: a long one is told from a little before what was asked about to a little after. */
const MOST_STEPS = 7

/** The parts of the demos that say how to do this, the likeliest first. */
export function howFrom(shows: Show[], words: string, most = 3): Part[] {
  const want = asked(words)
  if (!want.length) return []
  const steps = shows.flatMap((show) => show.sections.flatMap((section) => section.steps.map((step, i) => ({ show, section, i, head: roots(`${section.title} ${section.blurb}`), title: roots(step.title), say: roots(step.say) }))))
  const is = (set: Set<string>, w: string[]) => w.some((r) => set.has(r))
  // a word that is everywhere says little about which of them is meant
  const rare = want.map((w) => Math.log(1 + steps.length / (1 + steps.filter((s) => is(s.title, w) || is(s.say, w)).length)) * (w.some((r) => WHO.has(r)) ? 0.4 : 1))
  const all = rare.reduce((a, b) => a + b, 0)
  const best = new Map<Section, { show: Show; section: Section; i: number; s: number }>()
  for (const s of steps) {
    let [sum, met] = [0, 0]
    want.forEach((w, k) => {
      const [head, title, say] = [is(s.head, w), is(s.title, w), is(s.say, w)]
      if (!head && !title && !say) return
      sum += rare[k] * ((title ? 1.5 : 0) + (say ? 1 : 0) + (head ? 1.5 : 0))
      met += rare[k]
    })
    const at = sum * (met / all)
    if (at > (best.get(s.section)?.s ?? 0)) best.set(s.section, { show: s.show, section: s.section, i: s.i, s: at })
  }
  const got = [...best.values()].sort((a, b) => b.s - a.s)
  return got
    .filter((g) => g.s >= got[0].s * 0.55)
    .slice(0, most)
    .map(({ show, section, i }) => {
      const from = section.steps.length <= MOST_STEPS ? 0 : Math.max(0, Math.min(i - 3, section.steps.length - MOST_STEPS))
      return { show, section, steps: section.steps.slice(from, from + MOST_STEPS) }
    })
}

const told = ({ show, section, steps }: Part) => [`${section.title} (in the demo "${show.title}"):`, ...steps.map((s) => `- ${s.title}${/[.?!]$/.test(s.title) ? '' : ':'} ${s.say}`)].join('\n')

export async function howTo(words: string, role?: As): Promise<string> {
  const { showsFor } = await import('../tour/shows')
  const got = howFrom(await showsFor(role), words)
  return got.length ? `${got.map(told).join('\n\n')}\n\nThey can watch it done: open_page { page: "demos" }.` : `None of the demos is about "${words}".`
}
