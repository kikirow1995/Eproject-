// Jobs deleted lately, kept for a while in case they are wanted after all.

import { ChevronDown, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BIN_DAYS, useStore } from '../model/store'
import { confirmDialog, fmtDate } from '../ui/kit'

export function Deleted() {
  const bin = useStore((s) => s.bin)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  if (!bin.length) return null
  const { unbin, emptyBin, toastWith, openProject, toast } = useStore.getState()
  const back = async (key: string, name: string) => {
    setBusy(key)
    const id = await unbin(key).catch(() => undefined)
    setBusy('')
    if (id) toastWith(`${name} is back`, { label: 'Open it', run: () => void openProject(id) })
  }
  return (
    <div className="card col gap8" data-tour="deleted">
      <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Trash2 size={18} color="var(--muted)" />
        <span className="grow">
          <b>Recently deleted</b>
          <span className="tiny muted">
            {bin.length === 1 ? '1 job' : `${bin.length} jobs`}, each kept on this device for {BIN_DAYS} days
          </span>
        </span>
        <ChevronDown size={18} style={{ rotate: open ? '180deg' : undefined }} />
      </button>
      {open && (
        <>
          {bin.map((b) => (
            <div key={b.key} className="bin-row">
              <span className="paper-words">
                <span className="bold ellipsis">{b.meta.name || 'No name'}</span>
                <span className="tiny muted ellipsis">
                  {b.replaced ? 'An earlier copy, replaced' : 'Deleted'} {fmtDate(b.at)}
                  {b.meta.siteAddress ? ` · ${b.meta.siteAddress.split('\n')[0]}` : ''}
                </span>
              </span>
              <button className="btn sm primary" disabled={!!busy} onClick={() => void back(b.key, b.meta.name || 'The job')}>
                <RotateCcw size={15} /> {busy === b.key ? 'One moment…' : 'Bring back'}
              </button>
              <button
                className="btn sm ghost"
                disabled={!!busy}
                aria-label={`Delete ${b.meta.name} for good`}
                onClick={async () => {
                  if (!(await confirmDialog(`Delete ${b.meta.name || 'this'} for good?`, 'It cannot be brought back after this.', 'Delete for good'))) return
                  await emptyBin(b.key)
                  toast('Deleted for good')
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {bin.length > 1 && (
            <button
              className="btn sm ghost"
              style={{ alignSelf: 'flex-start' }}
              onClick={async () => {
                if (await confirmDialog(`Delete all ${bin.length} for good?`, 'None of them can be brought back after this.', 'Delete them all')) await emptyBin()
              }}
            >
              Delete them all for good
            </button>
          )}
        </>
      )}
    </div>
  )
}
