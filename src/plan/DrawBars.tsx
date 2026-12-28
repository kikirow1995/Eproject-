// The bar that goes with whatever is being drawn: what to tap next, how far it has got, and how to finish it, step back or
// leave off. The same bars serve the plan and the building in 3D.

import { openRingAt, cancelCable, leaveCable, ringToBoard, undoCableCorner } from '../model/placing'
import { nodeName } from '../elec/routes'
import { add, fromSite, snapV } from '../geom/geom'
import { faceAt } from '../model/faces'
import { GROUND_KIND, groundSize } from '../model/ground'
import { groupLetter } from '../model/lighting'
import { useStore } from '../model/store'
import type { Ground, Vec2 } from '../model/types'
import { NextWall } from './NextWall'
import { outlining, type Tools } from './tools'
import { TraceBar } from './Tracing'

const lengthOf = (pts: Vec2[]) => pts.reduce((n, q, i) => (i ? n + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0), 0)

/** Something being drawn corner by corner: what to do next, and once there are enough corners a way to finish it. */
function Corners({ say, enough, done = 'Finish', tour, onDone, pts, setPts }: { say: string; enough: boolean; done?: string; tour?: string; onDone: () => void; pts: Vec2[]; setPts: (q: Vec2[]) => void }) {
  return (
    <div className="float pick-bar draw-bar" role="status">
      <span>{say}</span>
      {enough && (
        <button className="btn primary sm" data-tour={tour} onClick={onDone}>
          {done}
        </button>
      )}
      <button className="btn sm" onClick={() => setPts(pts.slice(0, -1))}>
        Undo corner
      </button>
      <button className="btn sm ghost" onClick={() => setPts([])}>
        Cancel
      </button>
    </div>
  )
}

/** The cable being drawn. */
function CableBar({ t, flat }: { t: Tools; flat: boolean }) {
  const { p, ui, building, level, siteMode, onGrounds } = t
  const cd = ui.cableDraft
  if (!cd) return null
  const ring = openRingAt(p, cd.from)
  // the run has reached a wall: it can be looked at square-on, and the cable taken down or up it. In 3D it already can be.
  const tip = cd.pts.length ? t.tipOf() : undefined
  const w = tip && flat && !siteMode && !onGrounds ? faceAt(level, fromSite(building, tip), 0.2) : undefined
  // with nothing drawn since the last item there is no end to leave: that cable is in
  const all = !!cd.joined && !cd.pts.length
  return (
    <div className="float pick-bar draw-bar cable-bar" role="group" aria-label="The cable being drawn">
      <span>{cd.pts.length ? 'Tap on, or where it ends.' : cd.joined ? `Connected to ${nodeName(p, cd.from)}. To carry on from there, tap the next item.` : 'Tap each corner, or drag from the dot. Tap where it ends.'}</span>
      {ring && (
        <button className="btn primary sm" onClick={() => ringToBoard(ring)}>
          Back to the board
        </button>
      )}
      {w && (
        <button className="btn primary sm" onClick={() => useStore.getState().setUi({ face: 'wall', elev: w, selection: null })}>
          Look at this wall
        </button>
      )}
      {cd.pts.length > 0 && (
        <button className="btn sm" onClick={() => leaveCable()} title="Leave the run where it has got to. It stays on the drawing as a loose end, to carry on or to join to another.">
          <span className="long">Leave as a loose end</span>
          <span className="short">Loose end</span>
        </button>
      )}
      {cd.pts.length > 0 && (
        <button className="btn sm" onClick={undoCableCorner}>
          <span>
            Undo<span className="long"> corner</span>
          </span>
        </button>
      )}
      <button className={`btn sm ${all ? 'primary' : ''}`} onClick={cancelCable}>
        {all ? 'Done' : 'Cancel'}
      </button>
    </div>
  )
}

/** `flat`: over the plan, which can also be switched to looking at one wall, and shows the joists. */
export function DrawBars({ t, flat = false }: { t: Tools; flat?: boolean }) {
  const { p, ui, building, level, poly, roadPts, chainEnd } = t
  const { setUi } = useStore.getState()
  const plot = ui.tool === 'ground' ? GROUND_KIND[ui.groundKind ?? 'lawn'] : undefined
  const yard = (ui.roadKind ?? 'road') === 'parking'
  return (
    <>
      {ui.tool === 'connect' && !ui.pickWall && <CableBar t={t} flat={flat} />}
      {ui.pickWall && (
        <div className="float pick-bar" role="status">
          <span>Tap the wall you want to look at — on the side you want to see it from.</span>
          <button className="btn sm" onClick={() => setUi({ pickWall: false })}>
            Cancel
          </button>
        </div>
      )}
      {ui.pickGroup && (
        <div className="float pick-bar" role="status">
          <span>
            Tap the lights that switch <b>{groupLetter(p, ui.pickGroup)}</b> works. Tap another switch to make it two-way.
          </span>
          <button className="btn primary sm" onClick={() => setUi({ pickGroup: undefined })}>
            Done
          </button>
        </div>
      )}
      {flat && ui.layers.structure && !t.siteMode && !t.voidView && !ui.pickGroup && !ui.pickWall && ui.tool === 'select' && (
        <div className="float joist-bar" role="group" aria-label="Which joists to show">
          <span className="tiny muted">Joists</span>
          <button className={`chip ${ui.joistSide === 'floor' ? 'on' : ''}`} onClick={() => setUi({ joistSide: 'floor' })}>
            Under this floor
          </button>
          <button className={`chip ${ui.joistSide === 'ceiling' ? 'on' : ''}`} onClick={() => setUi({ joistSide: 'ceiling' })}>
            Over this ceiling
          </button>
        </div>
      )}
      {plot && roadPts.length > 0 && (
        <Corners
          say={
            roadPts.length < (plot.line ? 2 : 3)
              ? plot.line
                ? 'Tap where it runs to next.'
                : `Tap each corner of the ${plot.label.toLowerCase()}.`
              : plot.line
                ? `${groundSize({ kind: plot.id, pts: roadPts } as Ground).toFixed(1)} m so far — tap on, or Finish.`
                : `${roadPts.length} corners — tap the first one again, or Finish.`
          }
          enough={roadPts.length >= (plot.line ? 2 : 3)}
          tour="garden-finish"
          onDone={t.finishGround}
          pts={roadPts}
          setPts={t.setRoadPts}
        />
      )}
      {ui.tool === 'road' && roadPts.length > 0 && (
        <Corners
          say={yard ? (roadPts.length < 3 ? 'Tap each corner of the yard or car park.' : `${roadPts.length} corners — tap the first one again, or Finish.`) : roadPts.length < 2 ? 'Tap where it goes next.' : `${lengthOf(roadPts).toFixed(0)} m so far — tap on, or Finish.`}
          enough={roadPts.length >= (yard ? 3 : 2)}
          onDone={t.finishRoad}
          pts={roadPts}
          setPts={t.setRoadPts}
        />
      )}
      {ui.tool === 'trace' && <TraceBar key={level.id} building={building} level={level} marks={t.marks} setMarks={t.setMarks} sizing={t.sizing} setSizing={t.setResize} />}
      {chainEnd && (
        <NextWall
          walls={poly.length - 1}
          text={t.nextLen}
          onText={t.setNextLen}
          turned={building.rotation}
          onGo={(by) => t.commitWall(chainEnd, snapV(add(chainEnd, by), 0.001), poly)}
          onFinish={() => t.setPoly([])}
          onBack={() => useStore.getState().undo()}
        />
      )}
      {outlining(ui.tool) && poly.length > 0 && (
        <Corners say={poly.length < 3 ? `Tap each corner of the ${ui.tool === 'area' ? 'area' : 'room'}.` : `${poly.length} corners — tap the first one again, or Finish.`} enough={poly.length >= 3} done={ui.tool === 'area' ? 'Finish area' : 'Finish room'} onDone={t.finishPoly} pts={poly} setPts={t.setPoly} />
      )}
    </>
  )
}
