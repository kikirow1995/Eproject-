// Gets an Anthropic account ready for the app: makes the board reader in agent.mjs there, and the assistants for the chat in
// ../ai/agents.mjs, or brings those that are there up to date, and writes down what the server functions "board" and "chat" need to know.
//   ANTHROPIC_API_KEY=… node supabase/board/setup.mjs <file to write it to>
// With AI_OWN set, what that says is added to the name of each: a test has its own, and never changes the ones that the live app uses.
// Run by "Set up accounts". Its log can be read by anybody, so nothing of the account is said in it.
import { writeFileSync } from 'node:fs'
import Claude from '@anthropic-ai/sdk'
import { AGENTS, KEYS } from '../ai/agents.mjs'
import { AGENT, ENVIRONMENT, MODEL, NAME } from './agent.mjs'

const said = process.env.ANTHROPIC_API_KEY ?? ''
// copied out of a web page, it may have come with a space or a line break
const key = said.replace(/\s/g, '')
if (process.env.GITHUB_ACTIONS && key !== said) console.log(`::add-mask::${key}`)
const to = process.argv[2]
const own = process.env.AI_OWN ?? ''
if (!key || !to) {
  console.log('::error::ANTHROPIC_API_KEY and somewhere to write to are needed')
  process.exit(1)
}

const claude = new Claude({ apiKey: key, baseURL: process.env.ANTHROPIC_API || undefined })

/** Those that are there already, by name. */
async function there(all) {
  const out = new Map()
  for await (const x of all) if (!x.archived_at && !out.has(x.name)) out.set(x.name, x)
  return out
}

try {
  // costs nothing, and says whether the key works and the model is open to it
  await claude.models.retrieve(MODEL.id)
  const were = await there(claude.beta.agents.list())
  const put = async (as) => {
    const it = { ...as, name: as.name + own }
    const was = were.get(it.name)
    return was ? claude.beta.agents.update(was.id, { ...it, version: was.version }) : claude.beta.agents.create(it)
  }
  const known = { ANTHROPIC_API_KEY: key, BOARD_AGENT: (await put(AGENT)).id }
  for (const [who, as] of Object.entries(AGENTS)) {
    const got = await put(as)
    known[KEYS[who]] = got.id
    // a chat that was begun with an older one is given the tools of this one: see `newTools` in _shared/chat.ts
    known[`${KEYS[who]}_V`] = got.version
  }
  known.BOARD_PLACE = ((await there(claude.beta.environments.list())).get(NAME + own) ?? (await claude.beta.environments.create({ ...ENVIRONMENT, name: NAME + own }))).id
  writeFileSync(to, Object.entries(known).map(([k, v]) => `${k}=${v}\n`).join(''), { mode: 0o600 })
  console.log(`The board reader and the assistants are ${were.has(NAME + own) ? 'up to date' : 'made'}.`)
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
