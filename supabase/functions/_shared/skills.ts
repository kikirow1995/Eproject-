// What the AI can do for somebody, a thing at a time, each of which the creator can switch off for them. One that is off is taken out of what Claude has to work with,
// so it cannot be done whatever is said to it. Answering questions, looking at what is there, sums and finding a page are not here: those it does for whoever has it at all.

export type Side = 'eproject' | 'certiphase'
export interface Skill {
  /** What it goes by where it is kept. Once there is one it is never called anything else. */
  id: string
  /** What the creator switches on or off. */
  name: string
  /** What goes with it, where the name does not say all of it. */
  says?: string
  side: Side
  /** For those who do the work, or for their customers. */
  who: 'trade' | 'customer'
  /** Which of its tools it takes: see supabase/ai/tools.mjs and, for Certiphase, team.mjs. Reading a fuse board from a photo is no tool: the server looks at the switch itself. */
  tools: readonly string[]
  /** Only for those in the creator's own company. */
  ours?: boolean
}
export const SKILLS: readonly Skill[] = [
  { id: 'build', name: 'Build a property', says: 'From photos, plans and sketches, or from what they say.', side: 'eproject', who: 'trade', tools: ['build'] },
  { id: 'change', name: 'Change a build and its wiring', says: 'Move, rewire or take out what is there, and put notes on it.', side: 'eproject', who: 'trade', tools: ['change', 'note'] },
  { id: 'jobs', name: 'Make jobs on a build', says: 'Scene by scene, to show whoever is to do the work.', side: 'eproject', who: 'trade', tools: ['jobs'] },
  { id: 'library', name: 'Make things for the library', says: 'Furniture, fittings, finishes and building parts.', side: 'eproject', who: 'trade', tools: ['make'] },
  { id: 'certificates', name: 'Fill in certificates', says: 'It can never sign or issue one.', side: 'eproject', who: 'trade', tools: ['certificate'] },
  { id: 'board', name: 'Read a fuse board from a photo', side: 'eproject', who: 'trade', tools: [] },
  { id: 'quotes', name: 'Write quotes and invoices', says: 'It can never send one.', side: 'eproject', who: 'trade', tools: ['quote'] },
  { id: 'lessons', name: 'Write lessons', says: 'For the creator to approve before anybody sees them.', side: 'eproject', who: 'trade', tools: ['lesson'], ours: true },
  { id: 'suggest', name: 'Show what they would like on their build', side: 'eproject', who: 'customer', tools: ['suggest'] },
  { id: 'show_job', name: 'Make a job that shows what they would like', says: 'Scene by scene on their build. They send it themselves.', side: 'eproject', who: 'customer', tools: ['jobs'] },
  { id: 'ask', name: 'Fill in a request for work', says: 'They look it over and send it themselves.', side: 'eproject', who: 'customer', tools: ['ask_for_job'] },
  // in Certiphase there is only one sort of person to switch anything for: whoever works there. The creator has all of it
  { id: 'team_notes', name: 'Write up their jobs', says: 'Notes, photos, checklists and how a job stands.', side: 'certiphase', who: 'trade', tools: ['cp_note', 'cp_job'] },
  { id: 'team_hours', name: 'Enter and submit their hours', says: 'You still approve them.', side: 'certiphase', who: 'trade', tools: ['cp_hours'] },
  { id: 'team_costs', name: 'Add materials, receipts and expenses', says: 'You still check and approve them.', side: 'certiphase', who: 'trade', tools: ['cp_cost'] },
  { id: 'team_calendar', name: 'Put their own entries in the calendar', says: 'Never a visit to a job.', side: 'certiphase', who: 'trade', tools: ['cp_visit'] },
  { id: 'team_leave', name: 'Request leave', says: 'You still approve it.', side: 'certiphase', who: 'trade', tools: ['cp_leave'] },
  { id: 'team_tasks', name: 'Do their tasks and report faults', says: 'Private tasks of their own, and tasks for those who report to them. Faults with vehicles and equipment.', side: 'certiphase', who: 'trade', tools: ['cp_task', 'cp_kit'] },
]
/** What there is to switch for somebody of that kind. */
export const skillsOf = (side: Side, who: Skill['who']): Skill[] => SKILLS.filter((s) => s.side === side && s.who === who)
/** What is switched off for them, in words. */
export const offWords = (off: readonly string[]): string[] => SKILLS.filter((s) => off.includes(s.id)).map((s) => s.name.charAt(0).toLowerCase() + s.name.slice(1))
/** Whether one of its tools has been taken away from somebody. */
export const isOff = (tool: string, off: readonly string[] | undefined): boolean => !!off?.length && SKILLS.some((s) => off.includes(s.id) && s.tools.includes(tool))
