// A picture of the 3D view just taken: keep it with the job's photos, or send it to somebody.

import { Camera, Download, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { safeName } from '../model/actions'
import { addPhoto } from '../model/photos'
import { readOnly, useStore } from '../model/store'
import { uid } from '../model/ops'
import { putPicture, readPicture } from '../platform/pictures'
import { canSend, sendFile } from '../platform/send'
import { Modal } from '../ui/kit'

export function PictureSheet({ blob, where, onClose }: { blob: Blob; where: string; onClose: () => void }) {
  const ro = useStore(readOnly)
  const { mutate, toast } = useStore.getState()
  const [caption, setCaption] = useState(where)
  const [busy, setBusy] = useState(false)
  const src = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(src), [src])
  const sends = canSend('image/jpeg', 'picture.jpg')

  const keep = async () => {
    setBusy(true)
    try {
      const pic = await readPicture(blob)
      const id = uid()
      await putPicture(id, pic.data)
      mutate((d) => void addPhoto(d, { id, w: pic.w, h: pic.h, on: { t: 'job' }, ...(caption.trim() ? { caption: caption.trim() } : {}) }))
      toast('Kept with the photos of this build.')
      onClose()
    } catch {
      toast('This device is out of space, so the picture was not kept. Clear some space and try again.')
      setBusy(false)
    }
  }
  const send = async () => {
    setBusy(true)
    try {
      const name = `${safeName(caption || 'Picture')}.jpg`
      const did = await sendFile(blob, name, caption || 'Picture')
      if (did === 'saved') toast(`Saved to this device as ${name}`)
      if (did !== 'cancelled') onClose()
    } catch {
      toast('The picture could not be saved. Try again.')
    }
    setBusy(false)
  }

  return (
    <Modal title="Your picture" onClose={onClose}>
      <div className="col gap12">
        <img className="shot-pic" src={src} alt={caption || 'The 3D view'} />
        <label className="field">
          <span>What it shows</span>
          <input value={caption} onChange={(e) => setCaption(e.target.value)} />
        </label>
        <div className="row wrap" style={{ gap: 8 }}>
          {!ro && (
            <button className="btn primary" disabled={busy} onClick={() => void keep()}>
              <Camera size={16} /> Keep with the build’s photos
            </button>
          )}
          <button className={`btn ${ro ? 'primary' : ''}`} disabled={busy} onClick={() => void send()}>
            {sends ? <Send size={16} /> : <Download size={16} />} {sends ? 'Send it to someone' : 'Save it to this device'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
