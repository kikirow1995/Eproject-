// Work that is proposed, where it is to go: what a customer would like, or what an electrician is pricing. The things to choose
// from; the panel for one of them, to be changed by whoever put it there and put on the drawing by the electrician; and the
// line over the electrician's drawing that says there are some.

import { Check, ChevronRight, HandHelping, LayoutGrid, MapPin, MessageSquareText, Plus, ReceiptText, Trash2, X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { takeOffWish } from '../model/actions'
import { POINT_GROUPS, POINT_KINDS, kindName, pointKind } from '../model/catalog'
import { placeHint } from '../model/place'
import { dropBlankWish, wishesOn } from '../model/placing'
import { paperId } from '../model/papers'
import { changeWish, paperOf, unquoted } from '../model/quotefor'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { ID, Wish } from '../model/types'
import { OTHER, WISH_COLOR, WISH_GARDEN, WISH_KINDS, aboutOf, isMine, wishName, wishWhere, wishWords, wishesOf } from '../model/wishes'
import { KindIcon } from '../plan/symbols'
import { Field, Text } from '../ui/kit'
import { BIG_UP, Size } from '../ui/size'
import { quoteThem, seeQuote } from './showing'

const st = () => useStore.getState()

/** What one of them is, as a picture, in the colour they all have. */
export const WishIcon = ({ kind, size = 24 }: { kind: string; size?: number }) => (kind === OTHER ? <MessageSquareText size={size} strokeWidth={1.75} color={WISH_COLOR} style={{ flex: '0 0 auto', padding: 2 }} /> : <KindIcon kind={kind} color={WISH_COLOR} size={size} />)

/** Go to the next of them after this one, or to the first. */
export function nextWish(ids: readonly ID[]): void {
  const sel = st().ui.selection
  const at = sel?.t === 'wish' ? ids.indexOf(sel.id) : -1
  const id = ids[(at + 1) % ids.length]
  if (id) st().goTo({ t: 'wish', id })
}

/** One in their own words that was left with none in it goes, once it is left. */
export function useNoBlanks(): void {
  const held = useStore((s) => (s.ui.selection?.t === 'wish' ? s.ui.selection.id : undefined))
  const job = useStore((s) => s.project?.id)
  useEffect(() => {
    for (const w of st().project?.wishes ?? []) if (w.id !== held) dropBlankWish(w.id)
  }, [held, job])
}

/** The things people ask for most, and a way to say anything that is not among them. `says`: how things stand, in a few words. */
export function WishTray({ says }: { says: string }) {
  const p = useProject()
  const ui = useUi()
  const { setUi } = st()
  const outside = !!p.buildings.find((b) => b.id === ui.buildingId)?.grounds
  const onWall = ui.mode === '2d' && !outside && ui.face === 'wall'
  const usual = outside ? WISH_GARDEN : WISH_KINDS
  // one chosen from all of them is kept in sight at the front
  const list = [...(ui.placeKind !== OTHER && !usual.includes(ui.placeKind) ? [ui.placeKind] : []), ...usual].filter((k) => !onWall || pointKind(k).mount === 'wall')
  const own = ui.placeKind === OTHER
  const hold = (kind: string) => setUi({ placeKind: kind, placeH: undefined, selection: null })
  useEffect(() => {
    document.body.classList.add('tray-open')
    return () => document.body.classList.remove('tray-open')
  }, [])
  return (
    <div className="float tray wish-tray" role="toolbar" aria-label={p.shared ? 'What you would like' : 'What you propose'}>
      {ui.mode !== '2d' && <div className="tray-hint">{placeHint(ui.placeKind, true, outside)}</div>}
      <div
        className="tray-items"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        <button className={`tray-item ${own ? 'on' : ''}`} aria-pressed={own} onClick={() => hold(OTHER)} title="Anything at all, in your own words" data-tour="wish-own">
          <MessageSquareText size={24} style={{ margin: '3px 0' }} />
          Something else
        </button>
        <span className="tray-sep" />
        {list.map((k) => (
          <button key={k} className={`tray-item ${ui.placeKind === k ? 'on' : ''}`} aria-pressed={ui.placeKind === k} onClick={() => hold(k)} title={pointKind(k).label} data-kind={k}>
            <KindIcon kind={k} color={ui.placeKind === k ? WISH_COLOR : 'var(--text)'} size={30} />
            {kindName(k)}
          </button>
        ))}
        <div className="tray-all">
          <button className="tray-item" onClick={() => setUi({ panel: 'palette' })} title="Everything there is">
            <LayoutGrid size={24} style={{ margin: '3px 0' }} />
            All items
          </button>
        </div>
      </div>
      <div className="tray-foot">
        <div className="tray-status">{says}</div>
        <button className="btn sm" style={{ flex: '0 0 auto' }} onClick={() => setUi({ tool: 'select' })}>
          Done
        </button>
      </div>
    </div>
  )
}

/** The quote that one is on: where that has got to, and the way to it. */
function OnQuote({ id }: { id: ID }) {
  const q = paperOf(useProject(), id)
  if (!q) return null
  return (
    <button className="link small" style={{ alignSelf: 'flex-start', padding: '4px 0' }} onClick={() => seeQuote(paperId(q))}>
      <ReceiptText size={13} style={{ verticalAlign: -2 }} /> On quote {q.number}, {q.accepted ? 'accepted' : q.declined ? 'turned down' : q.sent ? 'sent' : 'not sent yet'}
    </button>
  )
}

const PutOn = ({ w }: { w: Wish }) => (
  <button className="btn sm primary" onClick={() => wishesOn([w.id])} data-tour="wish-on">
    <Check size={15} /> {w.kind === OTHER ? 'Put it down as a thing to do' : 'Put it on the drawing'}
  </button>
)

export function WishPanel({ id }: { id: ID }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const of = useStore((s) => s.ui.wishFor)
  const w = p.wishes?.find((x) => x.id === id)
  if (!w) return null
  if (isMine(p, w, of) && (p.shared || !ro))
    return (
      <Own w={w}>
        {!p.shared && <PutOn w={w} />}
      </Own>
    )
  const where = wishWhere(p, w)
  const about = aboutOf(p, w)
  const words = wishWords(w)
  return (
    <>
      {(where || about) && (
        <div className="small muted">
          <MapPin size={12} style={{ verticalAlign: -1 }} /> {[about && `About the ${about}`, where].filter(Boolean).join('. ')}
        </div>
      )}
      {words && (
        <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
          {words}
        </p>
      )}
      {p.shared ? (
        <>
          <div className="small muted">{[w.ask && 'You have sent this.', w.offer && `It is on quote ${w.offer.no}.`].filter(Boolean).join(' ')}</div>
          {__ACCOUNTS__ && w.ask && (
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => void import('../account/requests').then((m) => m.changeSent(w.ask!, w.id))}>
              Change what you sent
            </button>
          )}
        </>
      ) : (
        <>
          <OnQuote id={id} />
          {!ro && (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <PutOn w={w} />
              <button className="btn sm" onClick={() => takeOffWish(id)}>
                <X size={15} /> Leave it out
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}

/** One to be changed by whoever put it there: a customer who has not sent it yet, or an electrician. */
function Own({ w, children }: { w: Wish; children?: ReactNode }) {
  const p = useProject()
  const outside = !!p.buildings.find((b) => b.id === w.buildingId)?.grounds
  const own = w.kind === OTHER
  const near = aboutOf(p, w)
  const likely = outside ? WISH_GARDEN : WISH_KINDS
  const set = (fn: (x: Wish) => void, key?: string) =>
    st().propose((d) => changeWish(d, w.id, fn), key)
  const words = (
    <Text
      label={own ? (near ? `What about the ${near}?` : p.shared ? 'What would you like here?' : 'What is to be done here?') : 'Anything to say about it'}
      area
      rows={own ? 3 : 2}
      placeholder={own ? (p.shared || near ? 'e.g. Move this to the other side of the door' : 'e.g. New consumer unit') : 'e.g. Black, to match the others'}
      value={w.words ?? ''}
      onChange={(v) => set((x) => void (x.words = v.slice(0, 1000)), `ww${w.id}`)}
    />
  )
  return (
    <>
      {own && words}
      <div className={own || outside || pointKind(w.kind).mount !== 'wall' ? 'col' : 'grid c2'}>
        <Field label="What it is">
          <select
            value={w.kind}
            onChange={(e) =>
              set((x) => {
                const was = x.kind === OTHER ? undefined : pointKind(x.kind)
                x.kind = e.target.value
                const now = x.kind === OTHER ? undefined : pointKind(x.kind)
                // it goes at the usual height for what it is now, where it is put up the same way
                if (now && was && now.mount === was.mount && now.mount === 'wall' && x.h === was.h) x.h = now.h
              })
            }
          >
            <option value={OTHER}>Something else</option>
            <optgroup label="What people ask for">
              {likely.map((k) => (
                <option key={k} value={k}>
                  {pointKind(k).label}
                </option>
              ))}
            </optgroup>
            {POINT_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {POINT_KINDS.filter((q) => q.group === g && !likely.includes(q.id)).map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        {!own && !outside && pointKind(w.kind).mount === 'wall' && <Size label="How high" value={w.h} big={BIG_UP} min={0} onChange={(v, visit) => set((x) => void (x.h = v), `wh${w.id}:${visit}`)} />}
      </div>
      {!own && words}
      {!p.shared && <OnQuote id={w.id} />}
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {children}
        <button className="btn sm" onClick={() => st().setUi({ tool: 'wish', placeKind: w.kind, selection: null })}>
          <Plus size={15} /> Another
        </button>
        <button className="btn sm ghost danger" onClick={() => takeOffWish(w.id)}>
          <Trash2 size={15} /> Take it off
        </button>
      </div>
    </>
  )
}

/** Over a customer's build: what they are being quoted for, to be gone through one by one. `onQuote`: the way to the quote itself, where it is in an account of theirs. */
export function OfferBar({ onQuote }: { onQuote?: (o: { paper: ID; no: string }) => void }) {
  const p = useProject()
  const sel = useUi().selection
  // one quote after another
  const list = wishesOf(p).filter((w) => w.offer).sort((a, b) => a.offer!.no.localeCompare(b.offer!.no))
  if (!list.length) return null
  const now = sel?.t === 'wish' ? list.find((w) => w.id === sel.id) : undefined
  const of = (now ?? list[0]).offer!
  const nos = [...new Set(list.map((w) => w.offer!.no))]
  const those = list.filter((w) => w.offer!.no === of.no)
  const says = now
    ? `${nos.length > 1 ? `${of.no}, ` : ''}${those.length > 1 ? `${those.indexOf(now) + 1} of ${those.length}: ` : ''}${wishName(now)}`
    : `${nos.length > 1 ? `${nos.length} quotes` : `Quote ${of.no}`}: ${list.length} thing${list.length === 1 ? '' : 's'}`
  return (
    <div className="only-bar wish-bar" role="status" data-tour="offer-bar">
      <ReceiptText size={16} />
      <span className="grow ellipsis">{says}</span>
      {(!now || list.length > 1) && (
        <button className="btn sm" onClick={() => nextWish(list.map((w) => w.id))} data-tour="offer-next">
          {!now ? 'Show me' : 'Next'} <ChevronRight size={14} />
        </button>
      )}
      {onQuote && (now || nos.length === 1) && (
        <button className="btn sm" onClick={() => onQuote(of)} data-tour="offer-quote">
          See the quote
        </button>
      )}
    </div>
  )
}

/** Over an electrician's drawing: what is proposed there, to be gone through one by one, priced, or put on all together. */
export function WishBar() {
  const p = useProject()
  const ui = useUi()
  useNoBlanks()
  const list = wishesOf(p)
  if (!list.length) return null
  const asked = list.filter((w) => w.ask).length
  const own = list.length - asked
  const short = [asked && `${asked} asked for`, own && `${own} proposed`].filter(Boolean).join(', ')
  // what an electrician shows of their own is there to be priced; what is accepted, or was asked for, to be put on
  const toPrice = !!own && unquoted(p).length > 0
  const ready = !toPrice && list.some((w) => (w.ask && !paperOf(p, w.id)) || paperOf(p, w.id)?.accepted)
  const at = ui.selection?.t === 'wish' ? list.findIndex((w) => w.id === ui.selection!.id) : -1
  return (
    <div className="only-bar wish-bar" role="status" data-tour="wish-bar">
      <HandHelping size={16} />
      <span className="grow ellipsis">{at < 0 ? asked && own ? short : <><span className="phone-only">{short}</span><span className="desk-only">{list.length} thing{list.length === 1 ? '' : 's'} {own ? 'proposed' : 'asked for'}</span></> : `${list.length > 1 ? `${at + 1} of ${list.length}: ` : ''}${wishName(list[at])}`}</span>
      {(at < 0 || list.length > 1) && (
        <button className="btn sm" onClick={() => nextWish(list.map((w) => w.id))} data-tour="wish-next">
          {at < 0 ? 'Show me' : 'Next'} <ChevronRight size={14} />
        </button>
      )}
      {at < 0 && (
        <>
          <button className={`btn sm ${toPrice ? 'primary' : ''}`} onClick={quoteThem} title={unquoted(p).length ? 'Make a quote for this' : 'See the quote for this'} data-tour="wish-quote">
            Quote
          </button>
          <button className={`btn sm ${ready ? 'primary' : ''}`} onClick={() => wishesOn(list.map((w) => w.id))} title="Put it all on the drawing" data-tour="wish-all">
            <span className="phone-only">Put on</span>
            <span className="desk-only">{list.length > 1 ? 'Put them all on' : 'Put it on'}</span>
          </button>
        </>
      )}
    </div>
  )
}
