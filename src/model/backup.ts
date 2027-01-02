// Builds going out of the app and coming back into it, as files: every build on the device in one,
// one build on its own, or a copy for the client. Kept somewhere safe (Files, iCloud, Google Drive,
// an email to yourself), and read back in to restore them, here or on a new phone.

import { type Side, sideOf } from '../certs/kinds'
import { gatherPictures } from '../platform/pictures'
import { sendFile } from '../platform/send'
import { storage } from '../platform/storage'
import { safeName } from './actions'
import { withJob } from './job'
import { finishPictures } from './library'
import { mineNow } from './made'
import { pictureIds } from './photos'
import { localToday } from './progress'
import { isCompanyFile, settingsOn, takeCompany } from './company'
import { makePack, readPack, sharedBy } from './share'
import { useTry, whoAsked } from '../try/state'
import { NOT_DOWNLOADED } from '../ui/lazy'
import { migrate, useStore, type TakenIn } from './store'
import { isTemplateFile, takeTemplates } from './templates'
import type { ID, Project, Settings, ShareOpts } from './types'

export interface Backup {
  app: 'eproject'
  kind: 'backup'
  version: 1
  made: string
  projects: Project[]
  /** Company details, logo, engineers, instruments and prices, to bring onto a new device. */
  settings?: Settings
  /** The pictures the builds need, by number. */
  pictures?: Record<ID, string>
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A build as it stands: the open one as it is on screen — the job itself, while it is being looked at as the client sees it — or as it is on the device. */
export async function buildOf(id: ID): Promise<Project | undefined> {
  const s = useStore.getState()
  const open = s.own ?? s.project
  if (open?.id === id) return open
  return (await storage()).get<Project>(`project:${id}`).catch(() => undefined)
}

/** The pictures of a build, going by its photos rather than by the list, and never failing for a build that is damaged. */
const picturesOf = (p: Project): ID[] => {
  try {
    return pictureIds(p)
  } catch {
    return []
  }
}

/**
 * Write a file holding builds and their pictures, and those of whatever finishes go with the
 * settings. It is put together in pieces, a build and a picture at a time: with a few hundred
 * photos it is far more than a phone can hold as one piece of text.
 */
export async function packFile(head: { app: 'eproject'; version: 1; settings?: Settings }, projects: Project[], one = false): Promise<Blob> {
  const parts: BlobPart[] = [JSON.stringify(head).slice(0, -1), one ? ',"project":' : ',"projects":[']
  projects.forEach((p, i) => parts.push(new Blob([i ? ',' : '', JSON.stringify(p)])))
  if (!one) parts.push(']')
  let n = 0
  for (const id of new Set([...projects.flatMap(picturesOf), ...finishPictures(head.settings?.myThings)])) {
    const data = (await gatherPictures([id]))[id]
    if (data) parts.push(new Blob([n++ ? ',' : ',"pictures":{', JSON.stringify(id), ':', JSON.stringify(data)]))
  }
  if (n) parts.push('}')
  parts.push('}')
  return new Blob(parts, { type: 'application/json' })
}

/** Every build on this device in one file, with how many are in it and how many could not be read. */
export async function backupFile(): Promise<{ blob: Blob; builds: number; missed: number }> {
  await useStore.getState().save()
  // what they have made for the library is in their account, where they have one. In the file it is where it would be without
  const things = mineNow()
  const settings: Settings = { ...useStore.getState().settings, ...(things.length ? { myThings: [...things] } : {}) }
  // another company's job is only being looked at: it is in their account, and is theirs to keep
  const index = useStore.getState().index.filter((m) => !m.from)
  const got = await Promise.all(index.map((m) => buildOf(m.id)))
  const projects = got.filter((p) => !!p)
  const head: Omit<Backup, 'projects'> = { app: 'eproject', kind: 'backup', version: 1, made: new Date().toISOString(), settings }
  return { blob: await packFile(head, projects), builds: projects.length, missed: index.length - projects.length }
}

/**
 * Save a backup of every build. On a phone it goes through the phone's own Share sheet, so it can be
 * saved to Files, iCloud Drive or Google Drive, or sent by email; elsewhere it is downloaded.
 */
export async function backupAll(): Promise<void> {
  const { toast, setSettings } = useStore.getState()
  const still = whoAsked()
  const { blob, builds, missed } = await backupFile()
  // somebody made up asked for it, and is gone: it would be saved as if it were the creator's own, and theirs put down as backed up
  if (!still()) return
  if (!builds) return toast('There are no builds on this device to back up yet.')
  const how = await sendFile(blob, `EProject-backup-${localToday()}.eproject.json`, 'EProject backup')
  // put away without choosing anywhere: nothing was saved
  if (how === 'cancelled') return
  setSettings((s) => void (s.lastBackup = new Date().toISOString()))
  toast(`Backup of ${count(builds, 'build')} made — keep the file somewhere safe${missed ? `. ${count(missed, 'build')} could not be read and ${missed === 1 ? 'is' : 'are'} not in it.` : ''}`, missed ? 8000 : undefined)
}

/** Save some of the builds in one file: the same as a whole backup, without what is set for the app itself. */
export async function backupSome(ids: ID[]): Promise<void> {
  const still = whoAsked()
  await useStore.getState().save()
  const got = (await Promise.all(ids.map(buildOf))).filter((p) => !!p)
  if (!got.length) return useStore.getState().toast('Those could not be read.')
  const head: Omit<Backup, 'projects'> = { app: 'eproject', kind: 'backup', version: 1, made: new Date().toISOString() }
  const file = await packFile(head, got)
  if (!still()) return
  const how = await sendFile(file, `EProject-${count(got.length, 'build').replace(' ', '-')}-${localToday()}.eproject.json`, 'EProject backup')
  if (how !== 'cancelled') useStore.getState().toast(`${count(got.length, 'build')} saved in one file`)
}

/** Save one build to a file, to keep or to pass to a colleague. */
/** What a job's file starts with, so that builds and certificates are apart wherever they are kept. */
const FILED: Record<Side, string> = { build: 'Build', certs: 'Certificates', paper: 'Quote' }

export async function exportProject(id: ID): Promise<void> {
  const still = whoAsked()
  const p = await buildOf(id)
  if (!p) return useStore.getState().toast('That build could not be loaded.')
  const file = await packFile({ app: 'eproject', version: 1 }, [p], true)
  const side = sideOf({ only: p.only, counts: { certificates: p.certificates.length } })
  const name = side === 'build' ? (await import('../features/called')).buildCalled(p) : `${FILED[side]}-${safeName(p.name)}`
  if (still()) await sendFile(file, `${name}.eproject.json`, p.name)
}

/** The client's copy of the open build, and of any others picked to go with it, in one file. */
export async function clientFile(ids: ID[], o: ShareOpts): Promise<{ blob: Blob; builds: number; missed: number }> {
  await withJob()
  await useStore.getState().save()
  const got = await Promise.all(ids.map((id) => buildOf(id).then((p) => p && migrate(p)).catch(() => undefined)))
  const list = got.filter((p) => !!p)
  const { settings } = useStore.getState()
  const { projects, ...head } = makePack(list, (p) => sharedBy(settingsOn(p, settings)), o)
  return { blob: await packFile(head, projects), builds: list.length, missed: ids.length - list.length }
}

/** Is this file a backup of several builds? */
export const isBackup = (raw: unknown): raw is Backup => !!raw && typeof raw === 'object' && (raw as Backup).kind === 'backup' && Array.isArray((raw as Backup).projects)

const trouble = (got: Pick<TakenIn, 'lost'> & { bad?: number }): string =>
  [got.bad && `${count(got.bad, 'build')} in the file ${got.bad === 1 ? 'is' : 'are'} damaged and could not be brought in.`, got.lost && `There was no room on this device for ${count(got.lost, 'photo')}.`].filter(Boolean).join(' ')

/** Bring in whatever a file holds, and say in words what came of it. */
export async function takeIn(text: string): Promise<string> {
  const { importProject, importShared, restoreBackup } = useStore.getState()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return /^\s*\{\s*"app"\s*:\s*"eproject"/.test(text) ? 'That file is damaged: part of it is missing. Try downloading it, or sending it, again.' : 'That file is not an EProject backup or a client’s copy.'
  }
  // nothing that was made up becomes theirs
  if ((raw as { madeUp?: boolean } | null)?.madeUp && !useTry.getState().on) return 'That file was saved while the app was being tried out. What is in it is made up, so nothing has been brought in.'
  if (isCompanyFile(raw)) {
    const said = `${raw.company.name || 'The company'} is now on your pages, certificates and printouts. Change it in Settings.`
    // said with a way back to the details that were there
    useStore.getState().changeSettings(said, (s) => takeCompany(s, raw.company))
    return ''
  }
  if (isTemplateFile(raw)) {
    let said = ''
    useStore.getState().setSettings((s) => void (said = takeTemplates(s, raw.templates)))
    return said
  }
  if (isBackup(raw)) {
    const got = await restoreBackup(raw.projects, raw.settings, raw.pictures)
    const said = [got.added && `${count(got.added, 'build')} added`, got.replaced && `${got.replaced} brought up to date`, got.kept && `${got.kept} already here as up to date as the backup, so left as ${got.kept === 1 ? 'it is' : 'they are'}`].filter(Boolean).join(', ')
    return [`Backup restored: ${said || 'nothing to change'}.`, trouble(got)].filter(Boolean).join(' ')
  }
  const got = readPack(raw)
  if (!got) return 'That file is not an EProject backup or a client’s copy.'
  // a client's copy comes in as it is, read-only; a backup comes in as a job to carry on with
  if (got.shared) {
    const came = await importShared(got.projects, got.pictures)
    const said =
      came.kept && !came.added && !came.replaced
        ? 'You already have a newer copy than the one in that file, so it has been left as it is.'
        : got.projects.length > 1
          ? `${count(got.projects.length - came.bad, 'build has', 'builds have')} been shared with you.`
          : came.bad
            ? ''
            : 'This is a read-only copy: look round it, search it, read the results.'
    return [said, trouble(came)].filter(Boolean).join(' ')
  }
  const { how, lost } = await importProject(got.projects[0], { pictures: got.pictures })
  const said = {
    added: 'Build brought in.',
    replaced: 'The build in that file was newer than the one here, so it has taken its place.',
    same: 'That build was already here, just as it is in the file.',
    beside: 'The build here has been worked on since that file was made. Both are kept: the one from the file has “(older version)” after its name.',
  }[how]
  return [said, trouble({ lost })].filter(Boolean).join(' ')
}

export async function importFile(file: Blob): Promise<void> {
  const { toast } = useStore.getState()
  try {
    toast(await takeIn(await file.text()), 7000)
  } catch (e) {
    console.error(e)
    toast(e instanceof Error && e.message === NOT_DOWNLOADED ? e.message : 'That file could not be read. Nothing on this device has been changed.', 7000)
  }
}
