// What everybody should know: the noticeboard, and the company's papers.

import { EyeOff, FilePlus, FileText, Megaphone, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { sawIt } from '../data/acts'
import { add, change, del, useCp, useMe, useRow, useRows, useTeam } from '../data/store'
import { FILE_KIND } from '../model/choices'
import { byNewest, matches, onlyChanged } from '../model/jobs'
import type { Filed, FileKind, ID, Post } from '../model/types'
import { ago } from '../model/when'
import { Area, Btn, Card, Chip, cls, Empty, Face, Group, Head, Name, Pill, Search, Sheet, Text, Tick, Toggle, useSome, Who } from '../ui/kit'
import { dropLater, useDropped } from '../ui/dropped'
import { close, open, say } from '../ui/nav'
import { AddPhotos, isPicture, Look, Shot } from '../ui/photos'

/** Who was asked to read something, and who has. */
function useReaders(what: ID, staff: ID[] = []) {
  const team = useTeam().filter((s) => !s.boss && (!staff.length || staff.includes(s.id)))
  const seen = useRows('seen').filter((s) => s.what === what)
  return { team, read: team.filter((s) => seen.some((x) => x.staff_id === s.id)), not: team.filter((s) => !seen.some((x) => x.staff_id === s.id)), at: (id: ID) => seen.find((x) => x.staff_id === id)?.created_at }
}
function Readers({ what, staff }: { what: ID; staff?: ID[] }) {
  const r = useReaders(what, staff)
  if (!r.team.length) return null
  return (
    <button type="button" onClick={() => open(<ReadBy what={what} staff={staff} />)}>
      <Pill look={r.not.length ? 'warn' : 'good'}>{r.not.length ? `Read by ${r.read.length} of ${r.team.length}` : 'Read by all'}</Pill>
    </button>
  )
}
function ReadBy({ what, staff }: { what: ID; staff?: ID[] }) {
  const r = useReaders(what, staff)
  return (
    <Sheet mid title="Read receipts">
      <div className="cp-col tight">
        {[...r.not, ...r.read].map((s) => (
          <div className="cp-row" key={s.id}>
            <Face who={s.id} size="s" />
            <span className="cp-grow">{s.name}</span>
            {r.at(s.id) ? <span className="cp-2 cp-sm">{ago(r.at(s.id)!)}</span> : <Pill look="warn">Not read</Pill>}
          </div>
        ))}
      </div>
    </Sheet>
  )
}

// ── notices ──

export function Board() {
  const me = useMe()
  const gone = useDropped()
  const posts = useRows('posts').filter((p) => !gone.has(p.id)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || byNewest(a, b))
  const [shown, more] = useSome(posts, 20)
  return (
    <div className="cp-page">
      <Head title="Announcements">{me.boss && <Btn as="lead" onClick={() => open(<PostForm />)}><Plus size={17} />New announcement</Btn>}</Head>
      <div className="cp-posts">
        {shown.map((p) => <Notice key={p.id} p={p} />)}
      </div>
      {more}
      {!posts.length && <Card><Empty icon={<Megaphone />} title="No announcements" more={me.boss && <Btn as="lead" onClick={() => open(<PostForm />)}>New announcement</Btn>}>{me.boss ? 'Share company news, safety notices and changes to procedures. Employees are notified of each announcement.' : 'You will be notified when an announcement is posted.'}</Empty></Card>}
    </div>
  )
}
export function Notice({ p }: { p: Post }) {
  const me = useMe()
  const f = useRow('files', p.file_id)
  const read = useRows('seen').some((s) => s.what === p.id && s.staff_id === me.id)
  return (
    <article className={cls('cp-card cp-post', p.pinned && 'pinned')}>
      <div className="cp-row far"><h2 className="cp-h">{p.title}</h2>{p.pinned && <Pill look="line">Pinned</Pill>}</div>
      {p.text && <p className="cp-words">{p.text}</p>}
      {f && isPicture(f) && <Shot f={f} tall press={() => open(<Look files={[f]} at={0} />)} />}
      {f && !isPicture(f) && <Btn small onClick={() => open(<Look files={[f]} at={0} />)}><FileText size={16} />{f.name || 'Attachment'}</Btn>}
      <footer className="cp-row wrap">
        <span className="cp-3 cp-sm cp-grow"><Name who={p.by_id} first />, {ago(p.created_at)}{p.staff.length > 0 && me.boss && `, sent to ${p.staff.length} selected ${p.staff.length === 1 ? 'employee' : 'employees'}`}</span>
        {me.boss ? (
          <>
            {p.must_read ? <Readers what={p.id} staff={p.staff} /> : null}
            <Btn small as="plain" icon="Edit" onClick={() => open(<PostForm was={p} />)}><Pencil size={16} /></Btn>
          </>
        ) : p.must_read ? (
          read ? <Pill look="good">Read</Pill> : <Btn small as="lead" onClick={() => (sawIt(p.id), say('Marked as read'))}>Mark as read</Btn>
        ) : null}
      </footer>
    </article>
  )
}
export function PostForm({ was }: { was?: Post }) {
  const team = useTeam().filter((s) => !s.boss)
  const [x, setX] = useState({ title: was?.title ?? '', text: was?.text ?? '', staff: was?.staff ?? [], pinned: was?.pinned ?? false, must_read: was?.must_read ?? false, file_id: was?.file_id ?? null })
  const [some, setSome] = useState(x.staff.length > 0)
  const f = useRow('files', x.file_id)
  const put = (y: Partial<typeof x>) => setX((z) => ({ ...z, ...y }))
  const save = () => {
    const row = { ...x, file_id: f?.id ?? null, title: x.title.trim(), text: x.text.trim(), staff: some ? x.staff : [] }
    const id = was?.id ?? add('posts', row)
    const back = was ? change('posts', was.id, onlyChanged(row, was)) : () => del('posts', id)
    close()
    say(was ? 'Changes saved' : 'Announcement posted', { name: 'Undo', act: back })
  }
  return (
    <Sheet title={was ? 'Edit announcement' : 'New announcement'} foot={<Btn as="lead" big disabled={!x.title.trim() || (some && !x.staff.length)} onClick={save}>{was ? 'Save' : 'Post'}</Btn>}>
      <Text label="Title" value={x.title} set={(title) => put({ title })} autoFocus={!was} />
      <Area label="Message" optional rows={5} value={x.text} set={(text) => put({ text })} />
      {f ? <div className="cp-row"><div style={{ width: 118 }}><Shot f={f} /></div><Btn small as="soft" onClick={() => put({ file_id: null })}>Remove</Btn></div> : <AddPhotos where={{ all: true }} kind="other" any one done={([file_id]) => put({ file_id })}><Paperclip size={16} />Attach a file</AddPhotos>}
      <Toggle on={some} set={setSome}>Send to selected employees only</Toggle>
      {some && <Who value={x.staff} set={(staff) => put({ staff })} among={team} />}
      <Toggle on={x.must_read} set={(must_read) => put({ must_read })} hint="Employees are asked to confirm, and you can see who has done so.">Require confirmation that this has been read</Toggle>
      <Toggle on={x.pinned} set={(pinned) => put({ pinned })}>Pin to the top</Toggle>
      {was && <Btn as="bad" onClick={() => (close(), dropLater('posts', [was.id], 'Announcement deleted'))}><Trash2 size={16} />Delete announcement</Btn>}
    </Sheet>
  )
}

// ── papers ──

const KINDS: FileKind[] = ['policy', 'safety', 'training', 'certificate', 'other']
export function CompanyPapers() {
  const me = useMe()
  const files = useRows('files')
  const inPosts = useRows('posts').map((p) => p.file_id)
  const [find, setFind] = useState('')
  const used = useCp((s) => s.all.bills)
  const onBill = new Set(Object.values(used).map((b) => b.file_id))
  const gone = useDropped()
  const list = files.filter((f) => !gone.has(f.id) && !f.job_id && !f.staff_id && !inPosts.includes(f.id) && !onBill.has(f.id) && f.kind !== 'invoice' && matches(find, f.name, f.caption, FILE_KIND[f.kind])).sort(byNewest)
  const open_ = list.filter((f) => !f.hidden)
  const own = list.filter((f) => f.hidden)
  return (
    <div className="cp-page">
      <Head title="Company documents">{me.boss && <Btn as="lead" onClick={() => open(<AddPaper />)}><FilePlus size={16} />Upload document</Btn>}</Head>
      {list.length > 8 && <Search value={find} set={setFind} placeholder="Search documents" />}
      <div className={me.boss ? 'cp-cols even' : 'cp-col'}>
        <Card className="none" title={me.boss ? 'Shared with all employees' : undefined}>
          {open_.length ? <div className="cp-list">{open_.map((f) => <Paper key={f.id} f={f} />)}</div> : <Empty icon={<FileText />} title="No documents">{me.boss && 'Upload the employee handbook, health and safety policies and method statements. You can require employees to confirm that they have read them.'}</Empty>}
        </Card>
        {me.boss && (
          <Card className="none" title="Private to you" more={<EyeOff size={16} className="cp-3" />}>
            {own.length ? <div className="cp-list">{own.map((f) => <Paper key={f.id} f={f} />)}</div> : <Empty title="No documents">Upload insurance, scheme membership and other business documents. Employees cannot see these.</Empty>}
          </Card>
        )}
      </div>
    </div>
  )
}
function Paper({ f }: { f: Filed }) {
  const me = useMe()
  const read = useRows('seen').some((s) => s.what === f.id && s.staff_id === me.id)
  return (
    <div className="cp-item">
      <FileText size={18} />
      <div className="cp-spread">
      <button type="button" className="cp-grow" onClick={() => open(<Look files={[f]} at={0} />)}>
        <span className="cp-b" style={{ display: 'block' }}>{f.name.replace(/\.\w{2,5}$/, '') || FILE_KIND[f.kind]}</span>
        <span className="cp-2 cp-sm">{FILE_KIND[f.kind]}, {ago(f.created_at)}</span>
      </button>
      {me.boss && !f.hidden && f.must_read && <Readers what={f.id} />}
      {!me.boss && f.must_read && (read ? <Pill look="good">Read</Pill> : <Btn small as="lead" onClick={() => (sawIt(f.id), say('Marked as read'))}>Mark as read</Btn>)}
      </div>
      {me.boss && <Btn small as="plain" icon="Edit" onClick={() => open(<PaperForm f={f} />)}><Pencil size={16} /></Btn>}
    </div>
  )
}
function AddPaper() {
  const [kind, setKind] = useState<FileKind>('policy')
  const [own, setOwn] = useState(false)
  const [must, setMust] = useState(false)
  return (
    <Sheet title="Upload document">
      <Group label="Document type">{KINDS.map((k) => <Chip key={k} on={k === kind} press={() => setKind(k)}>{FILE_KIND[k]}</Chip>)}</Group>
      <Toggle on={own} set={setOwn} hint="When off, all employees can view this document.">Private to me</Toggle>
      {!own && <Toggle on={must} set={setMust} hint="Employees are asked to confirm, and you can see who has done so.">Require confirmation that this has been read</Toggle>}
      <AddPhotos where={own ? { boss: true } : { all: true }} kind={kind} any full as="lead" more={{ must_read: !own && must }} done={(ids) => (close(), say(own ? 'Document uploaded' : `${ids.length > 1 ? 'Documents' : 'Document'} uploaded and employees notified`, { name: 'Undo', act: () => ids.forEach((id) => del('files', id)) }))}>
        <FilePlus size={16} />
        Select file
      </AddPhotos>
    </Sheet>
  )
}
function PaperForm({ f }: { f: Filed }) {
  const [name, setName] = useState(f.name)
  const [must, setMust] = useState(f.must_read)
  const save = () => (close(), say('Changes saved', { name: 'Undo', act: change('files', f.id, { name: name.trim(), ...(f.hidden ? {} : { must_read: must }) }) }))
  return (
    <Sheet mid title="Document" foot={<Btn as="lead" onClick={save}>Save</Btn>}>
      <Text label="Document name" value={name} set={setName} />
      {!f.hidden && <Tick on={must} set={setMust}>Require confirmation that this has been read</Tick>}
      <Btn as="bad" onClick={() => (close(), dropLater('files', [f.id], 'Document deleted'))}><Trash2 size={16} />Delete document</Btn>
    </Sheet>
  )
}
