// What a customer would like, where they would like it. The panel for one of them, which is theirs to change until it has been
// sent and the electrician's to put on the drawing after that; and the line over the electrician's drawing that says there are some.

import { Check, ChevronRight, HandHelping, MapPin, MessageSquareText, Plus, Trash2, X } from 'lucide-react'
import { takeOffWish } from '../model/actions'
import { POINT_GROUPS, POINT_KINDS, pointKind } from '../model/catalog'
import { wishesOn } from '../model/placing'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { ID, Wish } from '../model/types'
import { OTHER, WISH_COLOR, WISH_GARDEN, WISH_KINDS, aboutOf, isMine, wishName, wishWhere, wishWords, wishesOf } from '../model/wishes'
import { KindIcon } from '../plan/symbols'
import { Field, Text } from '../ui/kit'
import { BIG_UP, Size } from '../ui/size'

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

export function WishPanel({ id }: { id: ID }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const of = useStore((s) => s.ui.wishFor)
  const w = p.wishes?.find((x) => x.id === id)
  if (!w) return null
  if (p.shared && isMine(p, w, of)) return <Theirs w={w} />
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
          <div className="small muted">You have sent this.</div>
          {__ACCOUNTS__ && w.ask && (
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => void import('../account/requests').then((m) => m.changeSent(w.ask!, w.id))}>
              Change what you sent
            </button>
          )}
        </>
      ) : (
        !ro && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn sm primary" onClick={() => wishesOn([id])} data-tour="wish-on">
              <Check size={15} /> {w.kind === OTHER ? 'Put it down as a thing to do' : 'Put it on the drawing'}
            </button>
            <button className="btn sm" onClick={() => takeOffWish(id)}>
              <X size={15} /> Leave it out
            </button>
          </div>
        )
      )}
    </>
  )
}

/** One that has not been sent, to be changed by whoever would like it. */
function Theirs({ w }: { w: Wish }) {
  const p = useProject()
  const outside = !!p.buildings.find((b) => b.id === w.buildingId)?.grounds
  const own = w.kind === OTHER
  const near = aboutOf(p, w)
  const likely = outside ? WISH_GARDEN : WISH_KINDS
  const set = (fn: (x: Wish) => void, key?: string) =>
    st().propose((d) => {
      const x = d.wishes?.find((q) => q.id === w.id)
      if (x) fn(x)
    }, key)
  const words = (
    <Text
      label={own ? (near ? `What about the ${near}?` : 'What would you like here?') : 'Anything to say about it'}
      area
      rows={own ? 3 : 2}
      placeholder={own ? 'e.g. Move this to the other side of the door' : 'e.g. Black, to match the others'}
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
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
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

/** Over an electrician's drawing: what has been asked for on it, to be gone through one by one or put on all together. */
export function WishBar() {
  const p = useProject()
  const ui = useUi()
  const list = wishesOf(p)
  if (!list.length) return null
  const at = ui.selection?.t === 'wish' ? list.findIndex((w) => w.id === ui.selection!.id) : -1
  return (
    <div className="only-bar wish-bar" role="status" data-tour="wish-bar">
      <HandHelping size={16} />
      <span className="grow ellipsis">{at < 0 ? `${list.length} thing${list.length === 1 ? '' : 's'} asked for` : `${list.length > 1 ? `${at + 1} of ${list.length}: ` : ''}${wishName(list[at])}`}</span>
      {(at < 0 || list.length > 1) && (
        <button className="btn sm" onClick={() => nextWish(list.map((w) => w.id))} data-tour="wish-next">
          {at < 0 ? 'Show me' : 'Next'} <ChevronRight size={14} />
        </button>
      )}
      {at < 0 && (
        <button className="btn sm primary" onClick={() => wishesOn(list.map((w) => w.id))}>
          {list.length > 1 ? 'Put them all on' : 'Put it on'}
        </button>
      )}
    </div>
  )
}
