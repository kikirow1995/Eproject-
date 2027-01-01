// Who the creator lets have the AI, which Claude and for what, and what it costs those who pay for it: played against the real account system running
// on this computer, with claude.mjs answering for Anthropic and cards.mjs for the card company. See ACCOUNTS.md for how to start it all.
//   node supabase/tests/tab.mjs
import { at, call, did, everybody, is, join, PHOTO, say, sql, talk, tell, wait } from './talk.mjs'

const { CARDS = 'http://127.0.0.1:5199' } = process.env
const { boss, anna, carol, oz, ben, firm, state } = await everybody()
const tools = async (chat) => (await at(chat)).agent.tools.map((t) => t.name)
const one = await talk(boss, say('hello'))

// ── one by one ──
const people = (id, more) => boss.save('ai_people?on_conflict=id', { id, ...more })
const plain = (id) => boss.del(`ai_people?id=eq.${id}`)
is('the creator switches it on for one engineer, and nobody else has it for that', [(await people(anna.id, { eproject: true })).ok, (await state(anna)).may, (await state(ben)).may, (await state(carol)).may], [true, true, false, false])
is('and off for one of their own', [(await people(oz.id, { eproject: false })).ok, (await state(oz)).may, (await talk(oz, say('hello'))).status, (await oz.ai({ do: 'file', data: PHOTO })).status], [true, false, 403, 403])
is('nobody else can see that, or change it', [(await oz.get('ai_people?select=id')).rows, (await oz.add('ai_people?select=id', { id: oz.id, eproject: true })).ok, (await oz.set(`ai_people?id=eq.${oz.id}`, { eproject: true })).rows, (await oz.del(`ai_people?id=eq.${oz.id}`)).rows], [0, false, 0, 0])
is('taken off the list, they are as everybody else is', [(await plain(anna.id)).ok, (await plain(oz.id)).ok, (await state(anna)).may, (await state(oz)).may], [true, true, false, true])
is('nonsense is not taken', [(await people(oz.id, { off: ['<b>'] })).ok, (await people(oz.id, { open: { 'claude-opus-5-6': ['very'] } })).ok, (await people(oz.id, { open: ['low'] })).ok, (await boss.set('ai_settings?one=eq.true', { open: { x: 1 } })).ok], [false, false, false, false])

await people(oz.id, { open: { 'claude-sonnet-5-6': ['low', 'medium'], 'claude-haiku-5-5': ['max'], 'claude-opus-5-6': [] } })
is('which Claude, and how hard each can think, is locked for one person', await state(oz).then((s) => [s.models, s.open['claude-sonnet-5-6'], s.open['claude-opus-5-6'], s.open['claude-haiku-5-5']]), [['claude-sonnet-5-6', 'claude-haiku-5-5'], ['low', 'medium'], [], ['max']])
const near = async (more) => (await at((await talk(oz, say('hello', more))).chat)).agent.model
is('asked for what is locked, it is the nearest that is not', [await near({ model: 'claude-opus-5-6', effort: 'high' }), await near({ model: 'claude-sonnet-5-6', effort: 'max' }), await near({ model: 'claude-haiku-5-5', effort: 'low' })], [{ id: 'claude-sonnet-5-6', effort: 'medium' }, { id: 'claude-sonnet-5-6', effort: 'medium' }, { id: 'claude-haiku-5-5', effort: 'max' }])
await people(oz.id, { open: {} })
is('with all of it locked, they have none of it', [(await state(oz)).may, (await talk(oz, say('hello'))).status], [false, 403])
is('everybody else’s is as it was', (await state(boss)).models.length, 4)

await people(oz.id, { open: null })
const his = await talk(oz, say('hello'))
await people(oz.id, { off: ['library', 'lessons'] })
is('what it does for them is switched off a thing at a time', (await state(oz)).off, ['library', 'lessons'])
const without = await talk(oz, say('hello'))
is('and then it has nothing to do it with', [(await tools(his.chat)).includes('make'), (await tools(without.chat)).includes('make'), (await tools(without.chat)).includes('lesson'), (await tools(without.chat)).includes('build')], [true, false, false, true])
is('it is told so, and they are not', [/has not switched these on for them: make things for the library; write lessons\./.test((await at(without.chat)).said[0][0]), without.said[0].words], [true, 'hello'])
is('a chat that was begun before that has it taken away', [(await talk(oz, say('again', { chat: his.chat }))).last.why, (await tools(his.chat)).includes('make')], ['done', false])
await people(oz.id, { off: [] })
is('switched on again, both have it back', [(await talk(oz, say('again', { chat: his.chat }))).last.why, (await tools(his.chat)).includes('make'), (await talk(oz, say('again', { chat: without.chat }))).last.why, (await tools(without.chat)).includes('make')], ['done', true, 'done', true])
await people(oz.id, { month_cents: 1 })
is('how much they can use in a month is for one person too', [(await state(oz)).why, (await talk(oz, say('hello'))).error], ['month', 'You have used the AI as much as you can this month.'])
await plain(oz.id)
const marks = async (who) => (await who.rpc('standing')).data.ai
const mark = await marks(oz)
await people(oz.id, { off: ['quotes'] })
const marked = await marks(oz)
is('the app can tell that something has changed, by asking where they stand', [mark.eproject, marked.eproject, mark.mark !== marked.mark], [true, true, true])
await plain(oz.id)
is('and that it is back as it was', (await marks(oz)).mark, mark.mark)

// ── others pay for it ──
const price = () => Number(sql('select private.ai_price()'))
const pence = (cents) => Math.round(cents * price() * 10000) / 10000
is('the creator switches it on for engineers and customers', (await boss.set('ai_settings?one=eq.true', { engineers: true, customers: true })).rows, 1)
is('a fifth on top, and what the card company keeps on top of that', [Math.round(price() * (1 - Number(sql('select private.ai_share()'))) * 10000) / 10000], [0.96])
is('with no card they can see it, and not use it', [await state(anna).then((s) => [s.may, s.pays, s.owner, s.pence, s.why, s.week, s.limit, s.card]), (await talk(anna, say('hello'))).error, (await talk(ben, say('hello'))).error, (await talk(carol, say('hello'))).status], [[true, true, true, 0, 'credit', 0, 1000, false], 'The AI is paid for as it is used, so it needs a card. Add one on the Account page.', 'The AI is paid for as it is used, and your company has no card for it yet. Ask whoever set up its account to add one.', 402])
is('nobody can give themselves any', [(await anna.rpc('give_ai_credit', { firm, customer: null, pence: 1000, how: 'given' })).ok, (await anna.add('ai_credit?select=id', { firm_id: firm, what: 'given', pence: 1000 })).ok, (await carol.rpc('ai_allowed', { person: carol.id })).ok, (await carol.rpc('ai_settle', { chat: one.chat, its: '', total: 0, now_is: 'idle' })).ok], [false, false, false, false])
is('nor say that it has been paid, or that it may be taken', [(await anna.rpc('ai_taken', { payment: anna.id, now_is: 'paid', its: 'x' })).ok, (await anna.rpc('ai_bought', { firm, customer: null, pence: 100, its: 'x' })).ok, (await anna.rpc('ai_agree', { person: anna.id, yes: true })).ok, (await anna.rpc('card_mode', { is_real: true })).ok, (await anna.rpc('ai_take', { person: anna.id, is_real: true })).ok, (await anna.get('ai_payments?select=id')).ok, (await anna.get('ai_tabs?select=id')).ok, (await anna.get('card_company?select=live')).ok], [false, false, false, false, false, false, false, false])
is('the creator can', [(await boss.rpc('give_ai_credit', { firm, customer: null, pence: 200, how: 'given', note: 'To try it' })).ok, (await boss.rpc('give_ai_credit', { firm: null, customer: carol.id, pence: 100, how: 'paid' })).ok, (await boss.rpc('give_ai_credit', { firm, customer: carol.id, pence: 100, how: 'paid' })).ok], [true, true, false])
is('all of a company’s engineers use the same', [await state(anna).then((s) => [s.pence, s.why]), await state(ben).then((s) => [s.pence, s.owner])], [[200, null], [200, false]])
const paid = await talk(anna, say('hello'))
is('they are charged what Anthropic charges, in pounds, with what goes on top', [paid.last.pence, sql(`select pence::real || ' ' || cents from ai_credit where chat_id='${paid.chat}'`)].map(String), [String(pence(2)), `-${pence(2)} 2`])
is('it cannot come to more than they have', (await at(paid.chat)).budget.max_list_cost.amount, String(Math.floor(200 / price())))
is('what Anthropic charges is not theirs to know, nor what goes on top', [(await anna.get('ai_credit?select=pence,cents')).ok, (await anna.get('ai_chats?select=cents')).ok, (await anna.get('ai_credit?select=what,said&order=id')).data], [false, false, [{ what: 'given', said: 'To try it' }, { what: 'used', said: '' }]])
is('nor what others have', [(await carol.get('ai_credit?select=pence')).data, (await anna.rpc('ai_money')).data], [[{ pence: 100 }], null])
const dear = await talk(carol, say('very dear'))
const spent = await talk(carol, did(dear.chat, dear.calls))
is('at the end of what they have, it stops where it is, and says what to do', [spent.last.why, spent.said.at(-1).words, (await state(carol)).why, (await talk(carol, say('carry on', { chat: dear.chat }))).status], ['budget', 'It has stopped where it was. The AI is paid for as it is used, so it needs a card. Add one on the Account page.', 'credit', 402])
is('more is put in, and they can use more in a week, and it carries on', [(await boss.rpc('give_ai_credit', { firm: null, customer: carol.id, pence: 7000, how: 'paid' })).ok, (await carol.rpc('set_ai_week', { pence: 5000 })).ok, (await talk(carol, say('carry on', { chat: dear.chat }))).last.why], [true, true, 'done'])
sql(`update ai_settings set month_cents = 1`)
is('a month’s most is for those the creator pays for, and for nobody else', [(await state(oz)).why, (await state(anna)).why, (await state(boss)).why], ['month', null, null])
await people(ben.id, { free: true })
is('somebody else’s engineer can be paid for too, by name', await state(ben).then((s) => [s.pays, s.why]), [false, 'month'])
await plain(ben.id)
sql(`update ai_settings set month_cents = 5000`)
const money = (await boss.rpc('ai_money')).data
is('the creator sees who has used what, and what each has left', [money.month.filter((x) => x.id === anna.id).map((x) => [x.name, x.role, x.cents, x.boards, x.certiphase]), [money.purses.find((x) => x.firm === firm)].map((x) => [x?.name, x?.paid, x?.card, x?.week, x?.stuck])], [[['anna', 'engineer', 2, 0, 0]], [['Anna Ltd', 0, false, 1000, null]]])

// ── £10 at a time ──
/** Near enough: what a cent of it comes to moves a little with what the card company has been keeping. */
const about = async (who, n) => (Math.abs((await bal(who)) - n) <= 5 ? n : `${await bal(who)}, not about ${n}`)
sql(`delete from ai_payments where true`)
const card = async (path) => (await fetch(CARDS + path)).json()
const open = (r) => (r.data.url ? new URL(r.data.url).pathname : `nothing: ${JSON.stringify(r.data)}`)
const bill = (who, what, more = {}) => who.fn('billing', { do: what, ...more })
const taken = async (customer) => (await card('/all')).payment.filter((p) => p.customer === customer && p.metadata?.ai).map((p) => [p.amount, p.status])
/** As if so many pence had been used of it. */
const use = (who, n) => sql(`insert into ai_credit (firm_id, customer_id, what, pence, by_id, cents) select case when role <> 'customer' then firm_id end, case when role = 'customer' then id end, 'used', -${n}, id, ${n} from profiles where id='${who.id}'`)
const bal = async (who) => Math.round((await state(who)).pence)
sql(`delete from ai_credit where firm_id='${firm}'`)
is('only whoever pays for the company can say yes', [(await bill(ben, 'ai-yes')).data.error, (await bill(oz, 'ai-yes')).data.error, (await bill(boss, 'ai-yes')).ok], ['Whoever set up your company’s account pays for the AI.', 'Whoever set up your company’s account pays for the AI.', false])
const first10 = await bill(anna, 'ai-yes')
is('they say yes, and give a card for it on the card company’s own page', /\/pay\//.test(first10.data.url))
await card(`${open(first10)}?quiet`)
const mem = async (who) => (await who.rpc('standing')).data.membership
const cus = sql(`select stripe_customer from memberships where firm_id='${firm}'`)
is('the card is there, and no more of it is known than what is on the front', [(await mem(anna)).card, await state(anna).then((s) => [s.card, s.why, s.pence])], [{ year: 2030, brand: 'visa', last4: '4242', month: 12 }, [true, null, 0]])
use(anna, 500)
is('on a card, they can go under, up to what they have said for a week', await state(anna).then((s) => [s.why, s.pence, s.week]), [null, -500, 500])
is('and nothing is taken before there is £10 of it', [(await talk(anna, say('hello'))).said.map((m) => m.who), await taken(cus)], [['you', 'ai'], []])
const ten = await talk(anna, say('costs 505'))
is('at £10 it is taken, and they are told, and that it is as much as they said for a week', [ten.last.why, ten.said.slice(2).map((m) => [m.who, m.words]), await taken(cus)], ['done', [['note', 'You have used £10 of the AI, so £10 has been taken from your card. The receipt is on its way to your email.'], ['note', 'You have used the £10 of AI that you set as the most for a week. It starts again on Monday, or you can raise it on the Account page.']], [[1000, 'succeeded']]])
is('it is put down as paid, with what the card company kept', [await about(anna, -4), sql(`select pence || ' ' || status || ' ' || fee::int || ' ' || live from ai_payments where firm_id='${firm}'`)], [-4, '1000 paid 35 false'])
is('nothing more can be asked for until Monday', [(await state(anna)).why, (await talk(anna, say('hello'))).error, (await talk(ben, say('hello'))).error], ['week', 'You have used the £10 of AI that you set as the most for a week. It starts again on Monday, or you can raise it on the Account page.', 'Your company has used as much of the AI as it can this week. It starts again on Monday, or whoever set up its account can raise it.'])
is('or until whoever pays raises it, which nobody else can', [(await ben.rpc('set_ai_week', { pence: 90000 })).ok, (await boss.rpc('set_ai_week', { pence: 90000 })).ok, (await anna.rpc('set_ai_week', { pence: 99 })).ok, (await anna.rpc('set_ai_week', { pence: 90000 })).ok, (await state(anna)).why, (await state(anna)).limit], [false, false, false, true, null, 90000])
use(anna, 2500)
const three = await talk(ben, say('hello'))
is('£10 at a time, however it comes, and somebody else in the company is told that it is paid', [three.said.slice(2).map((m) => m.words), await taken(cus), await about(anna, -506)], [['Your company has used another £20 of the AI. It has been paid for with the company’s card.'], [[1000, 'succeeded'], [2000, 'succeeded']], -506])
is('with more allowed in a week, nothing else is said', three.said.length, 3)

// a card that will not pay
await card(`/card/${cus}?does=refused`)
use(anna, 600)
const no = await talk(anna, say('hello'))
is('refused, they are told what the bank said, once, and it stops', [no.said.slice(2).map((m) => m.words), (await state(anna)).why, (await talk(anna, say('hello'))).error, (await talk(ben, say('hello'))).error], [['You have used £10 of the AI, and it could not be taken from your card: your card has insufficient funds. You can put that right on the Account page.'], 'card', 'The last payment for the AI did not go through, so it is stopped for now. Put that right on the Account page and it carries on.', 'The AI is stopped until your company’s card has been put right. Ask whoever set up its account.'])
is('it is not tried over and over', [(await state(anna)).why, (await taken(cus)).length], ['card', 3])
const spend = async (who) => (await who.rpc('ai_spending')).data
is('the Account page knows why', await spend(anna).then((x) => [x.kind, x.stuck.why, x.stuck.bank, x.card.last4, x.agreed, x.paid.map((p) => p.pence)]), ['pays', 'Your card has insufficient funds.', false, '4242', true, [2000, 1000]])
const all10 = (await card('/all')).payment.filter((p) => p.customer === cus && p.status === 'succeeded').length
const again10 = await bill(anna, 'ai-pay')
is('pressed for, it is tried again, and then there is a page to pay on with another', [/\/pay\//.test(again10.data.url), again10.data.why], [true, 'Your card has insufficient funds.'])
await card(`${open(again10)}?quiet&card=mastercard`)
is('paid there, it goes on, and that is the card from now on', [await state(anna).then((s) => [s.why, s.card]), (await mem(anna)).card.last4, await about(anna, 1), (await card('/all')).card.filter((c) => c.customer === cus).length, (await card('/all')).customer.find((c) => c.id === cus).invoice_settings.default_payment_method], [[null, true], '4444', 1, 1, (await card('/all')).card.find((c) => c.customer === cus).id])
is('and it is paid once: nothing is taken from the new card as well', (await card('/all')).payment.filter((p) => p.customer === cus && p.status === 'succeeded').length, all10 + 1)
await card(`/card/${cus}?does=bank`)
use(anna, 1000)
is('a bank that wants them to say that it is them', [(await talk(anna, say('hello'))).said.slice(2).map((m) => m.words), (await spend(anna)).stuck.bank], [['You have used £10 of the AI. Your bank wants you to confirm the payment yourself, so nothing has been taken yet. You can do that on the Account page.'], true])
const other = await bill(anna, 'card')
await card(`${open(other)}?quiet&silent&card=amex`)
is('another card in its place pays what the last one would not, as soon as they are back', [(await bill(anna, 'look')).data, (await mem(anna)).card.brand, (await state(anna)).why, await about(anna, -1)], [{}, 'amex', null, -1])

// what was paid for, and never heard of
await card(`/card/${cus}?does=lost`)
use(anna, 1000)
await talk(anna, say('hello'))
await wait(900)
const times = (await taken(cus)).length
is('where they answer badly and it went through, it counts once', [await about(anna, -3), sql(`select status from ai_payments where firm_id='${firm}' order by asked_at desc limit 1`)], [-3, 'paid'])
const lastOne = sql(`select id from ai_payments where firm_id='${firm}' order by asked_at desc limit 1`)
sql(`delete from ai_credit where stripe = (select stripe from ai_payments where id='${lastOne}'); update ai_payments set status = 'trying', stripe = null, ended_at = null, asked_at = now() - interval '5 minutes' where id='${lastOne}'`)
is('and where nothing was ever heard of it', await about(anna, -1003), -1003)
await talk(anna, say('hello'))
is('it is looked for before it is asked for again', [await about(anna, -5), (await taken(cus)).length], [-5, times])
await Promise.all([0, 0, 0].map(() => bill(anna, 'look')))
is('looking does nothing twice', [await about(anna, -5), (await taken(cus)).length], [-5, times])
use(anna, 1000)
await Promise.all([talk(anna, say('hello')), talk(ben, say('hello')), talk(anna, say('hello'))])
is('three at once take it once', [await about(anna, -11), (await taken(cus)).length], [-11, times + 1])

// stopping it
use(anna, 300)
is('stopped, what is left is paid first', [(await bill(anna, 'ai-no')).data, await about(anna, 1), (await taken(cus)).at(-1)[1], await state(anna).then((s) => [s.why, s.card])], [{ done: true }, 1, 'succeeded', ['credit', false]])
is('with a card there already, yes is enough', [(await bill(anna, 'ai-yes')).data, (await state(anna)).why], [{ done: true }, null])
use(anna, 400)
is('they can take the card away, and that pays what is left too', [(await bill(anna, 'no-card')).data, (await mem(anna)).card, (await state(anna)).why, await about(anna, 1), (await card('/all')).card.filter((c) => c.customer === cus).length], [{ done: true }, null, 'credit', 1, 0])
use(anna, 50)
is('under £1 is not worth a payment', [(await bill(anna, 'ai-pay')).data, await about(anna, -49)], [{ done: true }, -49])

// a fuse board goes on the same tab
is('what they have spent, by the day and by the week, is theirs to see', await spend(anna).then((x) => [x.days.length, x.weeks.length, Math.round(x.days.reduce((n, d) => n + d.p, 0)) === Math.round(x.weeks.slice(-2).reduce((n, w) => n + w.p, 0)), x.weeks.at(-1).p === Math.round(x.used * 100) / 100, x.who.map((w) => w.name).sort(), 'others' in x.days[0] && x.days.every((d) => d.others === 0)]), [14, 12, true, true, ['anna', 'ben'], true])
is('whoever does not pay is not told how', await spend(ben).then((x) => [x.kind, x.owner, 'card' in x, 'paid' in x, 'stuck' in x]), ['pays', false, false, false, false])
is('whoever is paid for is told how much of their month has gone', await spend(oz).then((x) => [x.kind, x.part > 0 && x.part < 1, Object.keys(x).length]), ['ours', true, 2])
const mineAll = await spend(boss)
const cost = Number(sql(`select round(sum(c.cents) * 0.8, 2) from ai_credit c where c.what = 'used' and c.pence = 0 and c.at >= private.week_start()`))
is('the creator sees what it cost, with nothing on top, no limit and nothing to pay', [mineAll.kind, mineAll.weeks.at(-1).p === cost, 'limit' in mineAll, mineAll.weeks.at(-1).others > 0, mineAll.weeks.at(-1).charged > mineAll.weeks.at(-1).others], ['creator', true, false, true, true])
is('nobody who has none of it has any of that', [(await spend(await join('eve', { role: 'customer' }))), (await call('/rest/v1/rpc/ai_spending', { method: 'POST', body: {} })).ok], [null, false])

// ── put in beforehand, as an app from before this does ──
const buy = (who, pounds) => bill(who, 'ai-credit', { pounds })
is('only whoever pays for the company can', [(await buy(ben, 20)).data.error, (await buy(boss, 20)).ok], ['Whoever set up your company’s account puts in the credit for the AI.', false])
is('and not any amount', [(await buy(anna, 2)).status, (await buy(anna, 20.5)).status, (await buy(anna, 5000)).status], [400, 400, 400])
const before = await bal(anna)
await card(`${open(await buy(anna, 20))}?quiet`)
is('paid for, it is there', [(await bal(anna)) - before, sql(`select what || ' ' || pence::int from ai_credit where firm_id='${firm}' and stripe is not null order by id desc limit 1`)], [2000, 'bought 2000'])
await buy(anna)
is('heard of twice, it is put in once', (await bal(anna)) - before, 2000)
const lost = open(await buy(anna, 10))
await card(`${lost}?quiet&silent`)
is('where the card company’s message never came, looking finds it', [(await bal(anna)) - before, (await buy(anna)).data.done, (await bal(anna)) - before], [2000, true, 3000])

// ── customers the same ──
sql(`delete from ai_credit where customer_id='${carol.id}'`)
await card(`${open(await bill(carol, 'ai-yes'))}?quiet`)
await carol.rpc('set_ai_week', { pence: 1500 })
use(carol, 999)
is('a customer’s is taken the same way', [(await talk(carol, say('hello'))).said.slice(2).map((m) => m.words), await bal(carol)], [['You have used £10 of the AI, so £10 has been taken from your card. The receipt is on its way to your email.'], -1])
is('and each of them has only their own', [(await spend(carol)).paid.length, (await carol.get('ai_credit?select=what&what=eq.bought')).rows], [1, 1])

sql(`update ai_settings set engineers = false, customers = false`)
is('switched off again, it is off', [(await state(anna)).may, (await state(carol)).may, (await state(oz)).may], [false, false, true])

tell()
