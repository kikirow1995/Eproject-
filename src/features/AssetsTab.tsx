import { Armchair, CalendarPlus, Eye, FileSpreadsheet, FilePlus2, FileText, Footprints, Hash, LandPlot, MoreHorizontal, Package, Pencil, Plug, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { aboutThis, formForAsset } from '../certs/equipment'
import { nameAndNo } from '../certs/names'
import { testerHere } from '../certs/testers'
import { ToForm } from '../certs/ToForm'
import { deleteSelection, downloadText, safeName, saveCsv } from '../model/actions'
import { judgePat } from '../elec/pat'
import { addBeside, assetRows, assetWhere, byCode, byRoom, dueState, equipmentOf, furnitureOf, furnitureRows, lots, monthsOf, needsAttention, nextToTest, plateOf, putInRoom, removeTest, typeName, whichAre } from '../model/assets'
import { ASSET_CATEGORIES } from '../model/catalog'
import { assetDates } from '../model/dates'
import { count } from '../model/included'
import { onRegister } from '../model/library'
import { severalBuildings } from '../model/ops'
import { keepTest, patRecord, startPat, testWords, toTest, type PatDraft } from '../model/patround'
import { buildingCode, codeAssets, isLinked, staysOn, uncoded } from '../model/site'
import { readOnly, useProject, useStore, useUi } from '../model/store'
import type { Asset, Building, Elec, ID, Project } from '../model/types'
import { calendarFile } from '../platform/calendar'
import { whoIsHere } from '../platform/me'
import { roomForItem } from '../geom/geom'
import { Do, Heads, Some, Under } from '../ui/Arrange'
import { confirmDialog, Empty, Field, fmtDate, Modal, Num, Seg, Select, Text, Toggle } from '../ui/kit'
import { AssetFields, FromDrawing } from './AssetBits'
import { AssetBadge } from './AssetIcon'
import { roomNameOf } from './Diagram'
import { AssetFacts } from './InfoCard'
import { CircuitSelect } from './Inspector'
import { NotesOn } from './NoteBits'
import { toForm } from './onCert'
import { PatBoxes, PatMore } from './PatBoxes'
import { PatLine, PatRound } from './PatRound'
import { sure } from './patSure'
import { ThingRows, WalkRow } from './ThingRows'
import { CompanyStrip } from '../ui/Company'
import { UndoRedo } from '../ui/Undo'

const where = (p: Project, a: Asset) => assetWhere(p, a, roomNameOf(p, a))

/** The thing on the plan that an asset is: itself, or the wired item it is the record of. */
const targetOf = (a: Asset) => (a.pointId ? ({ t: 'point', id: a.pointId } as const) : a.boardId ? ({ t: 'board', id: a.boardId } as const) : ({ t: 'asset', id: a.id } as const))

function DueChip({ a }: { a: Asset }) {
  const d = dueState(a)
  if (d === 'none') return <span className="chip">No date</span>
  return <span className={`chip ${d === 'overdue' ? 'bad' : d === 'soon' ? 'warn' : 'ok'}`}>{d === 'overdue' ? 'Overdue' : 'Due'} {fmtDate(a.nextDue)}</span>
}

/** The room an asset is in, to be changed without going to the plan. One that is the record of something drawn is where that is drawn. */
function RoomPick({ a }: { a: Asset }) {
  const p = useProject()
  const l = p.buildings.find((b) => b.id === a.buildingId)?.levels.find((x) => x.id === a.levelId)
  const room = roomForItem(l, a)
  const levels = p.buildings.flatMap((b) => b.levels.filter((x) => x.rooms.length).map((x) => ({ b, l: x })))
  if (isLinked(a) || !levels.length) return <div className="small muted">Location: {where(p, a)}</div>
  return (
    <Field label="Where it is">
      <select
        value={room?.id ?? ''}
        onChange={(e) => {
          const to = levels.find((x) => x.l.rooms.some((r) => r.id === e.target.value))
          if (to) useStore.getState().mutate((d) => putInRoom(d, a.id, to.l.id, e.target.value))
        }}
      >
        {!room && <option value="">{where(p, a)}</option>}
        {levels.map((x) => (
          <optgroup key={x.l.id} label={[severalBuildings(p) || x.b.grounds ? x.b.name : '', x.b.grounds ? '' : x.l.name].filter(Boolean).join(' · ')}>
            {x.l.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </Field>
  )
}

/** `list`: the assets in the order the page has them, for the one to test next. */
function AssetModal({ id, list, onClose }: { id: ID; list: Asset[]; onClose: () => void }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const settings = useStore((s) => s.settings)
  const a = p.assets.find((x) => x.id === id)
  const [rec, setRec] = useState<PatDraft | null>(null)
  /** What is known of something that plugs in, which is kept with it and not with the test. */
  const [plate, setPlate] = useState<Elec>()
  /** The test as it was before anything was put in it. */
  const [start, setStart] = useState('')
  /** One that has just been added after another, and is still to be named. */
  const [added, setAdded] = useState<ID>()
  /** The test being put right, if it is not a new one. */
  const [fix, setFix] = useState<number>()
  /** Months until the next test, put in the next-due date when a pass is saved. */
  const [again, setAgain] = useState(12)
  if (!a) return null
  const { mutate, goTo, toastUndo, setUi } = useStore.getState()
  /** Something that plugs in has a class, a fuse and a lead, and is tested as such. */
  const plugs = toTest(a)
  const open = (x: Asset, as: PatDraft, months: number) => {
    const has = plateOf(p, x)
    setRec(as)
    setPlate(has)
    setStart(JSON.stringify([as, has]))
    setAgain(months)
  }
  /** Put the test being written away. */
  const shut = () => {
    setRec(null)
    setFix(undefined)
  }
  /** Start a test, whatever was being written or put right before it. */
  const begin = (q: Project, x: Asset, after?: PatDraft) => {
    const t = startPat(q, x, whoIsHere(settings)?.name, toTest(x) ? testerHere(settings, true) : '', after)
    setFix(undefined)
    open(x, toTest(x) ? t.rec : { ...t.rec, visual: true, irV: undefined }, t.months)
  }
  const next = rec && fix === undefined ? nextToTest(list, a, rec.date) : undefined
  /** What comes after saving it: the next one along or, once all of them are done, one more of them. */
  const onward = next ? 'next' : rec && fix === undefined && a.category === 'appliance' ? 'another' : undefined
  /** Save the test, and go on to the next one along or, where all of them are done, to one more in this room. */
  const save = async (on?: 'next' | 'another') => {
    if (!rec || (plugs && !(await sure(judgePat(rec, plate), rec.result)))) return
    const r = patRecord(a, rec, rec.result)
    let to = on === 'next' ? next?.id : undefined
    mutate((d) => {
      keepTest(d, id, r, again, plate, fix)
      if (on === 'another') to = addBeside(d, id)
    })
    const now = useStore.getState().project
    const then = now?.assets.find((x) => x.id === to)
    toastUndo(fix !== undefined ? 'Test corrected' : on === 'another' ? `${a.name} tested, and one more added` : `${a.name} tested`)
    if (!now || !then) return shut()
    setAdded(on === 'another' ? then.id : undefined)
    setUi({ assetId: then.id })
    begin(now, then, rec)
  }
  // gone to on the plan: this is done with, and is not to be found open again on coming back
  const leave = async () => {
    if (unsaved && !(await confirmDialog('Leave this test?', 'What you have put in has not been saved to the record yet.', 'Leave it', false))) return false
    onClose()
    return true
  }
  const go = async (walk?: boolean) => {
    if (await leave()) goTo(targetOf(a), walk)
  }
  const form = formForAsset(a)
  const linked = isLinked(a)
  const set = (fn: (x: Asset) => void, key?: string) =>
    mutate((d) => {
      const x = d.assets.find((q) => q.id === id)
      if (x) fn(x)
    }, key)
  // everything else here is saved as it is typed; a test is not until it is added
  const unsaved = !!rec && JSON.stringify([rec, plate]) !== start
  return (
    <Modal
      wide={!a.plain}
      dirty={unsaved}
      title={
        <span className="row">
          <AssetBadge a={a} size={16} />
          <span className="ellipsis">{a.name}</span>
          {!a.plain && <DueChip a={a} />}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          <button
            className="btn danger"
            data-edit
            onClick={async () => {
              if (linked && !staysOn(p, a)) {
                // put on the register by hand: it can be taken off it again, and leave what it is of where it is
                if (!(await confirmDialog('Take it off the register?', `Its record and test history go. The ${a.boardId ? 'board' : 'item'} stays on the plan, wired as it is. You can undo this.`, 'Take it off'))) return
                onClose()
                mutate((d) => void (d.assets = d.assets.filter((x) => x.id !== id)))
                toastUndo(`${a.name} taken off the register`)
                return
              }
              if (linked) {
                // the record of something wired: it goes when that goes
                if (!(await confirmDialog(a.boardId ? 'Delete the board itself?' : `Delete this ${typeName(a, p).toLowerCase()}?`, 'This record belongs to an item on the plan. Deleting it takes the item, and its wiring, off the plan too. You can undo this.'))) return
                onClose()
                void deleteSelection({ t: 'asset', id })
                return
              }
              if (!(await confirmDialog(a.plain ? 'Delete this piece of furniture?' : 'Delete this asset?', a.plain ? 'It goes off the plan as well. You can undo this.' : 'Its record and test history will be removed. You can undo this.'))) return
              onClose()
              void deleteSelection({ t: 'asset', id })
            }}
          >
            <Trash2 size={16} /> Delete
          </button>
          <span className="grow" />
          <button className="btn" onClick={() => void go()}>
            <Eye size={16} /> Show it on the plan
          </button>
          <button className="btn primary" onClick={() => void go(true)}>
            <Footprints size={16} /> Walk to it
          </button>
        </>
      }
    >
      <div className={a.plain ? '' : 'split'}>
        <div className="col gap12">
          {/* somebody who cannot change it has it to read, and not as a form */}
          {ro ? (
            <AssetFacts a={a} sheet={{ where: where(p, a), onGo: onClose }} />
          ) : (
            <>
              <AssetFields id={id} full naming={added === id} />
              {!linked && !a.plain && <CircuitSelect p={p} value={a.circuitId} onChange={(cid) => set((x) => void (x.circuitId = cid))} label="Supplied by" none="Not recorded" />}
              <RoomPick a={a} />
            </>
          )}
          <NotesOn on={{ t: 'asset', id }} />
        </div>
        {!a.plain && (
          <div className="col gap12">
            <div className="row between">
              <div className="section-title" style={{ margin: 0 }}>
                Inspection and test history
              </div>
              <button
                className="btn sm"
                data-edit
                onClick={() => begin(p, a)}
              >
                <Plus size={14} /> Add test
              </button>
            </div>
            {rec && (
              <div className="work">
                {plugs ? (
                  <>
                    <PatBoxes rec={rec} set={(x) => setRec({ ...rec, ...x })} plate={plate} setPlate={setPlate} />
                    <div className="pat-pick">
                      <span>Result</span>
                      <Seg
                        value={rec.result}
                        onChange={(v) => setRec({ ...rec, result: v })}
                        options={[
                          { value: 'pass', label: 'Pass' },
                          { value: 'fail', label: 'Fail' },
                        ]}
                      />
                    </div>
                    <PatMore rec={rec} set={(x) => setRec({ ...rec, ...x })} plate={plate} setPlate={setPlate} again={again} setAgain={setAgain} />
                  </>
                ) : (
                  <>
                    <div className="grid c2">
                      <Text label="Date" type="date" value={rec.date} onChange={(v) => setRec({ ...rec, date: v })} />
                      <Select
                        label="Class"
                        value={rec.cls}
                        onChange={(v) => setRec({ ...rec, cls: v })}
                        options={[
                          { value: 'I', label: 'Class I (earthed)' },
                          { value: 'II', label: 'Class II (double insulated)' },
                          { value: 'III', label: 'Class III (SELV)' },
                        ]}
                      />
                      <Num label="Earth continuity" unit="Ω" value={rec.earthOhm} dp={2} min={0} onChange={(v) => setRec({ ...rec, earthOhm: v })} />
                      <Num label="Insulation resistance" unit="MΩ" value={rec.irMOhm} dp={1} min={0} onChange={(v) => setRec({ ...rec, irMOhm: v })} />
                      <Text label="Tested by" value={rec.by} onChange={(v) => setRec({ ...rec, by: v })} />
                      <Select
                        label="Result"
                        value={rec.result}
                        onChange={(v) => setRec({ ...rec, result: v })}
                        options={[
                          { value: 'pass', label: 'Pass' },
                          { value: 'fail', label: 'Fail' },
                        ]}
                      />
                    </div>
                    {rec.result === 'pass' && (
                      <Select
                        label="Test again in"
                        value={again}
                        onChange={setAgain}
                        options={[
                          { value: 0, label: 'Leave the next-due date as it is' },
                          { value: 3, label: '3 months' },
                          { value: 6, label: '6 months' },
                          { value: 12, label: '1 year' },
                          { value: 24, label: '2 years' },
                          { value: 48, label: '4 years' },
                        ]}
                      />
                    )}
                    <Toggle label="Visual inspection satisfactory" checked={rec.visual !== false} onChange={(v) => setRec({ ...rec, visual: v })} />
                    <Text label="Note" value={rec.note} onChange={(v) => setRec({ ...rec, note: v })} />
                  </>
                )}
                {next && (
                  <div className="tiny muted ellipsis">
                    Next: {next.name} · {where(p, next)}
                  </div>
                )}
                <div className="row wrap" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={shut}>
                    Cancel
                  </button>
                  <span className="grow" />
                  <button className={`btn sm ${onward ? '' : 'primary'}`} onClick={() => void save()}>
                    Save test
                  </button>
                  {onward && (
                    <button className="btn sm primary" title={next ? undefined : 'Save it, and test one more in this room'} onClick={() => void save(onward)}>
                      {next ? 'Save, and next' : 'Save, and add another'}
                    </button>
                  )}
                </div>
              </div>
            )}
            {a.pat.length === 0 && !rec && <div className="muted small">{ro ? 'None recorded.' : 'No tests recorded yet. Add in-service inspection and test results here and they stay with the asset.'}</div>}
            {a.pat.map((r, i) => (
              <div key={i} className="card tight row" style={{ alignItems: 'flex-start' }}>
                <span className={`chip ${r.result === 'pass' ? 'ok' : 'bad'}`}>{r.result === 'pass' ? 'Pass' : 'Fail'}</span>
                <div className="grow small">
                  <b>{fmtDate(r.date)}</b> · Class {r.cls}
                  {r.by ? ` · ${r.by}` : ''}
                  <div className="muted">{testWords(r)}</div>
                </div>
                <button
                  className="icon-btn sm"
                  data-edit
                  aria-label={`Correct the test of ${fmtDate(r.date)}`}
                  title="Correct it"
                  onClick={() => {
                    const { was: _was, before: _before, months: _months, ...as } = r
                    open(a, as, monthsOf(a, i))
                    setFix(i)
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button className="icon-btn sm" data-edit aria-label="Remove test" onClick={() => (shut(), set((x) => removeTest(x, i)), toastUndo('Test removed'))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {form && <ToForm formId={form} of={id} onGo={leave} />}
          </div>
        )}
      </div>
    </Modal>
  )
}

/** What can be done with the whole register: not wanted often, so out of the way of the list. */
function MoreOfAssets({ onClose }: { onClose: () => void }) {
  const p = useProject()
  const ro = useStore(readOnly)
  const { mutate, toastUndo, setUi } = useStore.getState()
  const [kit, furniture] = [equipmentOf(p), furnitureOf(p)]
  const dates = assetDates(p)
  const pat = aboutThis(p, 'pat')
  const run = (fn: () => void) => () => {
    onClose()
    fn()
  }
  return (
    <Modal title="Assets" onClose={onClose}>
      <div className="do-list">
        {!ro && (kit.some(toTest) || p.buildings.some((b) => b.levels.some((l) => l.rooms.length))) && (
          <Do icon={<Plug size={18} />} small="Room by room, what is due first" onClick={run(() => setUi({ pat: 'round' }))}>
            PAT testing
          </Do>
        )}
        {!ro && (
          <Do icon={pat ? <FileText size={18} /> : <FilePlus2 size={18} />} small={pat ? nameAndNo(pat) : 'With every appliance here on it'} onClick={run(() => toForm('pat'))}>
            {pat ? 'Open the PAT certificate' : 'PAT certificate'}
          </Do>
        )}
        {dates.length > 0 && (
          <Do icon={<CalendarPlus size={18} />} small={`${count(dates.length, 'date')} your calendar will remind you of`} onClick={run(() => downloadText(calendarFile(dates), `${safeName(p.name)}-assets-due.ics`, 'text/calendar'))}>
            Due dates to your calendar
          </Do>
        )}
        {kit.length > 0 && (
          <Do icon={<FileSpreadsheet size={18} />} small={furniture.length ? 'The equipment, a line for each' : 'Everything here, a line for each'} onClick={run(() => saveCsv(assetRows(p, (a) => roomNameOf(p, a)), `${safeName(p.name)}-assets.csv`))}>
            Save as a spreadsheet
          </Do>
        )}
        {furniture.length > 0 && (
          <Do icon={<FileSpreadsheet size={18} />} small="Room by room, each with its number and its size" onClick={run(() => saveFurniture(p))}>
            The furniture as a spreadsheet
          </Do>
        )}
        {!ro && (
          <Do
            icon={<Hash size={18} />}
            small="Equipment, from 001 again in each building"
            onClick={run(async () => {
              if (!(await confirmDialog('Renumber the assets?', 'Every number the app gave is given again, counting from 001 within each building and type — useful after a building’s code has changed. Numbers you typed in yourself are left alone, and appliances and furniture keep the ones they have. You can undo this.', 'Renumber', false))) return
              mutate((d) => void codeAssets(d, true))
              toastUndo('Assets renumbered')
            })}
          >
            Number them again
          </Do>
        )}
      </div>
    </Modal>
  )
}

const saveFurniture = (p: Project) => void saveCsv(furnitureRows(p), `${safeName(p.name)}-furniture.csv`)

/** The furniture: on one line until it is asked for, then room by room with its numbers. Nothing about it is ever due. `open`: it is all there is, or some of it is being looked for. */
function Furniture({ list, open, every }: { list: readonly Asset[]; open: boolean; every: string }) {
  const p = useProject()
  const rooms = useMemo(() => byRoom(p, list).map((r) => ({ ...r, rows: lots(r.items) })), [p, list])
  if (!list.length) return null
  return (
    <Under label="Furniture" n={list.length} icon={<Armchair size={16} />} folded={!open}>
      <Heads groups={rooms} every={every}>
        {(r, folded) => (
          <Under key={r.id} label={[r.room, r.where].filter(Boolean).join(' · ')} n={r.items.length} folded={folded}>
            <div className="card tight">
              <ThingRows list={r.items} Row={WalkRow} />
            </div>
          </Under>
        )}
      </Heads>
    </Under>
  )
}

/** The register or, with a tester in hand, the way round the appliances on it. */
export function AssetsTab() {
  const p = useProject()
  const ro = useStore(readOnly)
  const { pat, assetId } = useUi()
  const { setUi } = useStore.getState()
  if (!pat || ro || !p.assets.some(toTest)) return <Register />
  return (
    <>
      <PatRound />
      {assetId && <AssetModal id={assetId} list={[]} onClose={() => setUi({ assetId: undefined })} />}
    </>
  )
}

function Register() {
  const p = useProject()
  const ro = useStore(readOnly)
  const ui = useUi()
  const { setUi, goTo, toast, mutate } = useStore.getState()
  const [q, setQ] = useState('')
  const [more, setMore] = useState(false)
  const [cat, setCat] = useState<string>('all')
  const [due, setDue] = useState<'all' | 'attention'>('all')
  const site = p.kind === 'site'
  // on a site the register is kept building by building
  const byBuilding = site || severalBuildings(p)
  const bld = byBuilding && ui.assetBuilding && p.buildings.some((b) => b.id === ui.assetBuilding) ? ui.assetBuilding : undefined
  const { kit, furniture } = useMemo(() => {
    const here = whichAre(
      p.assets.filter((a) => !bld || a.buildingId === bld),
      q,
      (a) => [a.name, a.make, a.model, a.serial, typeName(a, p), where(p, a)].join(' '),
    )
    return { kit: here.filter(onRegister), furniture: here.filter((a) => !onRegister(a)) }
  }, [p, q, bld])
  const list = useMemo(() => {
    const order = new Map(p.buildings.map((b, i) => [b.id, i]))
    return kit
      .filter((a) => cat === 'all' || a.category === cat)
      .filter((a) => due === 'all' || needsAttention(a))
      .sort((a, b) => (byBuilding ? (order.get(a.buildingId) ?? 99) - (order.get(b.buildingId) ?? 99) || byCode(a.tag, b.tag) : (a.nextDue || '9999').localeCompare(b.nextDue || '9999')))
  }, [p.buildings, kit, cat, due, byBuilding])
  const all = useMemo(() => equipmentOf(p), [p])
  const inScope = bld ? all.filter((a) => a.buildingId === bld) : all
  const attention = inScope.filter((a) => needsAttention(a)).length
  const cats = ASSET_CATEGORIES.filter((c) => inScope.some((a) => a.category === c.id))
  const toNumber = useMemo(() => uncoded(p).length, [p])
  const place = () => {
    const b = p.buildings.find((x) => x.id === bld)
    useStore.getState().jump({ tab: 'model', mode: '2d', tool: 'asset', ...(b ? { buildingId: b.id, levelId: b.levels[0].id } : {}) })
    toast(b ? `Tap the plan where the asset is — it will be numbered for ${b.name}` : 'Tap the plan where the asset is')
  }
  const groups: { b?: Building; items: Asset[] }[] = byBuilding ? p.buildings.map((b) => ({ b, items: list.filter((a) => a.buildingId === b.id) })).filter((g) => g.items.length) : [{ items: list }]
  // as they are on the page, one building after another
  const inTurn = groups.flatMap((g) => g.items)
  const card = (a: Asset) => {
    const c = p.circuits.find((x) => x.id === a.circuitId)
    const known = [[a.make, a.model].filter(Boolean).join(' '), c && `Supplied by ${c.name}`].filter(Boolean).join(' · ')
    return (
      <div key={a.id} className="card click col gap4" onClick={() => setUi({ assetId: a.id })} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && setUi({ assetId: a.id })}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <AssetBadge a={a} />
          <div className="grow">
            <div className="bold two-lines">{a.name}</div>
            <div className="tiny muted">
              <span className="code-chip">{a.tag || 'No number'}</span> {typeName(a, p) === a.name ? '' : typeName(a, p)}
            </div>
          </div>
          <button
            className="icon-btn sm"
            title="Walk to it in 3D"
            aria-label="Walk to it in 3D"
            onClick={(e) => {
              e.stopPropagation()
              goTo(targetOf(a), true)
            }}
          >
            <Footprints size={16} />
          </button>
        </div>
        <div className="small muted two-lines">{where(p, a)}</div>
        {known && <div className="small two-lines">{known}</div>}
        <div className="row wrap" style={{ gap: 5, marginTop: 2 }}>
          <DueChip a={a} />
          {a.condition !== 'good' && <span className={`chip ${a.condition === 'fair' ? 'warn' : 'bad'}`}>{a.condition}</span>}
          {a.pat[0] && <span className={`chip ${a.pat[0].result === 'pass' ? 'ok' : 'bad'}`}>Test {a.pat[0].result}</span>}
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="topbar">
        <div className="title" style={{ flex: '0 0 auto' }}>
          Assets
        </div>
        <div className="grow" style={{ position: 'relative', maxWidth: 360 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--faint)' }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search by name, number, type…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search assets" />
        </div>
        <span className="grow desk-only" />
        <UndoRedo />
        {p.assets.length > 0 && (
          <button className="icon-btn" title="More: PAT testing and its certificate, due dates to your calendar, spreadsheets, numbering" aria-label="More for the assets" onClick={() => setMore(true)}>
            <MoreHorizontal size={18} />
          </button>
        )}
        <button className="btn primary" data-edit aria-label="Add an asset" onClick={place}>
          <Plus size={16} /> <span className="desk-only">Asset</span>
        </button>
      </div>
      <div className="page">
        <div className="page-inner col gap12">
          <CompanyStrip phone />
          {byBuilding && (
            <div className="row bld-tabs" role="tablist" aria-label="Building">
              <button className={`bld-tab ${!bld ? 'on' : ''}`} role="tab" aria-selected={!bld} onClick={() => setUi({ assetBuilding: undefined })}>
                <b>All buildings</b>
                <span className="tiny muted">{count(all.length, 'asset')}</span>
              </button>
              {p.buildings.map((b) => {
                const n = all.filter((a) => a.buildingId === b.id).length
                // the garden is there once there is something in it
                if (b.grounds && !n && bld !== b.id) return null
                const att = all.filter((a) => a.buildingId === b.id && needsAttention(a)).length
                return (
                  <button key={b.id} className={`bld-tab ${bld === b.id ? 'on' : ''}`} role="tab" aria-selected={bld === b.id} onClick={() => setUi({ assetBuilding: b.id })}>
                    <span className="row" style={{ gap: 6 }}>
                      <span className="code-chip">{buildingCode(p, b)}</span>
                      <b className="ellipsis">{b.name}</b>
                    </span>
                    <span className="tiny muted">
                      {count(n, 'asset')}
                      {att ? <span className="warn-text"> · {att} to see to</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          <FromDrawing />
          <PatLine />
          {all.length === 0 && furniture.length > 0 ? null : all.length === 0 ? (
            <div className="card">
              <Empty
                icon={<Package size={26} />}
                title="No assets yet"
                text={
                  site
                    ? 'Every board and feeder pillar, and every lighting column, charge post and gate you wire, is put on the register for you — numbered under its own building’s code. Place anything else (fire panels, plant, draw pits) on the plan.'
                    : 'Boilers, fire panels, EV chargers, plant — place each one on the plan so anyone can find it, see what supplies it and when it is next due. Anything that plugs in is here by itself once you put it in from Furniture.'
                }
              >
                <button className="btn primary" data-edit onClick={place}>
                  Place an asset
                </button>
              </Empty>
            </div>
          ) : (
            <>
              <div className="chip-row" role="group" aria-label="Which assets to show">
                <button className={`find-chip ${cat === 'all' && due === 'all' ? 'on' : ''}`} aria-pressed={cat === 'all' && due === 'all'} onClick={() => (setCat('all'), setDue('all'))}>
                  All <b>{inScope.length}</b>
                </button>
                {(attention > 0 || due === 'attention') && (
                  <button className={`find-chip ${due === 'attention' ? 'on' : ''}`} aria-pressed={due === 'attention'} onClick={() => setDue(due === 'attention' ? 'all' : 'attention')}>
                    Needs attention <b>{attention}</b>
                  </button>
                )}
                {cats.length > 1 &&
                  cats.map((c) => (
                    <button key={c.id} className={`find-chip ${cat === c.id ? 'on' : ''}`} aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? 'all' : c.id)}>
                      <span className="dot" style={{ background: c.color }} /> {c.label} <b>{inScope.filter((a) => a.category === c.id).length}</b>
                    </button>
                  ))}
              </div>
              {cat === 'appliance' && <ToForm formId="pat" />}
              <Some rows={inTurn} every={`${q}:${cat}:${due}:${bld}`}>
                {(some) => {
                  // a register of hundreds goes on over the buildings: each has the ones of its own that are on the page
                  let left = some.length
                  return groups.map((g) => {
                    const here = g.items.slice(0, left)
                    left -= here.length
                    return here.length === 0 ? null : (
                      <div key={g.b?.id ?? 'all'} className="col gap8">
                        {g.b && !bld && (
                          <div className="row bld-head">
                            {g.b.grounds ? <LandPlot size={16} /> : null}
                            <span className="code-chip">{buildingCode(p, g.b)}</span>
                            <h3 className="grow ellipsis">{g.b.name}</h3>
                            <span className="tiny muted">
                              {g.items.length} asset{g.items.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        )}
                        <div className="grid cards">{here.map(card)}</div>
                      </div>
                    )
                  })
                }}
              </Some>
              {list.length === 0 && (!furniture.length || due !== 'all' || cat !== 'all') && <div className="muted small">No assets match.</div>}
            </>
          )}
          {toNumber > 0 && (
            <button
              className="btn sm primary"
              style={{ alignSelf: 'flex-start' }}
              data-edit
              title="Each gets a number of its own, made of its building, what it is and how many there are: B01-DB-001"
              onClick={() => {
                mutate((d) => void codeAssets(d))
                useStore.getState().toastUndo(`${count(toNumber, 'asset')} numbered by building and type`)
              }}
            >
              <Hash size={14} /> Give {count(toNumber, 'asset')} a number
            </button>
          )}
          {cat === 'all' && due === 'all' && <Furniture list={furniture} open={!!q.trim() || (ro && !all.length)} every={`${q}:${bld}`} />}
        </div>
      </div>
      {more && <MoreOfAssets onClose={() => setMore(false)} />}
      {ui.assetId && <AssetModal id={ui.assetId} list={inTurn} onClose={() => setUi({ assetId: undefined })} />}
    </>
  )
}
