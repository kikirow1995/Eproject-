// The way to what is only needed once there is a job to work on (withjob.ts). Whatever puts a job on the screen, or makes,
// copies, brings in or changes one that is shut, waits for `withJob` before it does anything. So with a job open all of it is
// here, and is called like anything else. It is also fetched by itself, before any of the pages, once the first page is up.

import { fetched, fetchFirst } from '../ui/lazy'

type Work = typeof import('./withjob')

export let {
  addBuilding, addLevel, allNotes, certLines, clientCopy, copyPaper, deriveSwitching, draftsFollow, draftsForCopy, emptyPages, ensureGrounds, equipmentOf, finishPictures, followFacings, followNotes, isOpen, jobLines, jobsToDo, keepIssued, keepNotes,
  keepPhotos, keepPrices, keepRegister, linesOf, loadShelf, newProject, offersOf, openCount, OTHER, overall, paperId, papersOf, pictureIds, placeOfNote, putBack, ROAD_KIND, setDone, setStage, settleAttics, settleFixed, settleTicks, sharedBy, shortList,
  stairRise, startAgain, stillStands, stillTheirs, stillWished, sweepLib, typeName, upgradeStair, untied, usesOf, whereFor, withFurniture,
} = {} as Work

let here = false
function take(m: Work) {
  ;({
    addBuilding, addLevel, allNotes, certLines, clientCopy, copyPaper, deriveSwitching, draftsFollow, draftsForCopy, emptyPages, ensureGrounds, equipmentOf, finishPictures, followFacings, followNotes, isOpen, jobLines, jobsToDo, keepIssued,
    keepNotes, keepPhotos, keepPrices, keepRegister, linesOf, loadShelf, newProject, offersOf, openCount, OTHER, overall, paperId, papersOf, pictureIds, placeOfNote, putBack, ROAD_KIND, setDone, setStage, settleAttics, settleFixed, settleTicks, sharedBy,
    shortList, stairRise, startAgain, stillStands, stillTheirs, stillWished, sweepLib, typeName, upgradeStair, untied, usesOf, whereFor, withFurniture,
  } = m)
  here = true
}

let coming: Promise<void> | undefined
/** Waits until all of it is here. If it cannot be fetched this throws, with what to say about it, and the next time it is asked for afresh. */
export const withJob = (): Promise<void> =>
  (coming ??= fetched(() => import('./withjob')).then(take, (e: unknown) => {
    coming = undefined
    throw e
  }))
fetchFirst(withJob, () => here)

// a test has a job there from its first line on
if (import.meta.env.MODE === 'test') await withJob()
