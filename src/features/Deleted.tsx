// Jobs deleted lately, kept for a while in case they are wanted after all.

import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { whoWhere } from '../model/party'
import { BIN_DAYS, useStore } from '../model/store'
import { confirmDialog, fmtDate, Fold } from '../ui/kit'
import { whatWentWrong } from './feedback'

export function Deleted() {
  const bin = useStore((s) => s.bin)
  const [busy, setBusy] = useState('')
  if (!bin.length) return null
  const { unbin, emptyBin, toastWith, openProject, toast } = useStore.getState()
  const back = async (key: string, name: string) => {
    setBusy(key)
    const id = await unbin(key).catch((e: unknown) => void toast(whatWentWrong(e), 6000))
    setBusy('')
    if (id) toastWith(`${name} is back`, { label: 'Open it', run: () => void openProject(id) })
  }
  return (
    <div className="card col gap8" data-tour="deleted">
      <Fold icon={<Trash2 size={18} color="var(--muted)" />} title="Recently deleted" say={`${bin.length === 1 ? '1 build' : `${bin.length} builds`}, each kept on this device for ${BIN_DAYS} days`}>
        {bin.map((b) => (
          <div key={b.key} className="bin-row">
            <span className="paper-words">
              <span className="bold two-lines">{b.meta.name || 'No name'}</span>
              <span className="tiny muted two-lines">
                {[`${b.replaced ? 'An earlier copy, replaced' : 'Deleted'} ${fmtDate(b.at)}`, whoWhere(b.meta)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <button className="btn sm primary" disabled={!!busy} onClick={() => void back(b.key, b.meta.name || 'The build')}>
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
      </Fold>
    </div>
  )
}
