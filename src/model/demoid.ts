/** The job the guided demo builds. It is the app's own: never in anybody's account, and it can be watched without a membership. */
export const DEMO_ID = 'guided-demo'

/** Made up: the guided demo's job, or a copy of one of the app's examples (examples/index.ts). Nobody owes what is on it, nothing on it is due, and none of its numbers are the company's. */
export const isExample = (m: { id: string; example?: unknown }): boolean => m.id === DEMO_ID || !!m.example
