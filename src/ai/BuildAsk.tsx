// "Build a property": everything that is worth telling the AI before it starts, on one sheet. All of it can be left as it is, and
// it can be asked for in the chat in any other words just as well.

import { Camera, FileText, Images, PencilRuler, Tag } from 'lucide-react'
import { useState } from 'react'
import { sorry } from '../account/api'
import { startJob } from '../features/jobs'
import { splitAddress } from '../model/address'
import { noJob } from '../model/jobstart'
import { useStore } from '../model/store'
import { Modal, Seg, Text, Toggle } from '../ui/kit'
import { say } from './attach'
import { buildWords, type BuildWish, firstWish } from './buildWords'
import { Choose } from './Choose'
import { Pics } from './Pics'
import { SketchSheet } from './SketchSheet'
import { type Att, useAi } from './state'

export function BuildAsk({ onClose, onSend }: { onClose: () => void; onSend: () => void }) {
  const pics = useAi((s) => s.draft.pics)
  const typed = useAi((s) => s.draft.words)
  const job = useStore((s) => (s.project && !s.project.shared && !s.own && !s.project.from ? s.project : null))
  const drawn = !!job?.buildings.some((b) => b.levels.some((l) => l.rooms.length))
  const [v, setV] = useState<BuildWish>(() => ({ ...firstWish(), more: typed }))
  // one that is open with nothing on it yet is what it is for
  const [here, setHere] = useState(!!job && !drawn && job.only !== 'paper')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [at, setAt] = useState<number>()
  const [draw, setDraw] = useState<{ was?: Att }>()
  const [bad, setBad] = useState('')
  const [busy, setBusy] = useState(false)
  const put = (x: Partial<BuildWish>) => setV((w) => ({ ...w, ...x }))
  const added = (got: Att[]) => {
    const first = got.find((g) => !g.label)
    if (first) setAt(useAi.getState().draft.pics.findIndex((p) => p.key === first.key))
  }
  const blank = pics.filter((p) => !p.label).length
  const enough = pics.length > 0 || !!v.more.trim() || !!v.sizes.trim()
  const go = async () => {
    setBusy(true)
    setBad('')
    try {
      if (!here) {
        const a = splitAddress(address)
        const made = await startJob({ ...noJob('house'), name, address: a.address, postcode: a.postcode })
        if (!made) return setBad('The build could not be started. Try again.')
      }
      say(buildWords(v, { pics: pics.length, more: here && drawn }))
      onSend()
    } catch (e) {
      setBad(sorry(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Modal
        title="Build a property"
        onClose={onClose}
        className="ai-ask"
        footer={
          <>
            {!enough && <span className="tiny faint grow foot-say">Add a picture or a plan, or say what it is like.</span>}
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn primary" disabled={!enough || busy} onClick={() => void go()}>
              Build it
            </button>
          </>
        }
      >
        <div className="col gap20">
          <section className="col gap8">
            <h3>What it is like</h3>
            <p className="small muted">The more it can see, the closer it will be: each room from two corners, the outside, and a floor plan if there is one.</p>
            {pics.length > 0 && (
              <div className="ai-thumbs">
                {pics.map((p, i) => (
                  <button key={p.key} type="button" onClick={() => setAt(i)}>
                    <img src={p.thumb} alt="" />
                    <span className="ellipsis">{p.label || 'Say what it is'}</span>
                  </button>
                ))}
              </div>
            )}
            {blank > 0 && (
              <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAt(pics.findIndex((p) => !p.label))}>
                <Tag size={15} /> {blank > 1 ? (pics.length === blank ? 'Say what they are' : `Say what the other ${blank} are`) : pics.length > 1 ? 'Say what the last one is' : 'Say what it is'}
              </button>
            )}
            <div className="ai-tiles">
              <Choose icon={<Camera size={20} />} label="Take a photo" camera onFiles={added} />
              <Choose icon={<Images size={20} />} label="Photos" onFiles={added} />
              <Choose icon={<FileText size={20} />} label="Floor plan" as="plan" pdf onFiles={added} />
              <button type="button" className="ai-tile" onClick={() => setDraw({})}>
                <PencilRuler size={20} />
                <span>Draw a plan</span>
              </button>
            </div>
            <Text label="Anything else about it" value={v.more} onChange={(more) => put({ more })} area rows={3} placeholder="A 1930s semi with a kitchen extension at the back. The board is under the stairs. Leave the garage out" />
          </section>
          <section className="col gap8">
            <h3>What to put in</h3>
            <Seg<BuildWish['what']>
              value={v.what}
              onChange={(what) => put({ what })}
              options={[
                { value: 'wired', label: 'Everything, wired' },
                { value: 'items', label: 'Everything, not wired' },
                { value: 'none', label: 'Just the building' },
              ]}
            />
            {v.what !== 'none' && <Toggle label="Only what is in the pictures or what I have said" checked={v.only} onChange={(only) => put({ only })} />}
            <Toggle label="A roof on it" checked={v.roof} onChange={(roof) => put({ roof })} />
            <Toggle label="The garden and what is outside" checked={v.outside} onChange={(outside) => put({ outside })} />
            {v.what !== 'none' && <Toggle label="Equipment on the register, with makes and serial numbers" checked={v.register} onChange={(register) => put({ register })} />}
          </section>
          <section className="col gap8">
            <h3>Sizes</h3>
            <Seg<'yes' | 'no'>
              value={v.scale ? 'yes' : 'no'}
              onChange={(s) => put({ scale: s === 'yes' })}
              options={[
                { value: 'yes', label: 'To scale' },
                { value: 'no', label: 'Near enough' },
              ]}
            />
            <Text label="Any that you know" value={v.sizes} onChange={(sizes) => put({ sizes })} area rows={2} placeholder="The kitchen is 4.2 by 3.1 m. Ceilings are 2.4 m. The house is 6 m wide" />
            <p className="small muted">{v.scale ? 'One known size on each floor is enough to work the rest out from. What it has to judge by eye, it says.' : 'It is laid out right, with sizes that look about right.'}</p>
          </section>
          <section className="col gap8">
            <h3>Which build</h3>
            {job && (
              <Seg<'here' | 'new'>
                value={here ? 'here' : 'new'}
                onChange={(x) => setHere(x === 'here')}
                options={[
                  { value: 'new', label: 'A new one' },
                  { value: 'here', label: <span className="ellipsis">{job.name || 'This one'}</span> },
                ]}
              />
            )}
            {here ? (
              drawn && <p className="small muted">It is put beside what is drawn there already.</p>
            ) : (
              <div className="grid c2">
                <Text label="Name" value={name} onChange={setName} placeholder="You can leave this" />
                <Text label="Address" value={address} onChange={setAddress} placeholder="And this" />
              </div>
            )}
          </section>
          {bad && (
            <div className="issue fail" role="alert">
              {bad}
            </div>
          )}
        </div>
      </Modal>
      {at !== undefined && <Pics at={at} onClose={() => setAt(undefined)} onDraw={(was) => (setAt(undefined), setDraw({ was }))} />}
      {draw && <SketchSheet was={draw.was} onClose={() => setDraw(undefined)} />}
    </>
  )
}
