// Every build on this device in one file: kept somewhere safe (Files, iCloud, Google Drive, an email to
// yourself), and read back in to restore them, here or on a new phone.

import { storage } from '../platform/storage'
import { downloadBlob } from './actions'
import { useStore } from './store'
import type { Project, Settings } from './types'

export interface Backup {
  app: 'eproject'
  kind: 'backup'
  version: 1
  made: string
  projects: Project[]
  /** Company details, logo, engineers and instruments, to bring onto a new device. */
  settings?: Settings
}

/** Gather every build saved on this device. The open one is taken as it stands on screen. */
export async function gatherAll(): Promise<Backup> {
  const s = useStore.getState()
  await s.save()
  const kv = await storage()
  const projects: Project[] = []
  for (const m of s.index) {
    const p = s.project?.id === m.id && !s.own ? s.project : await kv.get<Project>(`project:${m.id}`).catch(() => undefined)
    if (p) projects.push(p)
  }
  return { app: 'eproject', kind: 'backup', version: 1, made: new Date().toISOString(), projects, settings: s.settings }
}

const day = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Save a backup of every build. On a phone it goes through the phone's own Share sheet, so it can be
 * saved to Files, iCloud Drive or Google Drive, or sent by email; elsewhere it is downloaded.
 */
export async function backupAll(): Promise<void> {
  const { toast, setSettings } = useStore.getState()
  const b = await gatherAll()
  if (!b.projects.length) return toast('There are no builds on this device to back up yet.')
  const name = `EProject-backup-${day()}.eproject.json`
  const blob = new Blob([JSON.stringify(b)], { type: 'application/json' })
  const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'application/json' }) : undefined
  const phone = matchMedia('(pointer: coarse)').matches
  const canShare = phone && window.top === window.self && file && navigator.canShare?.({ files: [file] })
  if (canShare) {
    try {
      await navigator.share({ files: [file!], title: 'EProject backup' })
    } catch (e) {
      // put away without choosing anywhere: nothing was saved
      if ((e as { name?: string })?.name === 'AbortError') return
      await downloadBlob(blob, name)
    }
  } else await downloadBlob(blob, name)
  setSettings((s) => void (s.lastBackup = new Date().toISOString()))
  toast(`Backup of ${b.projects.length} build${b.projects.length === 1 ? '' : 's'} made — keep the file somewhere safe`)
}

/** Is this file a backup of several builds? */
export const isBackup = (raw: unknown): raw is Backup => !!raw && typeof raw === 'object' && (raw as Backup).kind === 'backup' && Array.isArray((raw as Backup).projects)
