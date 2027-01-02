// Everything there is on a job, in one place: its certificates, quotes, photos and drawings, each a tap away.

import { Armchair, ClipboardList, DatabaseBackup, Eye, FileDown, FileText, FolderOpen, Images, PanelTop, Printer, ReceiptText, ScanLine } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { lookAtPdf } from '../certs/actions'
import { nameAndNo } from '../certs/names'
import { registerRow, statusChip, statusLabel, type RegisterRow } from '../certs/register'
import { hasWords } from '../model/arrange'
import { equipmentOf } from '../model/assets'
import { exportProject } from '../model/backup'
import { count } from '../model/included'
import { linesOf, paperRows, STATE_WORD, type PaperRow } from '../model/papers'
import { photoSubject } from '../model/photos'
import { money, tradeOf } from '../model/quote'
import { lookedAt, readOnly, useProject, useStore } from '../model/store'
import type { ID, ProjectMeta } from '../model/types'
import { sheets } from '../print/sheets'
import { FindBox, Some, Under } from '../ui/Arrange'
import { CertIcon, PaperIcon } from '../ui/Kind'
import { Empty, fmtDate } from '../ui/kit'
import { run } from './jobs'
import { lookAtPaper, openPaper } from './papers'
import { PhotoViewer, Thumb } from './Photos'
import { nameOf } from '../certiphase/model/doc'
import { useDocsThere } from './docList'
import { DocIcon, openListed } from './Documents'
import './work.css'

function Row({ mark, icon, title, sub, chips, onClick, look }: { /** The whole square at the front, where it has a colour of its own. */ mark?: ReactNode; icon?: ReactNode; title: string; sub: string; chips?: ReactNode; onClick: () => void; look?: () => void }) {
  return (
    <div className="job-line">
      <button className="job-main" onClick={onClick}>
        {mark ?? <span className="proj-ico">{icon}</span>}
        <span className="job-words">
          <span className="bold two-lines">{title}</span>
          {sub && <span className="tiny muted two-lines">{sub}</span>}
        </span>
        {chips && <span className="job-chips">{chips}</span>}
      </button>
      {look && (
        <button className="icon-btn" onClick={look} aria-label={`See ${title} as a PDF`} title="See the PDF">
          <Eye size={18} />
        </button>
      )}
    </div>
  )
}

const certWords = (r: RegisterRow) => [r.c.issued ? `${r.c.file ? 'dated' : 'issued'} ${fmtDate(r.c.issued)}` : `edited ${fmtDate(r.c.updated)}`, r.covers].filter(Boolean).join(' · ')
const paperWords = (r: PaperRow) => [`${r.kind === 'invoice' ? 'Invoice' : 'Quote'} ${r.no}`.trim(), fmtDate(r.date), money(r.kind === 'invoice' && r.left ? r.left : r.total)].join(' · ')

export function FilesView() {
  const p = useProject()
  const ro = useStore(readOnly)
  // an example that is looked round has its quotes and invoices to look at as well. What its client sees of it never has
  const sample = useStore((s) => lookedAt(s) && !s.own)
  const trade = useStore((s) => s.settings.trade)
  const { setUi, jump } = useStore.getState()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState<ID>()

  const certs = useMemo(
    () =>
      p.certificates
        .map((c) => registerRow(p, c))
        .filter((r): r is RegisterRow => !!r)
        // one that has been replaced goes to the end
        .sort((a, b) => Number(!!a.c.replacedBy) - Number(!!b.c.replacedBy) || (b.c.issued ?? b.c.updated).localeCompare(a.c.issued ?? a.c.updated)),
    [p],
  )
  const papers = useMemo(() => (ro && !sample ? [] : paperRows([{ id: p.id, name: p.name, ref: p.ref, siteAddress: p.siteAddress, clientName: p.client.name, papers: linesOf(p, tradeOf(useStore.getState().settings)) } as ProjectMeta])), [p, ro, sample, trade]) // eslint-disable-line react-hooks/exhaustive-deps
  const photos = useMemo(() => [...(p.photos ?? [])].sort((a, b) => b.created.localeCompare(a.created)), [p.photos])
  const floors = useMemo(() => (p.only ? [] : sheets(p)), [p])
  const boards = p.only ? [] : p.boards.filter((b) => b.kind !== 'meter')
  const under = p.buildings.flatMap((b) => b.levels.filter((l) => l.underlay).map((l) => ({ b, l })))

  // what was made for it in Certiphase, for whoever has both
  const there = useDocsThere(p.id)

  const has = (...all: (string | undefined)[]) => hasWords(typed, all.filter(Boolean).join(' '))
  const looking = !!typed.trim()
  const c = certs.filter((r) => has('certificate', r.no, r.form.title, r.form.short, certWords(r), statusLabel(r.c), r.outcome?.label, r.c.file?.by, r.c.file?.name))
  const q = papers.filter((r) => has(r.title, r.who, paperWords(r), STATE_WORD[r.state]))
  const x = photos.filter((v) => {
    const s = v.on.t === 'job' ? undefined : photoSubject(p, v.on)
    return has('photo', v.caption, s?.name, s?.where)
  })
  const toDraw = [
    ...(floors.length ? [{ key: 'plans', icon: <Printer size={18} />, title: floors.length === 1 ? 'The floor plan' : `The floor plans, ${floors.length} of them`, sub: floors.map((f) => f.title).join(', '), go: () => setUi({ moreView: 'drawings' }) }] : []),
    ...(floors.length && boards.length ? [{ key: 'chart', icon: <PanelTop size={18} />, title: 'The chart for the board door', sub: boards.map((b) => b.name).join(', '), go: () => setUi({ moreView: 'drawings' }) }] : []),
    ...under.map(({ b, l }) => ({ key: l.id, icon: <ScanLine size={18} />, title: `The plan under ${l.name}`, sub: `The picture that is being drawn over${p.buildings.length > 1 ? `, in ${b.name}` : ''}`, go: () => jump({ tab: 'model', mode: '2d', buildingId: b.id, levelId: l.id }) })),
  ].filter((d) => has('drawing', d.title, d.sub))
  // furniture is on the job as well, and not on the register
  const kit = equipmentOf(p).length
  const furniture = p.assets.length - kit
  const lists = [
    ...(kit ? [{ key: 'assets', icon: <ClipboardList size={18} />, title: 'The register of assets', sub: kit === 1 ? '1 of them' : `${kit} of them, with numbers and service dates`, go: () => jump({ tab: 'assets' }) }] : []),
    ...(furniture ? [{ key: 'furniture', icon: <Armchair size={18} />, title: 'The furniture, room by room', sub: `${count(furniture, 'piece')}, each with its number`, go: () => jump({ tab: 'assets' }) }] : []),
    ...(ro ? [] : [{ key: 'backup', icon: <DatabaseBackup size={18} />, title: 'The whole build in one file', sub: 'To keep, or to send to a colleague', go: () => run(exportProject(p.id)) }]),
  ].filter((d) => has('list', d.title, d.sub))
  const t = ro ? [] : there.filter((d) => has(nameOf(d), d.title, d.who, d.number, d.job_no, d.is?.name, 'certiphase'))
  const all = certs.length + papers.length + there.length + photos.length + floors.length + under.length
  const none = !c.length && !q.length && !t.length && !x.length && !toDraw.length && !lists.length

  return (
    <>
      {all > 5 && <FindBox value={typed} onChange={setTyped} placeholder="A number, a date, what it is of…" label="Search the files on this build" />}
      {!all && <Empty icon={<FolderOpen size={30} />} title="Nothing here yet" text={ro ? 'There is nothing with this copy.' : 'The certificates, quotes, photos and drawings of this build are kept here as you make them.'} />}
      {c.length > 0 && (
        <Under label="Certificates" n={c.length} icon={<FileText size={16} />}>
          <Some rows={c} first={12} every={typed}>
            {(some) => (
              <div className="col gap8">
                {some.map((r) => (
                  <Row
                    key={r.c.id}
                    mark={<CertIcon formId={r.c.formId} />}
                    title={nameAndNo(r.c)}
                    sub={certWords(r)}
                    chips={
                      <>
                        <span className={`chip ${statusChip(r.c)}`}>{statusLabel(r.c)}</span>
                        {r.outcome && <span className={`chip ${r.outcome.cls}`}>{r.outcome.label}</span>}
                      </>
                    }
                    onClick={() => jump({ tab: 'certs', certId: r.c.id })}
                    look={() => run(lookAtPdf(r.c))}
                  />
                ))}
              </div>
            )}
          </Some>
        </Under>
      )}
      {q.length > 0 && (
        <Under label="Quotes and invoices" n={q.length} icon={<ReceiptText size={16} />}>
          <div className="col gap8">
            {q.map((r) => {
              const at = { job: p.id, paper: r.line.id, kind: r.kind }
              return <Row key={r.key} mark={<PaperIcon kind={r.kind} />} title={r.title} sub={paperWords(r)} chips={<span className="chip">{STATE_WORD[r.state]}</span>} onClick={() => run(sample ? lookAtPaper(at) : openPaper(at))} look={() => run(lookAtPaper(at))} />
            })}
          </div>
        </Under>
      )}
      {t.length > 0 && (
        <Under label="Made in Certiphase" n={t.length} icon={<FileText size={16} />}>
          <div className="col gap8">
            {t.map((d) => (
              <Row key={d.key} mark={<DocIcon d={d} />} title={d.title} sub={[nameOf(d), d.on && fmtDate(d.on), d.pence !== undefined && money(d.pence / 100)].filter(Boolean).join(' · ')} chips={d.is && <span className="chip">{d.is.name}</span>} onClick={() => run(openListed(d))} />
            ))}
          </div>
        </Under>
      )}
      {x.length > 0 && (
        <Under
          label="Photos"
          n={x.length}
          icon={<Images size={16} />}
          extra={
            <button className="btn sm ghost" onClick={() => setUi({ moreView: 'photos' })}>
              See them all
            </button>
          }
        >
          <div className="photo-grid">
            {(looking ? x : x.slice(0, 12)).map((v) => (
              <Thumb key={v.id} x={v} onClick={() => setOpen(v.id)} />
            ))}
          </div>
        </Under>
      )}
      {toDraw.length > 0 && (
        <Under label="Drawings" n={toDraw.length} icon={<Printer size={16} />}>
          <div className="col gap8">
            {toDraw.map((d) => (
              <Row key={d.key} icon={d.icon} title={d.title} sub={d.sub} onClick={d.go} />
            ))}
          </div>
        </Under>
      )}
      {lists.length > 0 && (
        <Under label="The rest" n={lists.length} icon={<FileDown size={16} />}>
          <div className="col gap8">
            {lists.map((d) => (
              <Row key={d.key} icon={d.icon} title={d.title} sub={d.sub} onClick={d.go} />
            ))}
          </div>
        </Under>
      )}
      {looking && none && <p className="small muted">Nothing on this build matches that.</p>}
      {open && <PhotoViewer ids={x.map((v) => v.id)} at={open} onClose={() => setOpen(undefined)} />}
    </>
  )
}
