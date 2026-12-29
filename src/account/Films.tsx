// The creator's own films about the app, one for each sort of person it is for. They can be played here, or sent to anybody:
// whoever is sent one opens a page with only the film on it (films/page.ts), and needs no account. Nobody else has this page.

import { Copy, Download, Play, RotateCcw, Send, Settings2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { openSettings } from '../features/jobs'
import { WhoBox } from '../features/Who'
import { SendWords } from '../features/Words'
import { BEST, called, type Film, filmFile, FILMS, howLong } from '../films/films'
import { useStore } from '../model/store'
import type { Party } from '../model/types'
import { canSend, sendFile } from '../platform/send'
import { Logo } from '../ui/Company'
import { copyWords } from '../ui/copy'
import { Empty, Modal, Toggle } from '../ui/kit'
import { tryTo } from './Account'
import { db, here } from './api'
import { whatCan } from './boardPhoto'
import './films.css'
import { openPeople } from './people'
import { signedBy, useAccount } from './state'

/** The title, with the part to pick out picked out. */
const Title = ({ f }: { f: Film }) => <>{f.title.split('*').map((x, i) => (i % 2 ? <em key={i}>{x}</em> : x))}</>

export default function FilmsScreen() {
  const [playing, setPlaying] = useState<Film>()
  const [sending, setSending] = useState<Film>()
  return (
    <>
      <div className="topbar">
        <div className="title">Films</div>
      </div>
      <div className="page">
        <div className="page-inner col gap16">
          <p className="muted">A short film for each sort of customer. Play them yourself, or send them to anybody: they need no account to watch.</p>
          <div className="films" data-tour="films">
            {FILMS.map((f) => (
              <article key={f.id} className="card film-card" data-film={f.id}>
                <button className="film-face" onClick={() => setPlaying(f)} aria-label={`Play “${called(f)}”`}>
                  <img src={filmFile(f.id, 'poster.jpg')} alt="" width={1600} height={900} loading="lazy" />
                  <i>
                    <Play size={26} fill="currentColor" />
                  </i>
                  <span>{howLong(f)}</span>
                </button>
                <div className="grow">
                  <div className="film-who">{f.who}</div>
                  <h3>
                    <Title f={f} />
                  </h3>
                  <p className="small muted">{f.about}</p>
                </div>
                <button className="btn primary" onClick={() => setSending(f)}>
                  <Send size={16} /> Send it…
                </button>
              </article>
            ))}
          </div>
          <UnderThem />
        </div>
      </div>
      {playing && (
        <Player
          f={playing}
          onClose={() => setPlaying(undefined)}
          onSend={() => {
            setSending(playing)
            setPlaying(undefined)
          }}
        />
      )}
      {sending && <SendFilm f={sending} onClose={() => setSending(undefined)} />}
    </>
  )
}

/** The clearer one, unless this phone or computer says it can't play it. */
const clearest = () => (document.createElement('video').canPlayType(BEST) ? 'best.mp4' : 'film.mp4')

function Player({ f, onSend, onClose }: { f: Film; onSend: () => void; onClose: () => void }) {
  // when the clearer one fails, the one that anything can play; and when that does too, nothing
  const [file, setFile] = useState<'best.mp4' | 'film.mp4' | undefined>(clearest)
  const film = useRef<HTMLVideoElement>(null)
  // An iPhone plays sound only for a press, and only while that press is still being dealt with: told to here, it needs no second one
  useLayoutEffect(() => void film.current?.play().catch(() => undefined), [file])
  return (
    <Modal
      title={called(f)}
      wide
      className="film-show"
      onClose={onClose}
      footer={
        <>
          <span className="grow" />
          <button className="btn primary" onClick={onSend}>
            <Send size={16} /> Send it…
          </button>
        </>
      }
    >
      {!file ? (
        <Empty icon={<Play size={26} />} title="It could not be played just now" text="The films are not kept on this device, so they need a signal.">
          <button className="btn" onClick={() => setFile(clearest)}>
            <RotateCcw size={16} /> Try again
          </button>
        </Empty>
      ) : (
        <video ref={film} controls playsInline poster={filmFile(f.id, 'poster.jpg')} src={filmFile(f.id, file)} aria-label={called(f)} onError={() => setFile(file === 'best.mp4' ? 'film.mp4' : undefined)}>
          <track kind="captions" src={filmFile(f.id, 'captions.vtt')} srcLang="en-GB" label="English" />
        </video>
      )}
    </Modal>
  )
}

const hello = (name: string) => (name.trim() ? `Hello ${name.trim()},` : 'Hello,')

function SendFilm({ f, onClose }: { f: Film; onClose: () => void }) {
  const me = useAccount((s) => s.me)
  const link = new URL(filmFile(f.id, ''), here()).href
  const [to, setTo] = useState<Party>({ name: '', address: '', postcode: '', phone: '', email: '' })
  const [text, setText] = useState(() => [hello(''), f.words, link, signedBy(me)].filter(Boolean).join('\n\n'))
  // the greeting follows the name, and the rest stays as they have written it
  const toWho = (v: Party) => {
    const was = hello(to.name)
    setText((t) => (t.startsWith(was) ? hello(v.name) + t.slice(was.length) : t))
    setTo(v)
  }
  return (
    <Modal title={<>Send “{called(f)}”</>} onClose={onClose}>
      <div className="col gap12" data-tour="send-film">
        {f.id === 'trade' && <NotForThem onGo={onClose} />}
        <WhoBox label="Who is it for? (you can leave this empty)" value={to} onChange={toWho} folded noAddress engineers />
        <SendWords text={text} onText={setText} phone={to.phone} email={to.email} subject={`${called(f)}: a short film`} onSent={() => {}} anyone>
          <div className="row wrap gap8 film-ways">
            <button className="btn sm" onClick={() => void copyWords(link)}>
              <Copy size={15} /> Copy only the link
            </button>
            <TheFilm f={f} />
          </div>
        </SendWords>
      </div>
    </Modal>
  )
}

/** The film itself and not a link to it, for a message that it plays in. A phone only lets it be passed on from a press, and so there is one press to fetch it and one to send it. */
function TheFilm({ f }: { f: Film }) {
  const [got, setGot] = useState<Blob | number>()
  const stop = useRef(new AbortController())
  const name = `${called(f)}.mp4`
  useEffect(() => {
    const c = (stop.current = new AbortController())
    return () => c.abort()
  }, [])
  if (!canSend('video/mp4', name))
    return (
      <a className="btn sm" href={filmFile(f.id, 'film.mp4')} download={name}>
        <Download size={15} /> Save the film itself
      </a>
    )
  const fetchIt = async () => {
    setGot(0)
    const r = await fetch(filmFile(f.id, 'film.mp4'), { signal: stop.current.signal })
    if (!r.ok || !r.body) throw new Error('The film could not be fetched. Try again when you have a signal.')
    const all = Number(r.headers.get('content-length')) || 16e6
    const parts: BlobPart[] = []
    let n = 0
    for (const from = r.body.getReader(); ; ) {
      const { done, value } = await from.read()
      if (done) break
      parts.push(value)
      n += value.length
      setGot(Math.min(0.99, n / all))
    }
    setGot(new Blob(parts, { type: 'video/mp4' }))
  }
  if (got instanceof Blob)
    return (
      <button className="btn sm primary" onClick={() => void sendFile(got, name, called(f))}>
        <Send size={15} /> Send the film itself
      </button>
    )
  return (
    <button className="btn sm" disabled={got !== undefined} onClick={() => void tryTo(fetchIt).then((ok) => !ok && !stop.current.signal.aborted && setGot(undefined))}>
      <Download size={15} /> {got === undefined ? 'Send the film itself…' : `Getting it ready… ${Math.round(got * 100)}%`}
    </button>
  )
}

/** The one for engineers shows a board being read from a photo, which other companies have only once the creator lets them. */
function NotForThem({ onGo }: { onGo: () => void }) {
  const [not, setNot] = useState('')
  useEffect(() => {
    let live = true
    void Promise.all([whatCan(), db.from('ai_settings').select('engineers').maybeSingle()])
      .then(([can, { data }]) => live && setNot(!can.on ? 'That is not switched on yet.' : data?.engineers ? '' : 'Other companies cannot do that until you let them.'))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!not) return null
  return (
    <div className="issue info">
      <span className="grow">This one shows circuits being filled in from a photo of the board. {not}</span>
      <button
        className="btn sm"
        onClick={() => {
          onGo()
          openPeople('prices')
        }}
      >
        See to it
      </button>
    </div>
  )
}

/** How to reach the company, under each film for whoever opens the link. Off until the creator says, as a link can be passed on to anybody. */
function UnderThem() {
  const co = useStore((s) => s.settings.company)
  const [on, setOn] = useState<boolean>()
  useEffect(() => {
    let live = true
    void db
      .from('film_card')
      .select('shown')
      .maybeSingle()
      .then(({ data }) => live && data && setOn(!!data.shown))
    return () => {
      live = false
    }
  }, [])
  if (on === undefined) return null
  const put = (shown: boolean) => {
    setOn(shown)
    void tryTo(async () => {
      const { error } = await db.from('film_card').update({ shown }).eq('one', true)
      if (error) throw error
    }).then((ok) => !ok && setOn(!shown))
  }
  const name = co.name.trim()
  const ways = [co.phone, co.email, co.website].map((x) => x.trim()).filter(Boolean)
  // said as it is on the page itself: a scheme with no number is nothing to go by
  const registered = co.scheme.trim() && co.registration.trim() ? `${co.scheme.trim()} ${co.registration.trim()}` : ''
  return (
    <div className="card col gap12" data-tour="film-card">
      <div>
        <h3>How to reach you</h3>
        <p className="small muted">Under each film, for whoever opens the link: your name, logo, registration, phone, email and website, and never your address. It can be seen by anybody the link is passed on to.</p>
      </div>
      {name ? (
        <>
          <Toggle label="Show it under the films" checked={on} onChange={put} />
          {on && (
            <div className="film-reach">
              {co.logo && <Logo src={co.logo} name={name} />}
              <div className="grow">
                <b className="two-lines">{name}</b>
                {registered && <div className="small muted">{registered}</div>}
                <div className="small muted">{ways.join(' · ') || 'No phone, email or website yet'}</div>
              </div>
              <button className="btn sm" onClick={() => openSettings('company')}>
                Change
              </button>
            </div>
          )}
        </>
      ) : (
        <button className="btn" onClick={() => openSettings('company')}>
          <Settings2 size={16} /> Fill in your company first
        </button>
      )}
    </div>
  )
}
