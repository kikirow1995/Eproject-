// A copy of the app that was opened before Claude could make jobs on a build, and has been open since. It knows two of the tools by other
// names, and would not know what to do with the newest. It says nothing of how much it can do, where a newer one does: see KNOWS in src/ai/chat.ts.

/** How much a copy has to know for all of the tools as they are. */
const ALL = 2
export const isOlder = (knows: unknown): boolean => !(Number(knows) >= ALL)

interface Tool {
  name: string
  description: string
  input_schema: { properties?: unknown }
}
type Props = Record<string, { description?: string; enum?: string[] }>

const NAMES: Record<string, string> = { builds: 'job', read_build: 'read_job' }
/** What is said of each in other words there. */
const SAID: [string, string][] = [
  ['read_build', 'read_job'],
  ['Or \\"build\\" for the details', 'Or \\"job\\" for the details'],
  [' jobs: the work that wants doing there, or with id one job, scene by scene.', ''],
  [' For jobs: one of them.', ''],
]

/** The tools as an older copy of the app can do them: by the names it has for them, and none of what it has never heard of. */
export const forOlder = <T extends Tool>(tools: readonly T[]): T[] =>
  tools
    .filter((t) => t.name !== 'jobs')
    .map((t) => {
      const as = JSON.parse(SAID.reduce((all, [now, then]) => all.replaceAll(now, then), JSON.stringify(t))) as T
      as.name = NAMES[t.name] ?? t.name
      const props = as.input_schema.properties as Props | undefined
      if (t.name === 'read_build' && props?.part?.enum) props.part.enum = props.part.enum.filter((x) => x !== 'jobs')
      if (t.name === 'show' && props) for (const k of ['to', 'only']) delete props[k]
      return as
    })

/** What Claude is told of it, for it was told how to use the tools as they are now. */
export const OLDER = 'Their copy of the app is from before the last update. In it read_build is called read_job and builds is called job, and there is no tool for jobs, nor for showing one thing by itself. If they ask for either of those, tell them to close the app and open it again: that brings the new one, and then it can be done.'
