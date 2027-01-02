// Which of Anthropic's models the AI in the app can be, and how hard each can think. The app offers these and the server takes no
// other. Their prices are only for saying roughly what each costs: what is charged is what Anthropic says that it came to.

export interface Model {
  id: string
  name: string
  /** What it is for, for whoever is choosing: in EProject, and in Certiphase where that is another thing. */
  says: string
  there?: string
  /** US dollars for a million words' worth in, and out. */
  price: readonly [number, number]
}
export const MODELS: readonly Model[] = [
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', says: 'The best at building a property from photos and plans.', there: 'The best for putting things in and working things out.', price: [4, 20] },
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', says: 'Half the cost. Good for questions and changes.', price: [2, 10] },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', says: 'The quickest, and next to nothing to use. For simple questions.', price: [0.1, 0.5] },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', says: 'Anthropic’s most able, at twice the cost and slower. For the very hardest.', price: [8, 40] },
]
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]
export const isEffort = (x: unknown): x is Effort => EFFORTS.includes(x as Effort)
/** What each is called, and what it is for. */
export const EFFORT: Record<Effort, { name: string; says: string; there?: string }> = {
  low: { name: 'Low', says: 'Quick, and the cheapest. For questions and small changes.' },
  medium: { name: 'Medium', says: 'Right for most things.' },
  high: { name: 'High', says: 'Thinks for longer. For a whole property, or something tricky.', there: 'Thinks for longer. For something tricky.' },
  xhigh: { name: 'Extra high', says: 'Longer again, and it costs more.' },
  max: { name: 'Max', says: 'As long as it takes. The slowest, and it costs the most.' },
}
/** What it is for, in the one app or the other. */
export const saysIn = (x: { says: string; there?: string }, side: string | undefined): string => (side === 'certiphase' && x.there) || x.says
/** What it is unless something else is chosen. */
export const USUAL: { model: string; effort: Effort } = { model: 'claude-opus-5-6', effort: 'medium' }

/** What the creator lets somebody have: for each model, how hard it can think. One that is not there, or has nothing in it, is locked. */
export type Open = Record<string, readonly Effort[]>
/** What somebody can choose between. Nothing said of what is open is all of it. */
export function choices(open: Open | null | undefined): { models: Model[]; efforts: Record<string, Effort[]> } {
  const efforts = Object.fromEntries(MODELS.map((m) => [m.id, EFFORTS.filter((e) => !open || open[m.id]?.includes(e))]))
  return { models: MODELS.filter((m) => efforts[m.id].length), efforts }
}
/** How hard it thinks: as was asked for; or else the next below that is open to them; or else the least that is. */
export function nearest(can: readonly Effort[], asked: unknown): Effort {
  const want = isEffort(asked) ? asked : USUAL.effort
  if (can.includes(want)) return want
  return can.filter((e) => EFFORTS.indexOf(e) < EFFORTS.indexOf(want)).at(-1) ?? can[0] ?? USUAL.effort
}
/** Which model and how hard, out of what is open to them, as near as can be to what was asked for. Nothing: all of it is locked. */
export function chosen(open: Open | null | undefined, model: unknown, effort: unknown): { model: string; effort: Effort } | undefined {
  const { models, efforts } = choices(open)
  const m = models.find((x) => x.id === model) ?? models.find((x) => x.id === USUAL.model) ?? models[0]
  return m && { model: m.id, effort: nearest(efforts[m.id], effort) }
}
