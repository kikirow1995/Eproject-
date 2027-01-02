// Saving the documents to the Files app of a phone, or to a folder on a computer: each in the folder of its section, under one folder for all of
// them, with the job number at the front of its name so that what belongs to a job is together in any list. A web page cannot put a file in a folder
// of a phone by itself, so they are handed over there: to a shortcut that files each of them, or a section at a time to be saved by hand. On a
// computer whose browser lets a folder be chosen they go straight into it. Both halves of the app save them by this.

import { type Doc, type Listed, nameOf, sectionOf, SECTIONS, theOne } from '../model/documents'
import { remember, remembered } from './kv'
import { apart, fileName, type Packed, zip } from './zip'

export const TOP = 'certiphase'
export const BUILDS = 'Builds'
/** The folders that there can be, in order. */
export const FOLDERS: readonly string[] = [...SECTIONS.map((s) => s.folder), BUILDS]
/** What goes between the folder and the name in a file that the shortcut is to put away. */
export const MARK = '~'
export const SHORTCUT = 'Save to certiphase'

/** A file to be saved: where it goes, what it is called, and how it is made once it is its turn. */
export interface ToFile {
  key: string
  /** Different once what is in it is. */
  mark: string
  folder: string
  /** Without what comes after the dot, which goes by the file. */
  name: string
  make: () => Promise<{ blob: Blob; name: string }>
}
/** A name with nothing in it that a folder or the shortcut would take for something else. */
const plain = (s: string): string => fileName(s.replace(/[.~]+/g, ' ')).replace(/\s+/g, ' ').trim()
/** What one is called: the same each time, so that it takes the place of what was saved before. */
export const calledAs = (d: Doc): string => {
  const no = d.job_no.trim()
  const own = nameOf(d)
  const what = no && d.number.trim().toUpperCase() === no.toUpperCase() ? d.sort || sectionOf(d.kind).one : own
  return plain([no, what, d.kind === 'report' ? d.on : '', d.kind === 'drawing' || d.kind === 'other' ? d.title : d.who || d.title].filter(Boolean).join(' '))
}
/** What of the documents is to be saved: nothing that has not been finished or sent. `make`: one of them as a file. */
export const docsToFile = (list: readonly Listed[], make: (d: Doc) => Promise<{ blob: Blob; name: string }>): ToFile[] =>
  list.filter((d) => !d.draft).map((d) => {
    const one = theOne(d)
    return { key: one.key, mark: one.mark, folder: sectionOf(d.kind).folder, name: calledAs({ ...one, job_no: one.job_no || d.job_no }), make: () => make(one) }
  })
export const buildsToFile = (list: readonly { id: string; name: string; ref: string; mark: string }[], make: (id: string) => Promise<{ blob: Blob; name: string }>): ToFile[] =>
  list.map((b) => ({ key: `b:${b.id}`, mark: b.mark, folder: BUILDS, name: plain([b.ref.trim(), b.name.trim() || 'Build'].join(' ')), make: () => make(b.id) }))

// ── what has been saved already ──

const KEPT = 'cp-filed'
/** What has been saved from this device, and as it was then: for only what is new, or has changed since. */
export function filed(who: string): Record<string, string> {
  try {
    const was = JSON.parse(remembered(KEPT) ?? 'null') as { who: string; are: Record<string, string> } | null
    return was?.who === who ? was.are : {}
  } catch {
    return {}
  }
}
/** Short, as there can be a few thousand of them. */
export const short = (mark: string): string => {
  let n = 5381
  for (let i = 0; i < mark.length; i++) n = ((n * 33) ^ mark.charCodeAt(i)) >>> 0
  return n.toString(36)
}
export const keepFiled = (who: string, done: readonly Pick<ToFile, 'key' | 'mark'>[]): void => remember(KEPT, JSON.stringify({ who, are: { ...filed(who), ...Object.fromEntries(done.map((x) => [x.key, short(x.mark)])) } }))
export const notFiled = (who: string, list: readonly ToFile[]): ToFile[] => {
  const had = filed(who)
  return list.filter((x) => had[x.key] !== short(x.mark))
}

// ── the ways of doing it ──

/** `folder`: straight into one that is chosen, on a computer. `shortcut`: an iPhone or an iPad files them. `each`: one section, as files to be saved by hand. `zip`: all of them in one file, in their folders. */
export type Way = 'folder' | 'shortcut' | 'each' | 'zip'
const WAY = 'cp-filing'
/** An iPad says that it is a Mac. */
export const isApple = (): boolean => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
type Dir = { name: string; getDirectoryHandle(name: string, o: { create: boolean }): Promise<Dir>; getFileHandle(name: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }> }
const picker = () => (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dir> }).showDirectoryPicker
export function waysHere(shares: boolean): Way[] {
  const out: Way[] = []
  if (!shares && picker() && window.top === window.self) out.push('folder')
  if (shares && isApple()) out.push('shortcut')
  if (shares) out.push('each')
  return [...out, 'zip']
}
export const wayNow = (ways: readonly Way[]): Way => ways.find((w) => w === remembered(WAY)) ?? ways[0]
export const keepWay = (way: Way): void => remember(WAY, way)

/** As many as a phone can be asked to hold at once. What is over goes in the next lot. */
export const MOST = { files: 120, bytes: 80_000_000 }
export interface Made {
  files: (Packed & { from: ToFile })[]
  /** The ones that could not be made, with why. */
  lost: { name: string; why: string }[]
  /** Still to be done, in another lot. */
  left: number
}
/** Make them, one after another, for as many as fit. `go`: false once whoever asked for it has gone. */
export async function makeFiles(list: readonly ToFile[], step: (n: number, of: number) => void, go: () => boolean = () => true): Promise<Made> {
  const files: Made['files'] = []
  const lost: Made['lost'] = []
  const names = new Set<string>()
  let bytes = 0
  let n = 0
  const of = Math.min(list.length, MOST.files)
  for (const x of list.slice(0, MOST.files)) {
    if (!go() || (files.length && bytes > MOST.bytes)) break
    step(n++, of)
    try {
      const { blob, name } = await x.make()
      const end = (/\.([a-z0-9]{2,5})$/i.exec(name)?.[1] ?? 'pdf').toLowerCase()
      files.push({ name: apart(names, `${x.folder}/${x.name}.${end}`), blob, from: x })
      bytes += blob.size
    } catch (e) {
      lost.push({ name: x.name, why: e instanceof Error ? e.message : String(e) })
    }
  }
  return { files, lost, left: list.length - files.length - lost.length }
}
/** One file with all of them in it. For the shortcut each has its folder in its name, as what a phone unpacks it into is not to be counted on. */
export const packed = (made: Made, way: Way, day: string): Promise<{ blob: Blob; name: string }> =>
  zip(made.files.map((f) => ({ name: way === 'shortcut' ? f.name.replace('/', MARK) : `${TOP}/${f.name}`, blob: f.blob }))).then((blob) => ({ blob, name: `${TOP} documents ${day}.zip` }))
/** As files of their own, for the phone to save in the folder that is chosen. */
export const loose = (made: Made): File[] => made.files.map((f) => new File([f.blob], f.name.slice(f.name.indexOf('/') + 1), { type: f.blob.type || 'application/octet-stream' }))

/** Straight into a folder on a computer, which is asked for now: it has to come from a press. The folders that are not there are made, and what was there under the same name is replaced. False: none was chosen. */
export async function chooseFolder(): Promise<Dir | false> {
  try {
    return await picker()!({ id: TOP, mode: 'readwrite', startIn: 'documents' })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return false
    throw new Error('This browser would not open that folder. Save one ZIP file instead.')
  }
}
export async function putIn(dir: Dir, made: Made): Promise<void> {
  // somebody who chose the folder that certiphase is in, and not that one, still gets them in it
  const top = dir.name.toLowerCase() === TOP ? dir : await dir.getDirectoryHandle(TOP, { create: true })
  const open = new Map<string, Dir>()
  for (const f of made.files) {
    const [folder, name] = [f.name.slice(0, f.name.indexOf('/')), f.name.slice(f.name.indexOf('/') + 1)]
    if (!open.has(folder)) open.set(folder, await top.getDirectoryHandle(folder, { create: true }))
    const to = await (await open.get(folder)!.getFileHandle(name, { create: true })).createWritable()
    await to.write(f.blob)
    await to.close()
  }
}

/** Where the shortcut can be added from, once there is a copy of it that an iPhone will take: Apple only lets one be added that has been signed. Without it, how to put it together is said step by step. */
export const SHORTCUT_LINK = ''
/** How it is put together on the phone: what to add, and what to set on it. */
export const STEPS: readonly [does: string, more: string][] = [
  ['Open the Shortcuts app and press +', `Press the name at the top, choose Rename, and call it ${SHORTCUT}.`],
  ['Add the action Extract Archive', 'Search for it in the box at the bottom.'],
  ['Press ⓘ and switch on Show in Share Sheet', 'Then go back. The first line now says that it receives something from the Share Sheet. If Archive is still faded, press it and choose Shortcut Input.'],
  ['Add the action Repeat with Each', 'It should say Files. The next two go inside it: drag each one up above End Repeat if it lands below.'],
  ['Add the action Replace Text', `Put ${MARK} in Hello and / in World. For the text, choose Repeat Item, press it, and see that Name is ticked: it goes on saying Repeat Item.`],
  ['Add the action Save File', `It has to save Repeat Item, which has two arrows beside it. If it says Updated Text, press that, clear it, then choose Select Variable and press Repeat Item further up. Press the arrow, switch off Ask Where to Save, and choose your ${TOP} folder. For Subpath choose Updated Text, type a dot, then choose Repeat Item, press it, and choose File Extension. That box is narrow, so slide along it to see all three. Switch on Overwrite If File Exists.`],
]
