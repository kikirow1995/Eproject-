// The AI, played against the real account system running on this computer, with claude.mjs answering for Anthropic: who can use it, what
// it says and does, and what happens when somebody tries for more. What it costs them, and what the creator can switch off, are in tab.mjs.
// See ACCOUNTS.md for how to start it all.
//   node supabase/tests/ai.mjs
import { ANON, at, call, did, employee, everybody, fromClaude, is, kept, PHOTO, say, seen, session, sql, talk, tell, wait } from './talk.mjs'

const { boss, anna, carol, oz, state } = await everybody()

// ── who it is for ──
is('the creator has it, with everything to choose from, and pays nothing', await state(boss).then((s) => [s.on, s.may, s.pays, s.models.length, s.efforts.at(-1), s.why]), [true, true, false, 4, 'max', null])
is('so does an engineer in the creator’s own company, with what the creator lets them have', await state(oz).then((s) => [s.on, s.may, s.pays, s.models.length, s.efforts.at(-1)]), [true, true, false, 3, 'high'])
is('nobody else does, until the creator says', [await state(anna), await state(carol)], [{ on: true, may: false }, { on: true, may: false }])
is('and they cannot get round that', [(await talk(anna, say('hello'))).error, (await anna.ai({ do: 'file', data: PHOTO })).data.error, (await talk(carol, say('hello'))).status], ['The AI has not been switched on for you.', 'The AI has not been switched on for you.', 403])
is('only the creator can say who, or see what is said', [(await anna.get('ai_settings?select=fee')).rows, (await anna.set('ai_settings?one=eq.true', { engineers: true })).rows, (await carol.set('ai_settings?one=eq.true', { customers: true })).rows, (await oz.get('ai_settings?select=fee')).rows], [0, 0, 0, 0])
is('somebody who is not signed in is nobody', (await call('/functions/v1/chat', { method: 'POST', body: { do: 'state' } })).status, 401)

// ── a word with it ──
const one = await talk(boss, say('Is a 32 A ring all right in the kitchen?', { app: 'They are signed in as the creator.' }))
is('what is said comes back as it is said, and then whole', [one.status, !!one.cors, one.said.map((m) => m.who), one.live === one.said[1].words, one.last.t, one.last.why], [200, true, ['you', 'ai'], true, 'end', 'done'])
is('the app’s own part of it goes with it, and is not shown to them', [(await at(one.chat)).said[0], one.said[0].words], [['<app>\nThey are signed in as the creator.\n</app>', 'Is a 32 A ring all right in the kitchen?'], 'Is a 32 A ring all right in the kitchen?'])
is('it is the model and the effort that were chosen', (await at(one.chat)).agent.model, { id: 'claude-opus-5-6', effort: 'medium' })
is('it cannot run away with the money', (await at(one.chat)).budget.max_list_cost.amount, '2000')
is('it is there on another of their devices', [(await boss.get(`ai_chats?id=eq.${one.chat}&select=title,status,pence`)).data, (await boss.get(`ai_said?chat_id=eq.${one.chat}&select=who&order=id`)).data.map((x) => x.who)], [[{ title: 'Is a 32 A ring all right in the kitchen?', status: 'idle', pence: 0 }], ['you', 'ai']])
is('and nobody else’s', [(await oz.get('ai_chats?select=id')).rows, (await oz.get('ai_said?select=id')).rows, (await oz.ai({ do: 'delete', id: one.chat })).status, (await talk(oz, say('hello', { chat: one.chat }))).status, (await talk(oz, { do: 'listen', chat: one.chat })).status], [0, 0, 404, 404, 404])
is('what it cost the creator’s company is put down, and nothing is charged', sql(`select cents || ' ' || pence::int from ai_credit where chat_id='${one.chat}'`), '2 0')
is('they can call it something else, and change nothing else', [(await boss.set(`ai_chats?id=eq.${one.chat}&select=id`, { title: 'The kitchen ring' })).ok, (await boss.set(`ai_chats?id=eq.${one.chat}&select=id`, { pence: 0 })).ok, (await boss.add('ai_said?select=id', { chat_id: one.chat, who: 'ai', words: 'x' })).ok, (await boss.get(`ai_chats?select=session`)).ok], [true, false, false, false])
const more = await talk(boss, say('And in the utility?', { chat: one.chat }))
is('it goes on in the same place', [more.chat, more.last.why, (await at(one.chat)).said.length, (await at(one.chat)).budget.max_list_cost.amount], [one.chat, 'done', 2, '2002'])
is('paid for once each', sql(`select string_agg(cents::text, ' ' order by id) from ai_credit where chat_id='${one.chat}'`), '2 2')

// ── another model takes over ──
const swap = await talk(boss, say('What were you told?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))
const told = JSON.parse(swap.said[1].words)
is('it is told what has been said so far', [/Them: Is a 32 A ring all right in the kitchen\?/.test(told.words[0]), /You: You said/.test(told.words[0]), told.model, told.budget], [true, true, { id: 'claude-sonnet-5-6', effort: 'high' }, '2000'])
is('and what it was in before is not left at Anthropic', (await seen()).filter((s) => s.said?.flat().includes('Is a 32 A ring all right in the kitchen?')).length, 0)
is('what somebody may not have, they do not get: it is the nearest to it that they may', (await at((await talk(oz, say('hello', { model: 'claude-fable-5-2', effort: 'max' }))).chat)).agent.model, { id: 'claude-opus-5-6', effort: 'high' })

// ── it has the app do things ──
const two = await talk(boss, say('two things, please'))
is('it asks the app, and waits', [two.last.t, two.calls.map((c) => c.name), two.last.device, sql(`select status from ai_chats where id='${two.chat}'`)], ['calls', ['read_build', 'find'], 'phone', 'asking'])
const again = await talk(boss, { do: 'listen', chat: two.chat, after: 0 })
is('opened again, it is still asking for the same', [again.last.t, again.calls.map((c) => c.id), again.said.map((m) => m.who)], ['calls', two.calls.map((c) => c.id), ['you']])
const half = await talk(boss, did(two.chat, two.calls.slice(0, 1)), (e) => e.t === 'said')
is('half of it done', half.said.map((m) => [m.who, m.words, m.more.name]), [['did', 'Did read_build', 'read_build']])
const rest = await talk(boss, { do: 'listen', chat: two.chat, after: 1e9 })
is('only the other half is asked for', rest.calls?.map((c) => c.name), ['find'])
const [done, twice] = await Promise.all([talk(boss, did(two.chat, two.calls)), wait(150).then(() => talk(boss, did(two.chat, two.calls)))])
is('done, it goes on from there', [done.last.t, done.last.why, /price list/.test(done.said.find((m) => m.who === 'ai')?.words)], ['end', 'done', true])
is('told twice, it is done once', [twice.last.t, (await at(two.chat)).told.length, sql(`select count(*) from ai_said where chat_id='${two.chat}' and who='did'`), sql(`select count(*) from ai_said where chat_id='${two.chat}' and who='ai'`)], ['end', 2, '2', '1'])
is('whoever is listening is told all of it, once', [done, twice].map((x) => ['did', 'ai'].map((who) => x.said.filter((m) => m.who === who).length)), [[2, 1], [2, 1]])
is('nothing is waiting any more', (await talk(boss, did(two.chat, two.calls))).last.why, 'done')
const pics = await talk(boss, say('two things'))
await talk(boss, did(pics.chat, pics.calls, { pics: [PHOTO], wrong: true, text: 'It could not be done.' }))
is('a picture and a refusal get there too', (await at(pics.chat)).told.map((t) => [t.pictures, t.wrong, t.words]), [[1, true, 'It could not be done.'], [1, true, 'It could not be done.']])

// ── a copy of the app that has been open since before the last update ──
const has = async (chat) => {
  const names = (await at(chat)).agent.tools.map((t) => t.name)
  return ['read_job', 'job', 'read_build', 'builds', 'jobs'].filter((x) => names.includes(x))
}
const olden = await talk(boss, say('hello', { knows: undefined, app: 'They are on Home.' }))
is('it has the tools that it can do, by the names that it knows', [olden.last.why, await has(olden.chat)], ['done', ['read_job', 'job']])
is('Claude is told so, and how they come by the rest', [(await at(olden.chat)).said[0][0]].map((x) => [/^<app>\nThey are on Home\./.test(x), /before the last update/.test(x), /close the app and open it again/.test(x)]), [[true, true, true]])
is('it has them all once that is the new one', [(await talk(boss, say('again', { chat: olden.chat }))).last.why, await has(olden.chat), (await at(olden.chat)).said.at(-1).some((x) => /last update/.test(x))], ['done', ['read_build', 'builds', 'jobs'], false])
is('and goes by the older names again on the device that has not got it', [(await talk(boss, say('and again', { chat: olden.chat, knows: 1 }))).last.why, await has(olden.chat)], ['done', ['read_job', 'job']])

// ── it writes a lesson ──
const chart = await talk(boss, say('Write a lesson on the chart at a board'))
is('it sees which there are, and how one is written, before it writes one', chart.calls.map((c) => [c.name, c.input.do]), [['lesson', 'list'], ['lesson', 'rules'], ['lesson', 'rules']])
const lesson1 = await talk(boss, did(chart.chat, chart.calls))
is('it writes all of it down', lesson1.calls.map((c) => [c.name, c.input.do, c.input.slides.length > 5]), [['lesson', 'new', true]])
const lesson2 = await talk(boss, did(chart.chat, lesson1.calls, { wrong: true, text: 'Not kept yet. This is to be put right:\n- Slide 4: there is no Boiler spur in the Utility.' }))
const lesson3 = await talk(boss, did(chart.chat, lesson2.calls, { pics: [PHOTO, PHOTO] }))
const lesson4 = await talk(boss, did(chart.chat, lesson3.calls))
is('it puts right what it was told of, sees it, and sends it', [lesson2.calls.map((c) => [c.input.do, c.input.slides.length]), lesson3.calls.map((c) => c.input.do), (await at(chart.chat)).told.map((t) => [t.wrong, t.pictures]), lesson4.last.why], [[['change', 1]], ['send'], [[false, 0], [false, 0], [false, 0], [true, 0], [false, 2], [false, 0]], 'done'])

// ── it makes something for the library ──
const chair = await talk(boss, say('Make me a chair'))
is('it sees what there is, and asks how it is done, before it makes anything', chair.calls.map((c) => [c.name, c.input.do]), [['make', 'list'], ['make', 'rules']])
const first = await talk(boss, did(chair.chat, chair.calls))
is('it writes one down, all of it', first.calls.map((c) => [c.name, c.input.do, c.input.spec.parts.length > 5]), [['make', 'new', true]])
const better = await talk(boss, did(chair.chat, first.calls, { made: 'a-chair-1', pics: [PHOTO] }))
const ended = await talk(boss, did(chair.chat, better.calls, { made: '<img src=x>' }))
is('it sees what it made, puts it right, and says so', [(await at(chair.chat)).told.map((t) => t.pictures), better.calls.map((c) => c.input.do), ended.last.why], [[0, 0, 1, 0], ['change'], 'done'])
is('which one it was is kept with the line about it, for the chat to show, and nothing but which one', sql(`select string_agg(coalesce(more->>'made', '-'), ' ' order by id) from ai_said where chat_id='${chair.chat}' and who='did'`), '- - a-chair-1 -')

// ── a chat from before it could do something that it can do now ──
const tools = async (chat) => (await at(chat)).agent.tools.map((t) => t.name)
const all = await tools(one.chat)
await fromClaude(`older/${session(one.chat)}`)
// and nothing was written down then of which it was given
sql(`update ai_chats set tools = '' where id = '${one.chat}'`)
is('one like that has only what it was begun with', [all.includes('make'), await tools(one.chat)], [true, all.slice(0, 1)])
is('gone on with, it has what there is now, and is the same chat', [(await talk(boss, say('And now?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))).last.why, await tools(one.chat), (await at(one.chat)).said.length > 1], ['done', all, true])
await talk(boss, say('And again?', { chat: one.chat, model: 'claude-sonnet-5-6', effort: 'high' }))
is('that is done the once', (await at(one.chat)).given, 1)
const fresh = await talk(boss, say('hello'))
await talk(boss, say('hello again', { chat: fresh.chat }))
is('and one that was begun with all of it is left as it is', (await at(fresh.chat)).given, 0)

// ── on the company's own side of the app there are two more: one for the creator, and one for whoever works there ──
const sam = await employee(boss, 'sam')
const IN = { side: 'certiphase' }
const there = async (who) => (await who.ai({ do: 'state', ...IN })).data
is('the creator has it there, with everything to choose from, and is told which of the two it is', await there(boss).then((s) => [s.side, s.on, s.may, s.pays, s.models.length, s.off]), ['certiphase', true, true, false, 4, []])
is('nobody who works there has, until the creator says', [await there(sam), await there(oz)], [{ on: true, may: false, ...IN }, { on: true, may: false, ...IN }])
is('and they cannot get round that', [(await talk(sam, say('hello', IN))).error, (await sam.ai({ do: 'file', data: PHOTO, ...IN })).status], ['The AI has not been switched on for you.', 403])
is('it is for the creator to say', [(await sam.set('ai_settings?one=eq.true', { staff: true })).rows, (await boss.set('ai_settings?one=eq.true', { staff: true })).rows], [0, 1])
is('those who work there have it then, and never pay for it', await there(sam).then((s) => [s.side, s.on, s.may, s.pays, s.card, s.models, s.efforts.at(-1)]), ['certiphase', true, true, false, undefined, ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], 'high'])
is('nobody else has it with them: not even one of the creator’s own engineers, who has not been given Certiphase', [(await there(oz)).may, (await there(anna)).may, (await there(carol)).may], [false, false, false])
is('and it is not the one of EProject that they have', [(await state(sam)).may, (await talk(sam, say('hello'))).status >= 400], [false, true])
const day = await talk(boss, say('What is on today?', { ...IN, app: 'They are on Dashboard.' }))
is('it asks for what there is on that side', [day.last.t, day.calls.map((c) => [c.name, c.input.what])], ['calls', [['cp_read', 'today']]])
is('with everything that the creator can have done there, and nothing of the other side', await tools(day.chat).then((x) => [['cp_money', 'cp_client', 'cp_post', 'cp_job', 'cp_undo'].every((n) => x.includes(n)), x.filter((n) => !/^(cp_|work_out$)/.test(n))]), [true, []])
is('told what is there, it goes on', (await talk(boss, did(day.chat, day.calls))).last.why, 'done')
is('it is kept as one of that side’s', (await boss.get(`ai_chats?side=eq.certiphase&select=id,side`)).data, [{ id: day.chat, ...IN }])
is('and gone on with from the other it is still what it was', [(await talk(boss, say('And tomorrow?', { chat: day.chat }))).last.why, (await tools(day.chat)).includes('cp_read'), (await boss.get(`ai_chats?id=eq.${day.chat}&select=side`)).data[0].side], ['done', true, 'certiphase'])
const hers = await talk(sam, say('What is on today?', IN))
is('whoever works there has the other one, which can do what they can', await tools(hers.chat).then((x) => [x.includes('cp_hours'), ['cp_money', 'cp_client', 'cp_post'].filter((n) => x.includes(n))]), [true, []])
await talk(sam, did(hers.chat, hers.calls))
// whose company it is goes by the creator who has been here the longest, and another test can have left one
is('the creator pays for it', [sql(`select string_agg(distinct (firm_id = private.creators_firm())::text || ' ' || pence::int, ',') from ai_credit where chat_id='${hers.chat}'`), (await boss.rpc('ai_money')).data.month.find((x) => x.id === sam.id)?.certiphase > 0], ['true 0', true])
await boss.add('ai_people?select=id', { id: sam.id, off: ['team_hours', 'team_leave'], cp_open: { 'claude-haiku-5-5': ['low'] } })
is('what is switched off for one of them is off, and what is locked is locked', await there(sam).then((s) => [s.off, s.models, s.efforts]), [['team_hours', 'team_leave'], ['claude-haiku-5-5'], ['low']])
is('in what they had begun as well, whatever they ask for', [(await talk(sam, say('Put down my hours', { ...IN, chat: hers.chat }))).last.why, await tools(hers.chat).then((x) => ['cp_hours', 'cp_leave', 'cp_note'].filter((n) => x.includes(n))), (await at(hers.chat)).agent.model], ['done', ['cp_note'], { id: 'claude-haiku-5-5', effort: 'low' }])
is('a picture goes to it too', await sam.ai({ do: 'file', data: PHOTO, ...IN }).then((x) => [x.ok, !!x.data.id]), [true, true])
await boss.set(`ai_people?id=eq.${sam.id}`, { certiphase: false })
is('switched off for them, it is off at once', [(await there(sam)).may, (await talk(sam, say('hello', { ...IN, chat: hers.chat }))).status], [false, 403])
await boss.fn('people', { do: 'access', id: oz.id, certiphase: true })
is('one who is given Certiphase as well has both, each with its own', [await there(oz).then((s) => [s.side, s.may]), await state(oz).then((s) => [s.side, s.may])], [['certiphase', true], [undefined, true]])

// ── stopping, and leaving ──
const long = talk(boss, say('go on for ever'))
await wait(900)
const [left] = (await boss.get(`ai_chats?status=eq.working&select=id,status`)).data
is('while it is at it, nothing else can be said', (await talk(boss, say('and another thing', { chat: left.id }))).status, 409)
is('stopped, it stops', [(await boss.ai({ do: 'stop', id: left.id })).status, (await long).last.why, (await boss.get(`ai_chats?id=eq.${left.id}&select=status`)).data[0].status], [200, 'stopped', 'idle'])
is('and can be talked to again', (await talk(boss, say('hello again', { chat: left.id }))).last.why, 'done')
const gone = await talk(boss, say('two things'))
is('stopped while it waits, it is told that it will not be done', [(await boss.ai({ do: 'stop', id: gone.chat })).status, (await at(gone.chat)).told.map((t) => t.wrong)], [200, [true, true]])
const away = await talk(boss, say('two things'))
sql(`update ai_chats set last_at = now() - interval '10 minutes' where id='${away.chat}'`)
is('walked away from, something else can be said', [(await talk(boss, say('never mind that', { chat: away.chat }))).last.why, (await at(away.chat)).told[0].wrong], ['done', true])

// ── when it does not go well ──
is('no credit at Anthropic: it says so', await talk(boss, say('no credit')).then((x) => [x.last.why, x.said.at(-1).who, /credit that this app has with Anthropic/.test(x.said.at(-1).words)]), ['billing', 'note', true])
is('a refusal is said too', await talk(boss, say('refuse')).then((x) => [x.last.why, x.said.at(-1).words]), ['refusal', 'Claude would not go on with that. Try asking for it another way.'])
const both = await talk(boss, say('refuse, but think about it first'), (e) => e.t === 'said')
const ends = await Promise.all([0, 0].map(() => talk(boss, { do: 'listen', chat: both.chat, after: 0 })))
is('two of their devices are both told how it ended, and it is put down once', [ends.map((x) => x.said.filter((m) => m.who === 'note').length), sql(`select count(*) from ai_said where chat_id='${both.chat}' and who='note'`)], [[1, 1], '1'])
is('nothing said is nothing sent', (await talk(boss, say('  '))).status, 400)

// ── pictures ──
const file = async (who, data = PHOTO) => (await who.ai({ do: 'file', data })).data
const [kitchen, hall] = [await file(boss), await file(boss)]
is('something that is not a picture is not taken', [(await file(boss, 'aGVsbG8=')).error, (await file(boss, '***')).error], ['That is not a picture.', 'That picture could not be read.'])
const shown = await talk(boss, say('', { files: [{ id: kitchen.id, name: 'IMG_1.jpg', label: 'Kitchen', note: 'Taken from the door', kind: 'photo', thumb: `data:image/jpeg;base64,${PHOTO}` }] }))
is('a picture goes under what it is of', [(await at(shown.chat)).said[0], (await at(shown.chat)).pictures], [['Photo 1: Kitchen. They say: "Taken from the door"', 'These are for you to look at.'], [kitchen.id]])
is('and is there to look at afterwards', shown.said[0].more.files.map((f) => [f.label, f.note, f.thumb.length > 20]), [['Kitchen', 'Taken from the door', true]])
is('the chat goes by what was sent', (await boss.get(`ai_chats?id=eq.${shown.chat}&select=title`)).data[0].title, 'Kitchen')
is('somebody else’s picture cannot be had by saying its number', (await talk(oz, say('look', { files: [{ id: kitchen.id, kind: 'photo' }] }))).status, 400)
await talk(boss, say('What were you told?', { chat: shown.chat, model: 'claude-haiku-5-5' }))
is('one that takes over is shown the pictures again', (await at(shown.chat)).pictures, [kitchen.id])
is('deleted, there is nothing left of any of it', [(await boss.ai({ do: 'delete', id: shown.chat })).status, (await kept()).includes(kitchen.id), (await kept()).includes(hall.id), (await boss.get(`ai_said?chat_id=eq.${shown.chat}&select=id`)).rows, sql(`select count(*) from ai_files where id='${kitchen.id}'`)], [200, false, true, 0, '0'])
is('what it cost stays put down', sql(`select count(*) from ai_credit where by_id='${boss.id}' and chat_id is null`) !== '0')
sql(`update ai_files set made_at = now() - interval '2 days' where id='${hall.id}'`)
await talk(boss, say('hello'))
await wait(600)
is('a picture that was never sent is cleared away', [(await kept()).includes(hall.id), sql(`select count(*) from ai_files where id='${hall.id}'`)], [false, '0'])

// ── an answer is over when it is over ──
// it says that it is at work for a moment after it has sent word that it is not, as it does at Anthropic
const took = async (words) => {
  const at = Date.now()
  const r = await talk(boss, say(words))
  return [r.last.t, r.last.why, r.said.at(-1).who, Date.now() - at, r.chat]
}
const [soon, lost] = await Promise.all([took('Is that right?'), took('lose the end, please')])
is('as soon as word of it comes, whatever it says of itself just then', [...soon.slice(0, 3), soon[3] < 15000], ['end', 'done', 'ai', true])
is('and where word of it is lost on the way, it is not waited for either', [...lost.slice(0, 3), lost[3] < 40000], ['end', 'done', 'ai', true])
is('either can be deleted straight away', [(await boss.ai({ do: 'delete', id: soon[4] })).status, (await boss.ai({ do: 'delete', id: lost[4] })).status], [200, 200])

// ── and nothing is left lying about ──
const old = await talk(oz, say('two things'))
sql(`update ai_chats set last_at = now() - interval '1 hour' where id='${old.chat}'`)
await talk(boss, say('hello'))
await wait(2500)
is('one that nobody came back to is put away', sql(`select status || ' ' || held_cents from ai_chats where id='${old.chat}'`), 'idle 0')
sql(`update ai_chats set last_at = now() - interval '61 days' where id='${old.chat}'`)
const was = session(old.chat)
await talk(boss, say('hello'))
await wait(900)
is('and after two months there is none of it at Anthropic, but it can still be gone on with', [(await seen()).some((s) => s.id === was), session(old.chat), (await talk(oz, say('What were you told?', { chat: old.chat }))).last.why], [false, '', 'done'])

tell()
