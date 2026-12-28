// What has to be done once, by whoever runs the app, before Claude can do anything in it.

import './photo.css'

export function AiSteps() {
  return (
    <>
      <ol className="ai-steps">
        <li>
          Go to{' '}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
            platform.claude.com
          </a>
          , make an account, add some credit, and make an API key.
        </li>
        <li>
          On GitHub, open this app’s repository, then <b>Settings</b>, <b>Secrets and variables</b>, <b>Actions</b>. Add a secret called <code>ANTHROPIC_API_KEY</code> with the key in it.
        </li>
        <li>
          Go to <b>Actions</b>, <b>Set up accounts</b>, and press <b>Run workflow</b>.
        </li>
      </ol>
      <p className="small muted">When that has finished it works here straight away. Who else can use it, how much, and what they pay for it is under People, then Prices.</p>
    </>
  )
}
