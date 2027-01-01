// Where the work is kept, in a line or two at the foot of the front page.

import { HardDriveDownload, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAccount } from '../account/state'
import { useStore } from '../model/store'
import { install, thisDevice, useInstall } from '../platform/install'
import { useKept } from '../platform/kept'
import { fmtDate } from '../ui/kit'
import { fetched } from '../ui/lazy'
import { whatWentWrong } from './feedback'

/** How long a backup is good for before the app suggests a new one, days. */
export const STALE_DAYS = 7

/** How many jobs are on this device only, as they stand: with an account, those that have not gone up to it yet. */
export function useOnlyHere(): number {
  const behind = useAccount((s) => s.phase === 'in' && (s.offline || s.sync === 'waiting'))
  const index = useStore((s) => s.index)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!behind) return setN(0)
    let live = true
    if (__ACCOUNTS__)
      void import('../account/sync')
        .then((m) => m.unsentIds())
        .then((ids) => live && setN(ids.length))
        .catch(() => {})
    return () => {
      live = false
    }
  }, [behind, index])
  return n
}

/** Where the work is kept, in a line at the foot of the front page, and how to have the app on the home screen until that is done or put away. */
export function KeepLines() {
  const how = useInstall()
  const it = thisDevice()
  const signedIn = useAccount((s) => s.phase === 'in')
  const onlyHere = useOnlyHere()
  const last = useStore((s) => s.settings.lastBackup)
  const since = useStore((s) => s.index.filter((m) => !m.sharedBy && (!last || m.updated > last)).length)
  const gone = useStore((s) => s.storageKind === 'memory')
  const [line, setInstall] = useKept('install-line', 'on', ['on', 'off'])
  const [busy, setBusy] = useState(false)
  const { toast, jump } = useStore.getState()
  const old = since > 0 && (!last || Date.now() - Date.parse(last) > STALE_DAYS * 86400000)
  const words = signedIn
    ? onlyHere
      ? `${onlyHere === 1 ? '1 build is' : `${onlyHere} builds are`} only on this ${it} so far. ${onlyHere === 1 ? 'It goes' : 'They go'} to your account when there is a signal.`
      : `Saved on this ${it} and to your account.`
    : gone
      ? 'This browser is not letting the app save. Back up before you close it.'
      : `Saved on this ${it}. ${!last ? 'Not backed up yet.' : since ? `${since === 1 ? '1 build' : `${since} builds`} changed since the last backup, ${fmtDate(last)}.` : `Backed up ${fmtDate(last)}.`}`
  const warn = signedIn ? onlyHere > 0 : gone || (!!last && old)
  return (
    <footer className="keep-lines">
      <div>
        <span className={warn ? 'warn-text' : ''}>{words}</span>
        {!signedIn && since > 0 && (
          <button
            className="btn sm"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void fetched(() => import('../model/backup'))
                .then((m) => m.backupAll())
                .catch((e: unknown) => toast(`The backup did not work. ${whatWentWrong(e, '')}`.trim(), 7000))
                .finally(() => setBusy(false))
            }}
          >
            <HardDriveDownload size={15} /> {busy ? 'Making…' : 'Back up'}
          </button>
        )}
      </div>
      {line === 'on' && how !== 'installed' && how !== 'manual' && (
        <div>
          <span>{it === 'computer' ? 'Put the app with your others, in a window of its own.' : 'Put the app on your home screen.'}</span>
          <button className="btn sm" onClick={() => (how === 'prompt' ? void install() : jump({ screen: 'settings' }))}>
            {how === 'prompt' ? 'Install' : 'How'}
          </button>
          <button className="icon-btn sm" onClick={() => setInstall('off')} aria-label="Put this away" title="Put this away">
            <X size={15} />
          </button>
        </div>
      )}
    </footer>
  )
}
