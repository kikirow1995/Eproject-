// Saving the documents to the Files app, or to a folder on a computer: which of them, and how they get there (data/filing.ts, ui/saving.ts).

import { ArrowUpRight, ChevronRight, FolderDown, Share } from 'lucide-react'
import { useMemo } from 'react'
import { fileOf } from '../data/documents'
import { buildsToFile, docsToFile, SHORTCUT, SHORTCUT_LINK, STEPS, TOP, type Way } from '../data/filing'
import { canShare, handOver } from '../data/files'
import { theHost, useMe } from '../data/store'
import { useDocs } from '../ui/docs'
import { Btn, Chip, Choose, Empty, Note, Seg, Sheet, Tick } from '../ui/kit'
import { close, oops, open, say } from '../ui/nav'
import { lostSaid, useSaving, WAYS } from '../ui/saving'

export function SaveDocs() {
  const me = useMe()
  const docs = useDocs()
  const there = theHost().eproject
  const all = useMemo(() => [...docsToFile(docs, fileOf), ...(there?.builds && there.buildFile ? buildsToFile(there.builds(), there.buildFile) : [])], [docs, there])
  const s = useSaving({ who: me.id, all, share: canShare(), give: handOver, say, done: close })
  const { way, fresh, folders, only, list, at, made } = s
  const lost = made && lostSaid(made.lost)
  return (
    <Sheet
      title="Save to Files"
      loses={false}
      foot={made ? <Btn as="lead" big onClick={() => void s.save().catch(oops)}><Share size={16} />{s.label}</Btn> : <Btn as="lead" big busy={!!at} disabled={!list.length} onClick={() => void s.prepare().catch(oops)}><FolderDown size={16} />{s.label}</Btn>}
    >
      {all.length ? (
        <>
          <Seg full label="Which documents" value={fresh ? 'new' : 'all'} set={(v) => s.setFresh(v === 'new')} options={[['new', <>New or changed <span className="cp-3 cp-num">{s.left.length}</span></>], ['all', <>Everything <span className="cp-3 cp-num">{all.length}</span></>]]} />
          {s.ways.length > 1 && <Choose label="How to save them" value={way} set={s.setWay} options={s.ways.map((w): [Way, string] => [w, WAYS[w].name])} />}
          <p className="cp-2 cp-sm">{WAYS[way].about}</p>
          {way === 'shortcut' && <SetUp />}
          {way === 'each' ? (
            <div className="cp-chips">{folders.map((f) => <Chip key={f} on={f === only} press={() => s.setOnly(f)}>{f} <span className="cp-3 cp-num">{s.n(f)}</span></Chip>)}</div>
          ) : (
            <div>{folders.map((f) => <Tick key={f} on={!s.off.includes(f)} set={(yes) => s.setFolder(f, yes)}>{f} <span className="cp-3 cp-num">{s.n(f)}</span></Tick>)}</div>
          )}
          {!list.length && <Note as="good">{fresh ? 'All of these have been saved from this device already.' : 'Choose what to save.'}</Note>}
          {made && made.left > 0 && <Note as="info">This is the first {made.files.length}. The other {made.left} can be saved straight after.</Note>}
          {lost && <Note>{lost}</Note>}
          <p className="cp-hint">Each file is called what it is, its job number and a number of its own, such as CERT-CP-27-0042-1. Drafts are left out.</p>
        </>
      ) : <Empty title="Nothing to save yet">Documents can be saved once they have been sent or issued.</Empty>}
    </Sheet>
  )
}

/** Putting the shortcut on the phone, which is done once. */
const SetUp = () =>
  SHORTCUT_LINK ? (
    <a className="cp-chosen cp-pickone" href={SHORTCUT_LINK} target="_blank" rel="noreferrer">
      <span className="cp-grow"><span className="cp-b">Add the shortcut</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>Only once. It asks for your {TOP} folder.</span></span>
      <ArrowUpRight size={18} className="cp-3" />
    </a>
  ) : (
    <button type="button" className="cp-chosen cp-pickone" onClick={() => open(<HowTo />)}>
      <span className="cp-grow"><span className="cp-b">Set up the shortcut</span><span className="cp-2 cp-sm" style={{ display: 'block' }}>Only once, and it takes about five minutes.</span></span>
      <ChevronRight size={18} className="cp-3" />
    </button>
  )
function HowTo() {
  return (
    <Sheet title="Set up the shortcut" loses={false} foot={<><a className="cp-btn big" href="shortcuts://create-shortcut"><ArrowUpRight size={16} />Open Shortcuts</a><Btn as="lead" big onClick={close}>Done</Btn></>}>
      <p className="cp-2">This is done once on each iPhone or iPad. After that, {SHORTCUT} is on the Share sheet.</p>
      <ol className="cp-howto">
        {STEPS.map(([does, more]) => <li key={does}><span className="cp-b">{does}</span><span className="cp-2 cp-sm">{more}</span></li>)}
      </ol>
      <Note as="info">The first time that it is used, the phone asks whether it may save to Files. Choose Always Allow.</Note>
    </Sheet>
  )
}
