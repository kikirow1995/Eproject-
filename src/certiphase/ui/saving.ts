// What goes on behind the sheet that saves the documents to the Files app: which of them are chosen, how they are to get there, and where it has got
// to. Both halves of the app have such a sheet, each with the looks of its own. They are made first and handed over by a press of their own, as a
// phone only opens its Share sheet straight from one.

import { useEffect, useMemo, useRef, useState } from 'react'
import { chooseFolder, FOLDERS, keepFiled, keepWay, loose, type Made, makeFiles, notFiled, packed, putIn, SHORTCUT, type ToFile, TOP, type Way, wayNow, waysHere } from '../data/filing'
import { today } from '../model/when'

export const WAYS: Record<Way, { name: string; about: string }> = {
  folder: { name: 'Straight into a folder', about: `Choose your ${TOP} folder. Each section gets a folder of its own in it, and a document that was saved before is replaced by the latest.` },
  shortcut: { name: 'With the shortcut', about: `Press ${SHORTCUT} on the Share sheet, and each document goes into its own folder in ${TOP}. A folder that is not there is made.` },
  each: { name: 'One section at a time', about: 'Choose Save to Files on the Share sheet, then the folder that they go in. A new folder can be made there.' },
  zip: { name: 'One ZIP file', about: `All of them in one file, in folders. Pressed in Files, it opens into a ${TOP} folder.` },
}
export const some = (n: number) => `${n} ${n === 1 ? 'document' : 'documents'}`

export interface Saving {
  /** Whoever is signed in: what has been saved from this device is kept apart for each. */
  who: string
  all: readonly ToFile[]
  /** Whether there is a Share sheet here. */
  share: boolean
  /** Hand one file over. False: they thought better of it. */
  give: (blob: Blob, name: string) => Promise<boolean>
  say: (words: string) => void
  /** All of it has been saved. */
  done: () => void
}
export function useSaving({ who, all, share, give, say, done }: Saving) {
  const [ways] = useState(() => waysHere(share))
  const [way, setWay] = useState<Way>(() => wayNow(ways))
  const [fresh, setFresh] = useState(true)
  const [turn, again] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `turn`: some of them have been saved since
  const left = useMemo(() => notFiled(who, all), [who, all, turn])
  const from = fresh ? left : all
  const folders = FOLDERS.filter((f) => all.some((x) => x.folder === f))
  const [off, setOff] = useState<string[]>([])
  const [one, setOne] = useState<string>()
  const only = way === 'each' ? (folders.find((f) => f === one) ?? folders.find((f) => from.some((x) => x.folder === f)) ?? folders[0]) : undefined
  const list = from.filter((x) => (only ? x.folder === only : !off.includes(x.folder)))
  const [at, setAt] = useState<[number, number]>()
  const [made, setMade] = useState<Made & { file?: { blob: Blob; name: string } }>()
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  const what = `${way} ${fresh} ${only ?? off.join()}`
  useEffect(() => setMade(undefined), [what])
  const saved = (got: Made) => {
    keepFiled(who, got.files.map((f) => f.from))
    again((n) => n + 1)
    setMade(undefined)
    say(`${some(got.files.length)} saved${got.lost.length ? `. ${some(got.lost.length)} could not be made` : ''}`)
    if (!got.left && way !== 'each') done()
  }
  return {
    ways, way, fresh, left, folders, off, only, list, at, made, setFresh, setOnly: setOne,
    setWay: (w: Way) => (setWay(w), keepWay(w)),
    setFolder: (f: string, yes: boolean) => setOff(yes ? off.filter((x) => x !== f) : [...off, f]),
    /** How many there are to go in one of the folders. */
    n: (f: string) => from.filter((x) => x.folder === f).length,
    label: made ? `Save ${some(made.files.length)}` : at ? `Making ${Math.min(at[0] + 1, at[1])} of ${at[1]}` : way === 'folder' ? `Save ${some(list.length)}` : `Prepare ${some(list.length)}`,
    /** Make them, and with a folder chosen put them straight in it. */
    async prepare(): Promise<void> {
      const dir = way === 'folder' ? await chooseFolder() : undefined
      if (dir === false) return
      setAt([0, list.length])
      try {
        const got = await makeFiles(list, (n, of) => here.current && setAt([n, of]), () => here.current)
        if (!here.current) return
        if (!got.files.length) throw new Error(got.lost[0]?.why ?? 'There was nothing to save.')
        if (!dir) return setMade({ ...got, ...(way === 'each' ? {} : { file: await packed(got, way, today()) }) })
        await putIn(dir, got)
        saved(got)
      } finally {
        if (here.current) setAt(undefined)
      }
    },
    /** Hand over what has been made. */
    async save(): Promise<void> {
      if (!made) return
      if (made.file) {
        if (await give(made.file.blob, made.file.name)) saved(made)
        return
      }
      try {
        await navigator.share({ files: loose(made) })
        saved(made)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') throw e
      }
    },
  }
}
/** The ones that could not be made, in words. Nothing, where all of them were. */
export function lostSaid(lost: Made['lost']): string | undefined {
  if (!lost.length) return undefined
  return `${some(lost.length)} could not be made and ${lost.length === 1 ? 'is' : 'are'} left out: ${lost.slice(0, 3).map((x) => x.name).join(', ')}${lost.length > 3 ? ` and ${lost.length - 3} more` : ''}. ${lost[0].why}`
}
