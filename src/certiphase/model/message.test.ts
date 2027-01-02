import { describe, expect, it } from 'vitest'
import type { Invoice } from './invoice'
import { PAYING } from './invoice'
import { type About, goesTo, type Message, messagesFor, peopleOf, timeIn, wordsFor } from './message'
import type { Client, Job } from './types'

const home = { id: 'c', name: 'Mrs A. Patel', kind: 'home', contact: '', phone: '07700 900101', phone2: '', email: 'patel@example.com', address: '12 Hill Road\nSampleton', postcode: 'ZZ1 2AB' } as Client
const agent = { ...home, name: 'Hartley Lettings', kind: 'business', contact: 'Jo Hartley', phone: '01632 960200', email: 'jo@example.com', address: '1 High Street' } as unknown as Client
const job = { id: 'j', number: '27-0042', title: 'New consumer unit', status: 'booked', site: '', address: '', postcode: '', contact: '', contact_phone: '' } as unknown as Job
const company = { name: 'Carter Electrical', phone: '01632 960123', email: '', address: '', web: '' }
const invoice: Invoice = { job: 'j', number: '27-0042', on: '2027-01-05', due: '2027-01-19', words: '', lines: [], net: 48000, vat: 9600, total: 57600, paid: 0, left: 57600, settled: false, reminded: null }
const NOW = Date.parse('2027-01-12T08:47:00Z')
const say = (m: Message, x: Partial<About> = {}) => wordsFor(m, { company, me: 'Sam Carter', job, client: home, to: peopleOf(x.job ?? job, x.client ?? home)[0], now: NOW, ...x }).words

describe('what is said to a customer', () => {
  it('says when somebody is coming', () => {
    const visit = { starts: '2027-01-12T08:00:00.000Z', all_day: false }
    expect(say('booked', { visit })).toBe('Hello Mrs A. Patel, your appointment with Carter Electrical is confirmed for Tuesday 12 January at 08:00. Your job number is 27-0042. If you have any questions, please call 01632 960123.')
    expect(say('moved', { visit: { ...visit, all_day: true } })).toBe('Hello Mrs A. Patel, your appointment with Carter Electrical has changed. It is now Tuesday 12 January. Your job number is 27-0042. If you have any questions, please call 01632 960123.')
    // with nothing in the calendar there is no day to say
    expect(say('booked')).toContain('your job with Carter Electrical is booked.')
  })
  it('says how long it will be, to the nearest five minutes', () => {
    expect(timeIn(20, NOW)).toBe('09:05')
    expect(say('coming', { mins: 20 })).toBe('Hello Mrs A. Patel, this is Sam from Carter Electrical. I am on my way and should be with you at about 09:05.')
    expect(say('late', { mins: 45 })).toBe('Hello Mrs A. Patel, this is Sam from Carter Electrical. I am running late and should now be with you at about 09:30. I am sorry for the delay.')
  })
  it('says that it is done, and where', () => {
    expect(say('done')).toBe('Hello Mrs A. Patel, the work at 12 Hill Road is complete. Thank you for choosing Carter Electrical. If anything is not as you expected, please call 01632 960123.')
    expect(say('done', { job: { ...job, site: 'Flat 2' } })).toContain('the work at Flat 2 is complete')
  })
  it('asks for what is owed, with how to pay it', () => {
    const pay = { ...PAYING, name: 'Carter Electrical', sort: '123456', account: '12345678' }
    expect(say('invoice', { invoice, pay })).toBe('Hello Mrs A. Patel, invoice 27-0042 from Carter Electrical is for £576.00 and is due by 19 Jan 2027. To pay by bank transfer: Carter Electrical, sort code 12-34-56, account number 12345678, reference 27-0042. Thank you.')
    expect(say('remind', { invoice })).toBe('Hello Mrs A. Patel, invoice 27-0042 from Carter Electrical is due by 19 Jan 2027, and £576.00 is still to be paid. If you have already paid, please ignore this message, and thank you.')
    const after = Date.parse('2027-02-01T09:00:00Z')
    expect(say('remind', { invoice, now: after })).toContain('was due on 19 Jan 2027, and £576.00 is still to be paid.')
    expect(say('invoice', { invoice, now: after })).toContain(' is for £576.00 and was due on 19 Jan 2027.')
    expect(say('paid', { invoice: { ...invoice, paid: 20000, left: 37600 }, paid: 20000 })).toBe('Hello Mrs A. Patel, thank you for your payment of £200.00 for invoice 27-0042. There is £376.00 still to be paid, due by 19 Jan 2027.')
    expect(say('paid', { invoice: { ...invoice, paid: 20000, left: 37600 }, paid: 20000, now: after })).toContain('There is £376.00 still to be paid, which was due on 19 Jan 2027.')
    expect(say('paid', { invoice: { ...invoice, paid: 57600, left: 0 } })).toContain('thank you for your payment of £576.00 for invoice 27-0042. It is now paid in full.')
    // some of it was for the one before
    expect(say('paid', { invoice: { ...invoice, number: '27-0042-2', paid: 57600, left: 0 }, paid: 60000 })).toContain('thank you for your payment of £600.00. Invoice 27-0042-2 is now paid in full.')
  })
  it('sends a quote, with what it comes to and how long it holds', () => {
    const quote = { number: 'CQ-27-0001', title: 'Garden lighting', until_on: '2027-02-11', total: 57600, vat: 9600 }
    expect(say('quote', { quote })).toBe('Hello Mrs A. Patel, here is quote CQ-27-0001 from Carter Electrical for garden lighting. It comes to £576.00, including VAT, and is valid until 11 Feb 2027. To go ahead, please reply to this message. If you have any questions, please call 01632 960123. Thank you.')
    expect(say('quote', { quote: { ...quote, until_on: null, vat: 0 } })).toContain('It comes to £576.00. To go ahead')
  })
  it('says that a certificate is to be renewed', () => {
    expect(say('retest', { cert: { kind: 'Electrical Installation Condition Report (EICR)', number: 'EICR-0012', next_on: '2027-03-14' } })).toMatch(/^Hello Mrs A\. Patel, your .*EICR.* for 12 Hill Road is due for renewal by 14 Mar 2027\. Would you like us to arrange it\? If you have any questions, please call 01632 960123\.$/)
    // one that it is too late for says so
    expect(say('retest', { cert: { kind: 'Electrical Installation Condition Report (EICR)', number: 'EICR-0012', next_on: '2020-03-14' } })).toMatch(/^Hello Mrs A\. Patel, your .*EICR.* for 12 Hill Road was due for renewal on 14 Mar 2020\. Would you like us to arrange it\? If you have any questions, please call 01632 960123\.$/)
  })
  it('gets by with a company that has put nothing in', () => {
    const none = { name: '', phone: '', email: '', address: '', web: '' }
    const all = (['booked', 'moved', 'coming', 'late', 'done', 'invoice', 'remind', 'paid', 'retest', 'own'] as Message[]).map((m) => wordsFor(m, { company: none, me: 'Sam Carter', now: NOW, invoice }))
    for (const { words } of all) expect(words).not.toMatch(/undefined|null|  |, \.| ,|\.\./)
    expect(all[2].words).toBe('Hello, this is Sam. I am on my way and should be with you at about 09:05.')
    expect(all[9].words).toBe('Hello, ')
  })
})

describe('who it goes to', () => {
  it('is whoever is there, and money is for whoever pays', () => {
    const tenant = { ...job, contact: 'Chris Moss', contact_phone: '07700 900155' }
    const people = peopleOf(tenant, agent)
    expect(people.map((p) => [p.who, p.name, p.hello, p.phone])).toEqual([['site', 'Chris Moss', 'Chris Moss', '07700 900155'], ['client', 'Hartley Lettings', 'Jo Hartley', '01632 960200']])
    expect([goesTo('coming', people)?.name, goesTo('remind', people)?.name]).toEqual(['Chris Moss', 'Hartley Lettings'])
  })
  it('is the client where nobody else has been put down', () => {
    expect(peopleOf(job, home).map((p) => p.who)).toEqual(['client'])
    expect(peopleOf({ ...job, contact: 'Jo Hartley' }, agent).map((p) => p.who)).toEqual(['client'])
    expect(peopleOf(job, undefined)).toEqual([])
    // a company with nobody named is not called by its own name
    expect(peopleOf(job, { ...agent, contact: '' })[0].hello).toBe('')
  })
})

describe('which there are', () => {
  const at = (status: Job['status'], x: object = {}) => messagesFor({ boss: true, job: { status }, ...x }, '2027-01-12')
  const today = { visit: { starts: '2027-01-12T09:00:00.000Z' } }
  it('puts the likeliest first', () => {
    expect(at('booked', today)).toEqual(['coming', 'late', 'booked', 'moved', 'own'])
    expect(at('booked', { visit: { starts: '2027-01-14T09:00:00.000Z' } })[0]).toBe('booked')
    expect(at('going', today)).toContain('done')
    expect(at('finished')).toEqual(['done', 'own'])
    expect(at('finished', { invoice })).toEqual(['invoice', 'done', 'remind', 'own'])
    expect(at('finished', { invoice: { ...invoice, due: '2027-01-02' } })).toEqual(['remind', 'invoice', 'done', 'own'])
    expect(at('finished', { invoice: { ...invoice, paid: 57600, left: 0 }, paid: true })).toEqual(['done', 'paid', 'own'])
    expect(at('cancelled')).toEqual(['own'])
  })
  it('leaves money and days to the creator', () => {
    expect(messagesFor({ boss: false, job: { status: 'booked' }, ...today, invoice }, '2027-01-12')).toEqual(['coming', 'late', 'own'])
  })
})
