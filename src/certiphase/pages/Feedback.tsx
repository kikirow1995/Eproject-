// What is said about the app itself. Anybody can send an idea, an improvement or a bug from any page; the creator has them
// all here, answers them and says where each has got to, and whoever sent it sees that.

import { Bug, Camera, ChevronRight, ImagePlus, Lightbulb, type LucideIcon, MessageSquarePlus, MessageSquareText, Trash2, TrendingUp, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { readAbout } from '../data/acts'
import { dropWaiting, sendFeedback, useWaiting } from '../data/feedback'
import { shrink } from '../data/files'
import { theHost, useCp, useMe } from '../data/store'
import { ASKED, deviceNow, type Feedback, type FeedbackKind, isOpen, isOurs, KINDS, MOST, pageOf, placed, type Step, STEPS } from '../model/feedback'
import { ago } from '../model/when'
import { Area, Btn, Card, Chip, Choose, cls, Empty, Head, Name, Named, Note, oneOf, Pill, Seg, Sheet, sure, useAsked, useSome } from '../ui/kit'
import { close, go, oops, open, type Page, say, turn, useNav } from '../ui/nav'
import { FileBtn } from '../ui/photos'
import { titleOf, toItsFeedback, waysFor } from '../ui/ways'
import { useCounts } from '../ui/counts'

/** The page that was on the screen before this one: most likely the one it is about. */
let last: Page | undefined
useNav.subscribe((s) => void (!['feedback', 'more', 'alerts'].includes(s.at.page) && (last = s.at.page)))

const LOOKS: Record<FeedbackKind, 'bad' | 'info' | 'on' | 'line'> = { problem: 'bad', idea: 'info', improvement: 'on', question: 'line' }
const Kind = ({ of }: { of: FeedbackKind }) => <Pill look={LOOKS[of]}>{KINDS[of].name}</Pill>
const State = ({ of }: { of: Step }) => <Pill look={STEPS[of].look ?? 'line'}>{STEPS[of].name}</Pill>
const isNew = (x: Feedback, boss: boolean) => (boss ? x.new_to_creator : x.new_to_them)

/** Something changed in one of them: every list of them on the screen is fetched again. */
const told = new Set<() => void>()
const changed = () => told.forEach((f) => f())

const SHOWN = ['open', 'closed', 'all'] as const

export function FeedbackPage() {
  const me = useMe()
  const waiting = useWaiting((s) => s.list)
  const heard = useCp((s) => s.heard)
  const at = useNav((s) => s.at)
  const [kind, setKind] = useState<FeedbackKind>()
  const { got, wrong, again } = useAsked(() => theHost().backend.feedback.list(), [waiting.length, heard])
  useEffect(() => {
    told.add(again)
    return () => void told.delete(again)
  })
  // the notice about it has done its work
  useEffect(() => readAbout((a) => a.kind === 'feedback'), [])
  // the creator has a page in EProject for what is about that. Everybody else has all of their own here, with the app it is about on each
  const ours = (got ?? []).filter((x) => !me.boss || isOurs(x))
  const others = me.boss ? (got ?? []).filter((x) => !isOurs(x) && isOpen(x)).length : 0
  const shown = me.boss ? oneOf(at.tab, SHOWN) : 'all'
  const some = ours.filter((x) => (!kind || x.kind === kind) && (shown === 'all' || isOpen(x) === (shown === 'open')))
  const [list, more] = useSome(some, 25)
  const n = (what: (typeof SHOWN)[number]) => ours.filter((x) => what === 'all' || isOpen(x) === (what === 'open')).length
  return (
    <div className="cp-page cp-narrow">
      <Head title="App feedback" under={me.boss ? 'Ideas, improvements and bugs reported in Certiphase. Only you can see all of these.' : 'Tell us about a bug, or how the app could work better for you. Only the creator sees what you send.'}>
        <Btn as="lead" onClick={() => open(<GiveFeedback />)}>
          <MessageSquarePlus size={17} />
          Give feedback
        </Btn>
      </Head>
      {wrong && <Note more={<Btn small onClick={again}>Try again</Btn>}>This list could not be updated. Anything you send is kept on this device until there is a connection.</Note>}
      {me.boss && ours.length > 0 && (
        <>
          <Seg label="Show" value={shown} set={(tab) => turn({ tab })} options={[['open', <>Open <span className="cp-count">{n('open')}</span></>], ['closed', <>Closed <span className="cp-count">{n('closed')}</span></>], ['all', 'All']]} />
          <div className="cp-chips" role="group" aria-label="Type">
            <Chip on={!kind} press={() => setKind(undefined)}>All types</Chip>
            {ASKED.map((k) => <Chip key={k} on={kind === k} press={() => setKind(kind === k ? undefined : k)}>{KINDS[k].name}</Chip>)}
          </div>
        </>
      )}
      {!got && !wrong && <p className="cp-2">Loading…</p>}
      {(some.length > 0 || waiting.length > 0) && (
        <Card className="none">
          <div className="cp-list">
            {waiting.map((x) => (
              <Line key={x.id} kind={x.kind} words={x.words} under={pageOf(x.place)} end={<Pill look="warn">Waiting to send</Pill>} press={() => sure({ title: 'Delete this feedback?', children: 'It has not been sent yet. It is sent automatically when there is a connection.', yes: 'Delete', as: 'stop', act: () => void dropWaiting(x.id).catch(oops) })} />
            ))}
            {list.map((x) => (
              <Line key={x.id} kind={x.kind} words={x.words} fresh={isNew(x, me.boss)} under={<>{me.boss && <><Name who={x.user_id} /> · </>}{[pageOf(x.place), ago(x.made_at), x.talk.length > 0 && (x.talk.length === 1 ? '1 reply' : `${x.talk.length} replies`)].filter(Boolean).join(' · ')}</>} end={<State of={x.status} />} press={() => open(<OneFeedback x={x} />)} />
            ))}
          </div>
          {more}
        </Card>
      )}
      {got && !some.length && !waiting.length && (
        <Card>
          <Empty icon={<MessageSquareText />} title={ours.length ? 'Nothing to show' : 'No feedback yet'}>
            {ours.length ? 'Change the filters to see more.' : me.boss ? 'When an employee sends an idea, an improvement or a bug, it appears here and you are notified.' : 'Anything you send appears here with its progress and any replies.'}
          </Empty>
        </Card>
      )}
      {me.boss && theHost().feedback && (
        <Card>
          <div className="cp-row wrap">
            <span className="cp-grow">
              <b className="cp-b">EProject feedback</b>
              <span className="cp-2 cp-sm" style={{ display: 'block' }}>{others ? `${others} open ${others === 1 ? 'item' : 'items'}. ` : ''}Kept separately, under Feedback in EProject.</span>
            </span>
            <Btn small onClick={toItsFeedback}>View in EProject<ChevronRight size={15} /></Btn>
          </div>
        </Card>
      )}
    </div>
  )
}

const Line = ({ kind, words, under, end, fresh, press }: { kind: FeedbackKind; words: string; under: ReactNode; end: ReactNode; fresh?: boolean; press: () => void }) => (
  <button type="button" className={cls('cp-item press', fresh && 'new')} onClick={press}>
    <span className="cp-grow">
      <span className="cp-row wrap" style={{ gap: 6 }}><Kind of={kind} />{end}</span>
      <span className="cp-cut2 cp-b" style={{ margin: '5px 0 2px' }}>{words}</span>
      <span className="cp-2 cp-sm">{under}</span>
    </span>
  </button>
)

const WAYS: [FeedbackKind, string, LucideIcon][] = [['problem', 'Report a bug', Bug], ['improvement', 'Suggest an improvement', TrendingUp], ['idea', 'Share an idea', Lightbulb]]
/** On an employee's dashboard, where it cannot be missed: straight to each of the things there are to say. */
export function FeedbackCard() {
  const fresh = useCounts().feedback
  return (
    <Card className="none" title={<>App feedback {fresh > 0 && <span className="cp-count">{fresh}</span>}</>} more={<Btn small as="plain" onClick={() => go('feedback')}>{fresh ? 'View replies' : 'Your feedback'}<ChevronRight size={15} /></Btn>}>
      <p className="cp-2 cp-sm" style={{ padding: '12px 16px 6px' }}>Help to improve this app. The creator reads everything you send.</p>
      <div className="cp-list">
        {WAYS.map(([kind, name, Icon]) => (
          <button key={kind} type="button" className="cp-item" onClick={() => open(<GiveFeedback kind={kind} />)}>
            <Icon size={18} />
            <span className="cp-grow cp-b">{name}</span>
            <ChevronRight size={18} className="cp-go" />
          </button>
        ))}
      </div>
    </Card>
  )
}
/** At the foot of every page. */
export const FeedbackStrip = () => (
  <aside className="cp-say" aria-label="App feedback">
    <MessageSquareText size={18} />
    <span className="cp-grow">
      <b className="cp-b">Something not right, or an idea for the app?</b>
      <span className="cp-2 cp-sm">Report a bug or suggest an improvement to this page.</span>
    </span>
    <Btn small onClick={() => open(<GiveFeedback />)}>Give feedback</Btn>
  </aside>
)

/** Write some. `about`: the page it is about, where that is known. */
export function GiveFeedback({ kind = 'idea' }: { kind?: FeedbackKind }) {
  const me = useMe()
  const pages = [...new Set(waysFor(me.boss).flatMap((g) => g.ways.map((w) => w.name)).filter((x) => x !== 'App feedback')), 'Job details', 'Signing in']
  const guess = last === 'job' ? 'Job details' : last && waysFor(me.boss).some((g) => g.ways.some((w) => w.page === last)) ? (waysFor(me.boss).flatMap((g) => g.ways).find((w) => w.page === last)?.name ?? titleOf(last, me.boss)) : ''
  const [x, setX] = useState<{ kind: FeedbackKind; words: string; page: string }>({ kind, words: '', page: guess })
  const [pics, setPics] = useState<{ blob: Blob; url: string }[]>([])
  const [busy, setBusy] = useState(false)
  // let go of once this is put away
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const take = async (files: File[]) => {
    if (files.length > MOST - pics.length) say(`You can add up to ${MOST} photos.`, undefined, true)
    for (const f of files.slice(0, MOST - pics.length)) {
      const { full } = await shrink(f)
      const url = URL.createObjectURL(full)
      urls.current.push(url)
      setPics((was) => [...was, { blob: full, url }])
    }
  }
  const send = async () => {
    if (!x.words.trim() || busy) return
    setBusy(true)
    try {
      const gone = await sendFeedback({ kind: x.kind, words: x.words.trim(), place: placed(x.page), device: deviceNow(), trouble: theHost().trouble?.() ?? '' }, pics.map((p) => p.blob))
      close()
      changed()
      say(gone ? 'Feedback sent. Thank you.' : 'Feedback saved. It will be sent when there is a connection.', useNav.getState().at.page === 'feedback' ? undefined : { name: 'View', act: () => go('feedback') })
    } catch (e) {
      oops(e)
      setBusy(false)
    }
  }
  return (
    <Sheet title="Feedback on Certiphase" loses={!busy && (!!x.words.trim() || pics.length > 0)} foot={<Btn as="lead" big busy={busy} disabled={!x.words.trim()} onClick={() => void send()}>Send feedback</Btn>}>
      <div className="cp-field">
        <span className="cp-label">Type</span>
        <Seg label="Type" full value={x.kind} set={(kind) => setX({ ...x, kind })} options={ASKED.map((k) => [k, KINDS[k].name])} />
        <p className="cp-hint">{KINDS[x.kind].hint}</p>
      </div>
      <Area label={KINDS[x.kind].ask} rows={5} value={x.words} set={(words) => setX({ ...x, words: words.slice(0, 4000) })} autoFocus />
      <Choose label="Which page is it about?" value={x.page} set={(page) => setX({ ...x, page })} options={[['', 'The app in general'], ...pages.map((p): [string, string] => [p, p])]} />
      <Named label="Photos or screenshots" optional>
        {pics.length > 0 && (
          <div className="cp-shots">
            {pics.map((p, i) => (
              <div key={p.url} className="cp-shot">
                <img src={p.url} alt={`Photo ${i + 1}`} />
                <button type="button" className="cp-shot-off" aria-label={`Remove photo ${i + 1}`} title="Remove" onClick={() => setPics(pics.filter((y) => y !== p))}><X size={16} /></button>
              </div>
            ))}
          </div>
        )}
        {pics.length < MOST && (
          <div className="cp-btns">
            <FileBtn take={take} camera one><Camera size={17} />Take photo</FileBtn>
            <FileBtn take={take}><ImagePlus size={17} />Add photos</FileBtn>
          </div>
        )}
      </Named>
      <p className="cp-hint">{me.boss ? (theHost().feedback ? 'This is kept with the feedback on Certiphase. For EProject, use Feedback there.' : 'This is kept with the feedback from your employees.') : 'Your name, this page and the type of device are sent with it. Only the creator can see it.'}</p>
    </Sheet>
  )
}

/** One of them: all of it, where it has got to, and what has been said since. */
function OneFeedback({ x: first }: { x: Feedback }) {
  const me = useMe()
  const [x, setX] = useState(first)
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState('')
  const { feedback } = theHost().backend
  useEffect(() => {
    if (isNew(first, me.boss)) void feedback.seen(first.id).then(changed, () => {})
  }, [])
  const doing = async (what: string, act: () => Promise<unknown>, done: string, after: (was: Feedback) => Feedback) => {
    setBusy(what)
    try {
      await act()
      setX(after)
      setWords('')
      say(done)
      changed()
    } catch (e) {
      oops(e)
    }
    setBusy('')
  }
  const mark = (step: Step) => void (step !== x.status && doing('mark', () => feedback.mark(x.id, step), `Marked as ${STEPS[step].name.toLowerCase()}`, (was) => ({ ...was, status: step })))
  const reply = () => void doing('say', () => feedback.say(x.id, words.trim()), 'Reply sent', (was) => ({ ...was, talk: [...was.talk, { by: me.boss ? 'creator' : 'them', at: new Date().toISOString(), words: words.trim() }] }))
  const remove = () =>
    sure({
      title: 'Delete this feedback?',
      children: me.boss && x.user_id !== me.id ? 'It is deleted for the employee as well, with any replies. To keep a record, mark it as completed instead.' : 'It is deleted with any replies.',
      yes: 'Delete',
      as: 'stop',
      act: () => void feedback.remove(x).then(() => (close(), changed(), say('Feedback deleted')), oops),
    })
  return (
    <Sheet title={KINDS[x.kind].name} loses={!!words.trim()} more={<State of={x.status} />} foot={<Btn as="lead" big busy={busy === 'say'} disabled={!words.trim()} onClick={reply}>Send reply</Btn>}>
      <div>
        <p className="cp-2 cp-sm"><Name who={x.user_id} /> · {[pageOf(x.place), ago(x.made_at)].filter(Boolean).join(' · ')}</p>
        <p className="cp-words" style={{ marginTop: 6 }}>{x.words}</p>
      </div>
      {x.pictures > 0 && <div className="cp-shots">{Array.from({ length: x.pictures }, (_, i) => <Picture key={i} id={x.id} n={i + 1} />)}</div>}
      {me.boss && (
        <div className="cp-field">
          <span className="cp-label">Status</span>
          <Seg label="Status" full value={x.status} set={mark} options={(Object.keys(STEPS) as Step[]).map((s) => [s, STEPS[s].name])} />
          {x.user_id !== me.id && <p className="cp-hint">The employee can see this and is notified when it changes.</p>}
        </div>
      )}
      {x.talk.map((t, i) => (
        <article key={i} className="cp-said">
          <div className="cp-row wrap" style={{ gap: '2px 8px' }}>
            <b className="cp-b">{(t.by === 'creator') === me.boss ? 'You' : t.by === 'creator' ? 'Creator' : <Name who={x.user_id} />}</b>
            <span className="cp-3 cp-sm">{ago(t.at)}</span>
          </div>
          <p className="cp-words">{t.words}</p>
        </article>
      ))}
      <Area label={x.talk.length || !me.boss ? 'Add a reply' : 'Reply'} rows={3} value={words} set={(v) => setWords(v.slice(0, 4000))} />
      {me.boss && (x.device || x.trouble) && (
        <details className="cp-sm cp-2">
          <summary>Technical details</summary>
          <p className="cp-words" style={{ marginTop: 6 }}>{[x.device, x.trouble].filter(Boolean).join('\n')}</p>
        </details>
      )}
      <Btn small as="plain" onClick={remove}><Trash2 size={15} />Delete feedback</Btn>
    </Sheet>
  )
}

/** One of the pictures with it, and all of it in a page of its own when it is pressed. */
function Picture({ id, n }: { id: string; n: number }) {
  const [url, setUrl] = useState<string | null>()
  useEffect(() => {
    let mine: string | undefined
    let on = true
    theHost().backend.feedback.picture(id, n).then(
      (b) => on && setUrl((mine = URL.createObjectURL(b))),
      () => on && setUrl(null),
    )
    return () => {
      on = false
      if (mine) URL.revokeObjectURL(mine)
    }
  }, [id, n])
  return (
    <button type="button" className="cp-shot" disabled={!url} aria-label={`View photo ${n}`} onClick={() => open(<Sheet wide title={`Photo ${n}`}><img src={url!} alt={`Photo ${n}`} style={{ display: 'block', maxWidth: '100%', margin: '0 auto' }} /></Sheet>)}>
      {url ? <img src={url} alt="" /> : url === null ? 'Not available' : ''}
    </button>
  )
}
