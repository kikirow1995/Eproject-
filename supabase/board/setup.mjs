// Gets an Anthropic account ready for reading boards from photos: makes the reader in agent.mjs there, or brings the one that is
// there up to date, and writes down what the server function "board" needs to know.
//   ANTHROPIC_API_KEY=… node supabase/board/setup.mjs <file to write it to>
// Run by "Set up accounts". Its log can be read by anybody, so nothing of the account is said in it.
import { writeFileSync } from 'node:fs'
import Claude from '@anthropic-ai/sdk'
import { AGENT, ENVIRONMENT, MODEL, NAME } from './agent.mjs'

const said = process.env.ANTHROPIC_API_KEY ?? ''
// copied out of a web page, it may have come with a space or a line break
const key = said.replace(/\s/g, '')
if (process.env.GITHUB_ACTIONS && key !== said) console.log(`::add-mask::${key}`)
const to = process.argv[2]
if (!key || !to) {
  console.log('::error::ANTHROPIC_API_KEY and somewhere to write to are needed')
  process.exit(1)
}

const claude = new Claude({ apiKey: key, baseURL: process.env.ANTHROPIC_API || undefined })

/** The one of ours that is there already. */
async function ours(all) {
  for await (const x of all) if (x.name === NAME && !x.archived_at) return x
}

try {
  // costs nothing, and says whether the key works and the model is open to it
  await claude.models.retrieve(MODEL.id)
  const was = await ours(claude.beta.agents.list())
  const agent = was ? await claude.beta.agents.update(was.id, { ...AGENT, version: was.version }) : await claude.beta.agents.create(AGENT)
  const place = (await ours(claude.beta.environments.list())) ?? (await claude.beta.environments.create(ENVIRONMENT))
  writeFileSync(to, `ANTHROPIC_API_KEY=${key}\nBOARD_AGENT=${agent.id}\nBOARD_PLACE=${place.id}\n`, { mode: 0o600 })
  console.log(`The board reader is ${was ? 'up to date' : 'made'}.`)
} catch (e) {
  const why =
    e instanceof Claude.AuthenticationError
      ? 'Anthropic does not know that key. Make a new one at platform.claude.com and put it in ANTHROPIC_API_KEY'
      : e instanceof Claude.PermissionDeniedError
        ? 'That Anthropic key is not allowed to do this. Make one in the same workspace, with nothing held back, and put it in ANTHROPIC_API_KEY'
        : e instanceof Claude.NotFoundError
          ? `That Anthropic account cannot use ${MODEL.id} yet`
          : `Anthropic answered ${e?.status ?? 'nothing'}. Wait a few minutes and run this again`
  console.log(`::error::${why}. Everything else has gone in`)
  process.exit(1)
}
