import { describe, expect, it, vi } from 'vitest'
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
import { showsFor } from '../tour/shows'
import type { As } from '../tour/step'
import { howFrom, howTo } from './how'

/** What somebody asks, and the part of the demos that has the answer. */
const ASKED: [As, Record<string, string>][] = [
  [
    'creator',
    {
      'send a quote': 'office/quote', 'send a quote to the customer': 'office/quote', 'how do I send the estimate': 'office/quote', 'change VAT': 'office/quote',
      'send an invoice': 'office/paid', 'mark an invoice as paid': 'office/paid', 'remind them to pay': 'office/paid',
      'add a customer': 'boss/let-in', 'let an engineer in for free': 'boss/let-in', 'invite a customer': 'boss/let-in', 'charge a customer a price of their own': 'boss/package', 'change the price of membership': 'boss/prices', 'add an engineer': 'office/once',
      'draw a room': 'job/rooms', 'delete a wall': 'job/rooms', 'trace over a plan': 'job/rooms', 'set the scale of a plan': 'job/rooms', 'label a room': 'job/rooms', 'open plan area without walls': 'job/rooms',
      'add a roof': 'job/roof', 'draw stairs': 'job/stairs', 'add a second floor': 'job/stairs', 'patio and decking': 'job/garden', 'lamp posts and roads': 'job/outside', 'walk round in 3D': 'job/walk',
      'wire a ring': 'job/board', 'close the ring': 'job/board', 'move a socket': 'job/board', 'work a light from two switches': 'job/lights',
      'record test results': 'job/test', 'find a fault': 'job/test', 'work out cable size': 'office/sums', 'voltage drop calculator': 'office/sums',
      'make a certificate': 'job/certs', 'sign a certificate': 'job/certs', 'issue an EICR': 'job/certs', 'import old certificates': 'office/certs', 'certificate templates': 'office/certs', 'read a board from a photo': 'office/board',
      'put in a sofa': 'job/things', 'add a desk and chairs': 'job/things', 'furnish a room': 'job/things', 'where are the wardrobes': 'job/things', 'hide the furniture': 'job/things', 'find a chair by its number': 'job/things', 'change the colour of the couch': 'job/things', 'test the kettle': 'job/assets', 'test what plugs in': 'job/assets',
      'add a note': 'job/assets', 'asset tags': 'job/assets', 'share a note with another engineer': 'job/progress', 'explain a job step by step': 'job/progress', 'print the circuit chart': 'job/progress', 'share it with the client': 'job/progress',
      'send a list to the wholesaler': 'office/drawn', 'price list': 'office/drawn', 'company logo': 'office/once', 'my signature': 'office/once', 'propose work': 'office/shown',
      'archive a job': 'office/find', 'put a job in a folder': 'office/find', 'find a job by postcode': 'office/find',
      'offer other days': 'boss/asked', 'answer a request': 'boss/asked', 'see feedback': 'boss/said', 'send a film': 'boss/films',
    },
  ],
  ['engineer', { 'send a quote': 'office/quote', 'what do I pay': 'office/once', 'add an engineer': 'office/once', 'log my hours': 'job/progress' }],
  [
    'customer',
    {
      'ask for a new socket': 'customer/propose', 'show my electrician where I want a light': 'customer/propose', 'explain what I want': 'customer/explain', 'see my certificate': 'customer/certs', 'report a fault': 'customer/ask', 'choose a day': 'customer/ask',
      'pay an invoice': 'customer/pay', 'say yes to a quote': 'customer/quote', 'which switch turns off the kitchen': 'customer/switch', 'my fuse keeps tripping': 'customer/switch', 'turn round in 3D': 'customer/look',
    },
  ],
]

describe('how things are done, from the demos', () => {
  for (const [role, asks] of ASKED)
    it(`is found for what a ${role} may ask`, async () => {
      const shows = await showsFor(role)
      const wrong = Object.entries(asks).flatMap(([q, want]) => {
        const got = howFrom(shows, q).map((g) => `${g.show.id}/${g.section.id}`)
        return got.includes(want) ? [] : [`${q}: wanted ${want}, got ${got.join(', ') || 'nothing'}`]
      })
      expect(wrong).toEqual([])
    })
  it('is told in the words of the demo, and is short', async () => {
    const said = await howTo('send a quote', 'creator')
    expect(said).toMatch(/A quote, sent \(in the demo/)
    expect(said).toMatch(/- Send it: /)
    for (const [role, asks] of ASKED) for (const q of Object.keys(asks)) expect((await howTo(q, role)).length, q).toBeLessThan(6000)
  })
  it('tells a customer only what is in their own demo, and says so when there is nothing', async () => {
    for (const q of ['send a quote', 'draw a room', 'let an engineer in for free', 'change the price of membership']) expect(howFrom(await showsFor('customer'), q).every((g) => g.show.id === 'customer'), q).toBe(true)
    expect(await howTo('zebra', 'customer')).toMatch(/None of the demos/)
    expect(await howTo('how do I', 'customer')).toMatch(/None of the demos/)
  })
})
