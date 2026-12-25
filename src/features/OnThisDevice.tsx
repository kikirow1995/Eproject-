import { Check, Copy, Download, HardDriveDownload, Laptop, Share, Smartphone, Tablet, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../account/state'
import { ACCEPT, importFiles } from '../certs/importing'
import { backupAll } from '../model/backup'
import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { APP_URL, install, thisDevice, useInstall } from '../platform/install'
import { useKept } from '../platform/kept'
import { fmtDate } from '../ui/kit'
import { whatWentWrong } from './feedback'

/** How long a backup is good for before the app suggests a new one, days. */
const STALE_DAYS = 7

/** Choosing what to bring in: a backup, one build, a copy that was sent, or certificates as PDFs or photos. `box` has to be somewhere on the screen. `job`: the one that certificates are for. */
export function useImport(job?: ID): { pick: () => void; box: ReactNode } {
  const file = useRef<HTMLInputElement>(null)
  return {
    pick: () => file.current?.click(),
    box: (
      <input
        ref={file}
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Files to bring in"
        className="hide"
        onChange={(e) => {
          // the list empties with the box, so it is copied first
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void importFiles(files, job)
        }}
      />
    ),
  }
}

/** Keeping the app and the jobs on this phone, tablet or computer: install it, back every job up, restore a backup. `look`: only there to look, with nothing of their own to back up. */
export function OnThisDevice({ look }: { look?: boolean }) {
  const how = useInstall()
  const it = thisDevice()
  const desk = it === 'computer'
  // a backup holds every build here, copies that were sent to this device among them
  const count = useStore((s) => s.index.length)
  const last = useStore((s) => s.settings.lastBackup)
  const since = useStore((s) => s.index.filter((m) => !m.sharedBy && (!last || m.updated > last)).length)
  const storageKind = useStore((s) => s.storageKind)
  const { toast } = useStore.getState()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const { pick, box } = useImport()
  const signedIn = useAccount((s) => s.phase === 'in')
  const onlyHere = useOnlyHere()
  const age = last ? (Date.now() - Date.parse(last)) / 86400000 : Infinity
  // worth asking for only when there is work that is nowhere else: what is in the account is safe there
  const stale = signedIn ? onlyHere > 0 : since > 0 && age > STALE_DAYS

  const backup = () => {
    setBusy(true)
    void backupAll()
      .catch((e: unknown) => toast(`The backup did not work. ${whatWentWrong(e, 'If it happens again, say so from Feedback: what went wrong is sent with it.')}`, 7000))
      .finally(() => setBusy(false))
  }
  const copy = () => {
    void navigator.clipboard
      ?.writeText(APP_URL)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2500)
      })
      .catch(() => toast(`The address is ${APP_URL}`, 9000))
  }

  return (
    <div className={`card col gap12 on-device ${stale ? 'stale' : ''}`} data-tour="on-device">
      <div className="row" style={{ gap: 10 }}>
        <span className="proj-ico">
          {desk ? <Laptop size={18} /> : it === 'tablet' ? <Tablet size={18} /> : <Smartphone size={18} />}
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="bold">Keep it on this {it}</div>
          <div className="small muted">
            {storageKind === 'memory'
              ? 'This browser is not letting the app save — back up before you close it.'
              : look
                ? `Put the app ${desk ? 'with your others' : 'on your home screen'}. Your builds stay on this device, and open with no signal.`
                : `Every job saves on this device by itself as you work, and works with no signal.${signedIn ? ' It goes to your account as well whenever there is one.' : ''}`}
          </div>
        </div>
      </div>

      {/* putting the app itself on the phone */}
      {how === 'installed' && (
        <div className="row small" style={{ gap: 8 }}>
          <Check size={16} color="var(--ok)" /> Installed. It opens {desk ? 'in a window of its own' : 'from your home screen'}, like any other app.
        </div>
      )}
      {how === 'prompt' && (
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn primary" onClick={() => void install().then((ok) => ok && toast(`Installed. Find EProject ${desk ? 'with your other apps' : 'on your home screen'}`))}>
            <Download size={16} /> Install the app
          </button>
          <span className="tiny muted">{desk ? 'Puts EProject with your other apps. It opens in a window of its own' : 'Adds EProject to your home screen. It opens full screen'} and works offline.</span>
        </div>
      )}
      {how === 'ios' && (
        <div className="install-steps small">
          <b>Put it on your home screen:</b> tap <Share size={14} style={{ verticalAlign: '-2px' }} /> <b>Share</b> at the bottom of Safari, then <b>Add to Home Screen</b>. It then opens full screen and works with no signal.
        </div>
      )}
      {how === 'manual' && (
        <div className="tiny muted">
          To install it, use your browser’s menu: <b>Install app</b> or <b>{desk ? 'Add to Dock' : 'Add to Home screen'}</b>.
        </div>
      )}
      {how === 'embedded' && (
        <div className="install-steps small col gap8">
          <div>
            <b>To keep the app on your phone,</b> open this address in Safari (iPhone) or Chrome (Android), then add it to your home screen:
          </div>
          <div className="row" style={{ gap: 6 }}>
            <code className="grow ellipsis install-url">{APP_URL}</code>
            <button className="btn sm" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="tiny muted">Jobs made in this preview stay in this preview: back them up below and restore the file in the installed app to carry them over.</div>
        </div>
      )}

      {/* the builds themselves */}
      {!look && <div className="row wrap" style={{ gap: 8 }}>
        <button className={`btn ${stale ? 'primary' : ''}`} onClick={backup} disabled={busy || count === 0}>
          <HardDriveDownload size={16} /> {busy ? 'Making…' : `Back up all jobs${count ? ` (${count})` : ''}`}
        </button>
        <button className="btn" onClick={pick} title="A backup, a job, or certificates as PDFs or photos">
          <Upload size={16} /> Restore or import
        </button>
        {box}
        <span className={`tiny ${stale ? 'warn-text' : 'muted'}`}>
          {count === 0
            ? 'Nothing to back up yet.'
            : signedIn && onlyHere
              ? `${onlyHere === 1 ? '1 job is' : `${onlyHere} jobs are`} only on this ${it} so far`
              : signedIn && !last
                ? 'Your jobs are in your account. A backup is a file of your own to keep as well'
            : last
              ? `Last backup ${fmtDate(last)}${stale ? `. ${since === 1 ? '1 job has' : `${since} jobs have`} changed since: time for a new one` : since ? '' : '. Nothing has changed since'}`
              : 'Not backed up yet — save a copy to Files, iCloud or Google Drive'}
        </span>
      </div>}
    </div>
  )
}

/** How many jobs are on this device only, as they stand: with an account, those that have not gone up to it yet. */
function useOnlyHere(): number {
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
      ? `${onlyHere === 1 ? '1 job is' : `${onlyHere} jobs are`} only on this ${it} so far. ${onlyHere === 1 ? 'It goes' : 'They go'} to your account when there is a signal.`
      : `Saved on this ${it} and to your account.`
    : gone
      ? 'This browser is not letting the app save. Back up before you close it.'
      : `Saved on this ${it}. ${!last ? 'Not backed up yet.' : since ? `${since === 1 ? '1 job' : `${since} jobs`} changed since the last backup, ${fmtDate(last)}.` : `Backed up ${fmtDate(last)}.`}`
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
              void backupAll()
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
