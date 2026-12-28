// Which of Anthropic's models the AI in the app can be, and how hard each can think. The app offers these and the server takes no
// other. Their prices are only for saying roughly what each costs: what is charged is what Anthropic says that it came to.

export interface Model {
  id: string
  name: string
  /** What it is for, for whoever is choosing. */
  says: string
  /** US dollars for a million words' worth in, and out. */
  price: readonly [number, number]
  /** Only offered to whoever runs the app. */
  own?: boolean
}
export const MODELS: readonly Model[] = [
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', says: 'The best at building a property from photos and plans.', price: [4, 20] },
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', says: 'Half the cost. Good for questions and changes.', price: [2, 10] },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', says: 'The quickest, and next to nothing to use. For simple questions.', price: [0.1, 0.5] },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', says: 'Anthropic’s most able, at twice the cost and slower. For the very hardest.', price: [8, 40], own: true },
]
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]
export const isEffort = (x: unknown): x is Effort => EFFORTS.includes(x as Effort)
/** What each is called, and what it is for. */
export const EFFORT: Record<Effort, { name: string; says: string }> = {
  low: { name: 'Low', says: 'Quick, and the cheapest. For questions and small changes.' },
  medium: { name: 'Medium', says: 'Right for most things.' },
  high: { name: 'High', says: 'Thinks for longer. For a whole property, or something tricky.' },
  xhigh: { name: 'Extra high', says: 'Longer again, and it costs more.' },
  max: { name: 'Max', says: 'As long as it takes. The slowest, and it costs the most.' },
}
/** What it is unless something else is chosen. */
export const USUAL: { model: string; effort: Effort } = { model: 'claude-opus-5-6', effort: 'medium' }

/** What somebody can choose between. `models`: what the creator lets them have; nothing said is all of them. */
export function choices(models: readonly string[] | null | undefined, effort: string | undefined): { models: Model[]; efforts: Effort[] } {
  const all = models ? MODELS.filter((m) => models.includes(m.id)) : [...MODELS]
  const most = EFFORTS.indexOf(isEffort(effort) ? effort : 'high')
  return { models: all.length ? all : [MODELS[0]], efforts: EFFORTS.slice(0, most + 1) }
}
