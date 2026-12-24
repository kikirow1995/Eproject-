import { describe, expect, it } from 'vitest'
import { archiveJobs, canMove, carryFiling, dropFolder, fileJobs, filingOf, folderOf, foldersIn, folderTree, isAway, isPinned, isWithin, joinFiling, makeFolder, moveFolder, parentOf, pathName, pinJobs, renameFolder } from './filing'
import type { Filing } from './types'

const kept = () => ({}) as { filing?: Filing }

describe('folders', () => {
  it('holds jobs and other folders, A to Z', () => {
    const s = kept()
    const land = makeFolder(s, ' Landlords ')
    const harbour = makeFolder(s, 'Harbour  Lettings', land)
    makeFolder(s, 'churches')
    makeFolder(s, 'Unit 10')
    makeFolder(s, 'Unit 9')
    fileJobs(s, ['a', 'b'], harbour)
    const f = filingOf(s)
    expect(foldersIn(f, undefined).map((id) => f.folders[id].name)).toEqual(['churches', 'Landlords', 'Unit 9', 'Unit 10'])
    expect(pathName(f, folderOf(f, 'a'))).toBe('Landlords › Harbour Lettings')
    expect(isWithin(f, 'a', land)).toBe(true)
    expect(isWithin(f, 'c', land)).toBe(false)
    expect(folderTree(f).map((x) => `${'-'.repeat(x.deep)}${x.name}`)).toEqual(['churches', 'Landlords', '-Harbour Lettings', 'Unit 9', 'Unit 10'])
  })

  it('does not make a second of the same name in the same place', () => {
    const s = kept()
    const a = makeFolder(s, 'Landlords')
    expect(makeFolder(s, ' landlords')).toBe(a)
    expect(makeFolder(s, 'Landlords', a)).not.toBe(a)
  })

  it('is renamed and moved, and never into itself', () => {
    const s = kept()
    const a = makeFolder(s, 'A')
    const b = makeFolder(s, 'B', a)
    renameFolder(s, a, 'Alpha')
    renameFolder(s, a, '   ')
    expect(filingOf(s).folders[a].name).toBe('Alpha')
    expect(canMove(filingOf(s), a, b)).toBe(false)
    moveFolder(s, a, b)
    expect(parentOf(filingOf(s), a)).toBeUndefined()
    moveFolder(s, b)
    expect(parentOf(filingOf(s), b)).toBeUndefined()
  })

  it('leaves what was in it where it was when it goes', () => {
    const s = kept()
    const a = makeFolder(s, 'A')
    const b = makeFolder(s, 'B', a)
    const c = makeFolder(s, 'C', b)
    fileJobs(s, ['in b'], b)
    fileJobs(s, ['in c'], c)
    dropFolder(s, b)
    const f = filingOf(s)
    expect(folderOf(f, 'in b')).toBe(a)
    expect(folderOf(f, 'in c')).toBe(c)
    expect(parentOf(f, c)).toBe(a)
    dropFolder(s, a)
    expect(folderOf(filingOf(s), 'in b')).toBeUndefined()
    expect(foldersIn(filingOf(s), undefined)).toEqual([c])
  })

  it('pins, and puts in the archive, which takes the pin off', () => {
    const s = kept()
    pinJobs(s, ['a', 'b'], true)
    archiveJobs(s, ['a'], true)
    let f = filingOf(s)
    expect([isPinned(f, 'a'), isAway(f, 'a'), isPinned(f, 'b')]).toEqual([false, true, true])
    archiveJobs(s, ['a'], false)
    f = filingOf(s)
    expect(isAway(f, 'a')).toBe(false)
  })

  it('goes with a job that is given another number', () => {
    const s = kept()
    const a = makeFolder(s, 'A')
    fileJobs(s, ['old'], a)
    pinJobs(s, ['old'], true)
    carryFiling(s, 'old', 'new')
    carryFiling(s, 'nobody', 'new2')
    expect([folderOf(filingOf(s), 'new'), isPinned(filingOf(s), 'new')]).toEqual([a, true])
  })
})

describe('the same folders on two devices', () => {
  const at = (n: number) => `2026-12-24T10:0${n}:00.000Z`

  it('takes whatever was done last, folder by folder and job by job', () => {
    const mine: Filing = { folders: { a: { name: 'Landlords', at: at(1) }, b: { name: 'Mine', at: at(1) } }, jobs: { x: { in: 'a', at: at(3) }, y: { in: 'a', at: at(1) } } }
    const theirs: Filing = { folders: { a: { name: 'Lettings', at: at(2) }, c: { name: 'Theirs', at: at(1) } }, jobs: { x: { in: 'c', at: at(2) }, y: { at: at(2) } } }
    const f = joinFiling(mine, theirs)!
    expect(Object.values(f.folders).map((x) => x.name).sort()).toEqual(['Lettings', 'Mine', 'Theirs'])
    expect([folderOf(f, 'x'), folderOf(f, 'y')]).toEqual(['a', undefined])
    expect(joinFiling(undefined, theirs)).toBe(theirs)
    expect(joinFiling(mine, undefined)).toBe(mine)
  })

  it('still shows both when each was put inside the other', () => {
    const f: Filing = { folders: { a: { name: 'A', in: 'b', at: at(1) }, b: { name: 'B', in: 'a', at: at(1) } }, jobs: { x: { in: 'b', at: at(1) } } }
    expect(foldersIn(f, undefined)).toEqual(['a'])
    expect(foldersIn(f, 'a')).toEqual(['b'])
    expect(folderTree(f).map((x) => x.name)).toEqual(['A', 'B'])
    expect(pathName(f, folderOf(f, 'x'))).toBe('A › B')
  })

  it('keeps a job whose folder was deleted on the other one', () => {
    const f: Filing = { folders: { a: { name: 'A', at: at(1) }, b: { name: 'B', in: 'a', at: at(2), gone: true } }, jobs: { x: { in: 'b', at: at(1) }, y: { in: 'never heard of it', at: at(1) } } }
    expect(folderOf(f, 'x')).toBe('a')
    expect(folderOf(f, 'y')).toBeUndefined()
  })
})
