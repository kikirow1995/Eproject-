// The demo of everything that is not the drawing: the diary, quotes, invoices, certificates and customers. It presses the
// real buttons, in a made-up company with a few jobs on the go. What it says about accounts is only for where there are
// some, and what it says about paying only for whoever pays.

import { accountsOn } from '../account/config'
import { placeWish } from '../model/placing'
import { useStore } from '../model/store'
import { boardSvg } from './aBoard'
import { seen, type Hand } from './hand'
import { B, box, first, makeShow, T, type As, type Section, type Show } from './step'

const open = async (name: string) => {
  const s = useStore.getState()
  await s.openProject(s.index.find((m) => m.name === name)!.id)
}
/** A line of today’s list: only the first few are shown until the rest are asked for. */
const YES = '[data-line]{Chris Hall said yes}'
const all = async (h: Hand) => {
  await h.find('[data-line]')
  if (!seen(YES, true)) await h.tap(`${T('today')} .more-of`)
}
const who = '.modal .client-name input'
const CAR = '[data-paper]{Car charger}'
const LATE = '[data-paper]{Kitchen rewire}'

const DAY: Section = {
  id: 'day',
  title: 'Your day',
  blurb: 'What wants doing, in order, with a button for each',
  pages: ['screen:home'],
  steps: [
    { title: 'Welcome', say: 'This is the rest of the job: the diary, quotes, certificates and getting paid. The company and everybody in it are made up, so have a go at anything.', at: T('today') },
    { title: 'What wants doing', say: 'Home puts it in order: where you are booked in today, who has said yes, who owes you money, and what is due a test.', at: T('today') },
    {
      title: 'One button for what comes next',
      say: 'Chris has said yes to a quote, so the button is Book it in. Do it from here, or put the line away if you would rather not see it.',
      at: `${YES} button{Book it in}`,
      act: async (h) => {
        await all(h)
        await h.tap(`${YES} button{Book it in}`)
      },
      then: '.modal',
    },
    {
      title: 'Choose a day',
      say: 'Tap one, or put in how many it will take. If something else is on that day it says so. It can go in the calendar on your phone as well.',
      at: '.modal .chip-row',
      act: async (h) => {
        await h.tap('.modal .chip-row .find-chip:nth-child(3)')
        await h.tap(B('Book it in', '.modal'))
      },
      then: '',
    },
  ],
}

const START: Section = {
  id: 'start',
  title: 'A new build',
  blurb: 'Who it is for and where, typed once',
  steps: [
    {
      title: 'Somebody rings',
      say: 'Press New build and start with who it is for. Anybody you have worked for before comes up as you type.',
      ui: { screen: 'home' },
      at: T('new-job'),
      act: async (h) => {
        await h.tap(T('new-job'))
        await h.type(who, 'Dee')
      },
      then: '.client-list',
    },
    { title: 'Nothing typed twice', say: 'Choose them, and their number, email and address come with them. The quote, the certificate and the invoice are all filled in from this.', at: '.client-pick{Dee Walsh}', act: (h) => h.tap('.client-pick{Dee Walsh}'), then: '.modal .field{Address of the work}' },
    {
      title: 'Drawn or not',
      say: 'A house, a whole site, or no drawing at all, for a quote or a certificate by itself. It can always be drawn later.',
      at: '.modal .kind-row',
      act: async (h) => {
        await h.tap('.modal .kind-pick{No drawing}')
        await h.type(box('Name of the build'), 'New shower')
        await h.tap(B('Create', '.modal'))
      },
      then: '',
    },
  ],
}

const FIND: Section = {
  id: 'find',
  title: 'Builds, folders and finding things',
  blurb: 'Every build in its place, and one box that looks through all of them',
  pages: ['screen:jobs'],
  set: async () => ({ screen: 'jobs' }),
  steps: [
    { title: 'Every build', say: 'Each one says where it has got to and has the next thing to do beside it. List them by folder, by client, or by what they are waiting for.', at: T('jobs-arrange') },
    { title: 'Builds and certificates apart', say: 'What has a drawing is under Builds. What is a certificate and nothing more is under Certs only, with the kind of certificate on it. Look at both, or at one of them.', at: first(T('jobs-sides'), T('jobs-arrange')) },
    { title: 'Folders', say: 'Keep your landlords together, or a site, or a year. Pin the ones you open most, and put the finished ones in the archive.', at: T('jobs-folders'), act: (h) => h.tap(`${T('jobs-folders')} button{Landlords}`), then: '' },
    {
      title: 'Find anything',
      say: 'One box looks through all of it at once: people, addresses, circuits, certificates, quotes and notes. Tap what comes up and you are there.',
      at: first(T('nav-find'), T('nav-more')),
      act: async (h) => {
        h.ui({ screen: 'home', explorer: true, findFocus: true })
        await h.type(T('find-input'), 'mill')
      },
      then: '.find',
    },
  ],
}

const FIND_DOC = T('find-doc')
const QUOTE: Section = {
  id: 'quote',
  title: 'A quote, sent',
  blurb: 'From nothing to their phone in a minute',
  pages: ['screen:papers'],
  set: async () => ({ screen: 'papers' }),
  steps: [
    {
      title: 'Start one',
      say: 'For a build you have, or straight to somebody with no build at all. Say what it is for and who, and the rest fills itself in.',
      at: T('new-quote'),
      act: async (h) => {
        await h.tap(T('new-quote'))
        await h.tap('.kind-card{Straight to a client}')
        await h.type(box('What it is for'), 'New cooker circuit')
        await h.type(who, 'Morgan')
        await h.tap('.client-pick{Morgan Price}')
      },
      then: '.modal',
    },
    {
      title: 'Put a price on it',
      say: 'Type in what you are charging for. The total is added up as you go, with VAT if you charge it.',
      at: T('paper-start'),
      act: async (h) => {
        await h.tap(T('paper-start'))
        await h.tap(B('Add a line', '.page'))
        await h.type('.extra-row [aria-label="What it is"]', 'Supply and fit a new cooker circuit')
        await h.type('.extra-row .price-in input', '285')
      },
      then: '.page :has(> .price-big)',
    },
    {
      title: 'See it as they will',
      say: 'See the PDF opens it here, with your name, your details and your logo at the top.',
      at: B('See the PDF', '.page'),
      act: async (h) => {
        await h.tap(B('See the PDF', '.page'))
        await h.find('.pdf-view')
      },
      then: '.pdf-view',
    },
    {
      title: 'Send it',
      say: accountsOn ? 'By email, text or WhatsApp, with the words written for you. If they have an account it can go in there too, with buttons for them to say yes.' : 'By email, text or WhatsApp, with the words written for you. From then on it is on your list until they answer.',
      ui: { tab: 'more' },
      at: B('Send the quote', '.page'),
      act: (h) => h.tap(B('Send the quote', '.page')),
      then: '.modal',
    },
    {
      title: 'Found by its job number',
      say: 'Documents has every quote, invoice, certificate and drawing, each in a section of its own. Type the job number, and everything for that job comes up.',
      ui: { screen: 'papers' },
      at: FIND_DOC,
      act: (h) => h.type(FIND_DOC, useStore.getState().index.find((m) => m.name === '8 Orchard Road')?.ref ?? '8 Orchard Road'),
      then: '.doc-job',
    },
  ],
}

/** Four downlights in the living room of the house. */
const lights = () => {
  const b = useStore.getState().project!.buildings[0]
  for (const [x, y] of [[1.3, 1.3], [3.2, 1.3], [1.3, 2.9], [3.2, 2.9]]) placeWish('downlight', { buildingId: b.id, levelId: b.levels[0].id, x, y, h: 2.4, angle: 0 })
}
const SHOWN: Section = {
  id: 'shown',
  title: 'Show it, then price it',
  blurb: 'Propose work in 3D, and make the quote from what you have shown',
  pages: ['tab:model', 'more:prices'],
  set: async () => {
    await open('8 Orchard Road')
    return { screen: 'project', tab: 'model', mode: '3d', tool: 'select', panel: 'none' }
  },
  steps: [
    {
      title: 'Propose work',
      say: 'Show what you have in mind before any of it is done. Propose has everything you could fit, and none of it is on the drawing until you say so.',
      at: first(T('tool-wish'), T('dock')),
      act: async (h) => {
        h.ui({ tool: 'wish', placeKind: 'downlight' })
        await h.find('.wish-tray')
      },
      then: '.wish-tray',
      shot: { from: [2.3, 6.2, -3.4], to: [2.5, 0.6, 2.9] },
    },
    {
      title: 'Tap where it goes',
      say: 'Choose a thing and tap the spot: in 3D, walking round with the customer, or on the plan. For anything else, write it in your own words.',
      at: '[data-kind="downlight"]',
      act: async (h) => {
        await h.tap('[data-kind="downlight"]')
        await h.wait(500)
        lights()
      },
      then: T('wish-bar'),
    },
    {
      title: 'Make a quote of it',
      say: 'Quote counts all of it, with the cable, any new circuit, the time to fit it and the testing, at your own prices.',
      at: T('wish-quote'),
      act: async (h) => {
        await h.tap(T('wish-quote'))
        await h.find(T('price-from'))
      },
      then: '.page :has(> .price-big)',
    },
    { title: 'What it is for', say: 'Each thing is there, with the room it is in. Untick one and see what comes off the price, or go back and propose more.', at: T('price-from') },
    {
      title: 'They see where it goes',
      say: accountsOn ? 'The PDF ends with a drawing of where it all goes. A customer with the build in their account can see it in 3D too, on their own home.' : 'The PDF ends with a drawing of where it all goes, so that you have both agreed to the same thing.',
      at: B('See the PDF', '.page'),
      act: async (h) => {
        await h.tap(B('See the PDF', '.page'))
        await h.find('.pdf-view')
      },
      then: '.pdf-view',
    },
    {
      title: 'Once they say yes',
      say: 'Mark it as accepted, and one press puts all of it on the drawing for real, wired and ready to test.',
      ui: { tab: 'more' },
      at: B('Accepted', '.page'),
      act: async (h) => {
        await h.tap(B('Accepted', '.page'))
        await h.find(T('shown-on'))
      },
      then: T('shown-on'),
    },
  ],
}

const PAID: Section = {
  id: 'paid',
  title: 'From yes to paid',
  blurb: 'The invoice, a reminder, and the money in',
  set: async () => ({ screen: 'papers' }),
  steps: [
    { title: 'They said yes', say: accountsOn ? 'Press it when they tell you. A customer with an account can press it for you, and it is on your Home page when they do.' : 'Press it when they tell you. The job is then ready to be booked in.', at: `${CAR} button{They said yes}`, act: (h) => h.tap(`${CAR} button{They said yes}`), then: CAR },
    { title: 'Make the invoice', say: 'It is made from the quote, with nothing to type again. You can ask for a deposit first, or for a part of it at a time.', at: `${CAR} button{Make the invoice}`, act: (h) => h.tap(`${CAR} button{Make the invoice}`), then: '.page :has(> .price-big)' },
    { title: 'Who owes you', say: 'The top of Documents adds it up for you: what is waiting for an answer, what is to be paid, and what is late.', ui: { screen: 'papers' }, at: '.page .card{Overdue}', act: (h) => h.tap('.page button.card{Overdue}'), then: LATE },
    { title: 'Remind them', say: 'The words are written for you. Change them as you like, and send them by text, WhatsApp or email.', at: `${LATE} button{Remind them}`, act: (h) => h.tap(`${LATE} button{Remind them}`), then: '.modal' },
    {
      title: 'And when it comes in',
      say: 'They have paid takes it off the list, and the build is marked as paid as well.',
      ui: { screen: 'papers' },
      at: `${LATE} button{They have paid}`,
      act: (h) => h.tap(`${LATE} button{They have paid}`),
      then: '',
    },
  ],
}

const DRAWN: Section = {
  id: 'drawn',
  title: 'Priced from the drawing',
  blurb: 'Everything counted, at what you pay, with the time to fit it',
  pages: ['more:prices'],
  set: async () => {
    await open('8 Orchard Road')
    return { screen: 'project', tab: 'more', moreView: 'prices', pricePage: 'materials' }
  },
  steps: [
    { title: 'All of it counted', say: 'When a build is drawn, the cable, the accessories and the boards are counted for you. Put in what you pay for each, once, and every build after knows it.', at: '.page .card' },
    { title: 'Your list for the wholesaler', say: 'Send it as it is, or save it as a spreadsheet. Add what is not on the drawing, and mark what you have ordered and what has come.', at: B('Send the list', '.page') },
    { title: 'The price follows the drawing', say: 'Add two sockets, and the quote goes up by two sockets. One that you have already sent stays at the price you sent.', ui: { pricePage: 'quote', paperId: undefined }, at: '.page :has(> .price-big)' },
  ],
}

const SUMS: Section = {
  id: 'sums',
  title: 'Working something out',
  blurb: 'Cable size, volt drop, Zs and the rest, without drawing anything',
  pages: ['screen:tools'],
  set: async () => ({ screen: 'tools', calc: 'cable' }),
  steps: [
    { title: 'Calculators', say: 'Put in what you know. What is in grey is taken for granted until you say otherwise, and the sums are written out underneath.', at: box('Load', '.calc-in'), act: (h) => h.type(box('Load', '.calc-in'), '9.5'), then: '.calc-answer' },
    { title: 'From one to the next', say: 'The next one starts with the figures that you have, so nothing is typed in twice. Any circuit on a drawing can be opened here too.', at: '.calc-steps button{How far can it go?}', act: (h) => h.tap('.calc-steps button{How far can it go?}'), then: '.calc-answer' },
  ],
}

const CERTS: Section = {
  id: 'certs',
  title: 'Every certificate in one place',
  blurb: 'What is due, templates, and the ones you had before',
  pages: ['screen:library'],
  set: async () => ({ screen: 'library' }),
  steps: [
    { title: 'A drawer for each kind', say: 'Every certificate from every build is here, and each kind has its own drawer, picture and colour: EICRs in one, Minor Works in another. The colour is the same on every page. Tap one to see what is in it.', at: T('lib-drawers') },
    { title: 'All of them', say: 'Each has its result and when the next one is due. Search by number, client or address, or list them by date or by client instead.', at: T('lib-arrange') },
    { title: 'What is due', say: 'A test that is due is work waiting to be asked for. Tell the client from here, or put all the dates in your calendar.', at: '.page .find-chip{Due soon}', act: (h) => h.tap('.page .find-chip{Due soon}'), then: '.page .job-line' },
    {
      title: 'Only a certificate',
      say: 'Nothing has to be drawn. Choose the form, say who and where, and start. A template of your own puts in what you always write.',
      at: T('lib-new'),
      act: async (h) => {
        await h.tap(T('lib-new'))
        await h.tap('.modal .cx-form{Shops and cafés}')
      },
      then: '.modal',
    },
    { title: 'The ones you had before', say: 'Import takes your old PDFs, or photos of paper ones. The number, the dates and the address are read off them for you to check. Any of Tysoft EasyCert’s forty forms becomes one of your own, box for box.', ui: { screen: 'library' }, at: T('lib-import'), act: (h) => h.tap('.modal [aria-label="Close"]') },
  ],
}

/** The drawn board, handed over as the photo that somebody has just taken of one. */
const BOARD: Section = {
  id: 'board',
  title: 'A board, from a photo',
  blurb: 'Its circuits filled in for you to check',
  set: async () => {
    await open('The Corner Café')
    const { startCertificate } = await import('../certs/actions')
    startCertificate('eicr')
    return { screen: 'project', tab: 'certs', certId: useStore.getState().ui.certId, certQuick: false }
  },
  steps: [
    {
      title: 'Take a photo of the board',
      say: 'Open the cover and take one of the whole of it. Add the chart from the lid, or a close-up of anything small, up to four in all.',
      at: T('board-photo'),
      act: async (h) => {
        await h.tap(T('board-photo'))
        await h.give('.modal .bp-add input', new File([boardSvg()], 'board.svg', { type: 'image/svg+xml' }))
      },
      then: '.modal .bp-shots',
    },
    {
      title: 'The AI reads it',
      say: 'It goes over the board breaker by breaker, and that can take a few minutes with a real one. Carry on with something else: it will be waiting for you on Home.',
      at: B('Read it', '.modal'),
      act: async (h) => {
        await h.tap(B('Read it', '.modal'))
        await h.find('.modal .bp-check')
      },
      then: '.modal .bp-photo',
    },
    {
      title: 'Check it against the photo',
      say: 'Each circuit is beside the place it came from. What it could not be sure of is marked, with why. Put it right, or say that it is.',
      at: '.modal .bp-item.open',
      act: async (h) => {
        await h.tap(B('These are right', '.modal'))
        await h.wait(900)
        await h.tap(B('These are right', '.modal'))
      },
      then: '.modal .bp-sum',
    },
    {
      title: 'And it is on the certificate',
      say: 'One press puts them all on. What you had typed in already stays as it was, unless you say to go by the photo. All that is left is to test it.',
      at: '.modal .modal-foot .btn.primary',
      act: async (h) => {
        await h.tap('.modal .modal-foot .btn.primary')
        await h.look('.cx-rowhead')
      },
      then: '.cx-rowhead',
    },
  ],
}

const CUSTOMERS: Section = {
  id: 'customers',
  title: 'Your customers',
  blurb: 'What they ask you for, and what you let them see',
  pages: ['screen:requests', 'more:share'],
  set: async () => ({ screen: 'requests' }),
  steps: [
    { title: 'They can ask you', say: 'A customer can ask for work, or tell you that something has gone wrong, from their own phone. It comes here, with their photos and the days that suit them.', at: '[data-request]' },
    { title: 'Straight to a quote', say: 'Make a quote or a build from it, or give them a day. Their name, their address and what they wrote are already in it.', at: T('request-quote'), act: (h) => h.tap(T('request-quote')), then: '.page .card{What the client sees}' },
    {
      title: 'They can show you',
      say: 'Or they put what they would like on their home in 3D. Show it in 3D opens the build with each thing where they want it.',
      ui: { screen: 'requests' },
      at: T('request-3d'),
      act: async (h) => {
        await h.tap(T('request-3d'))
        await h.find(T('wish-bar'))
      },
      then: T('wish-bar'),
    },
    { title: 'Put it on, or leave it out', say: 'One press puts it on the drawing, wired like anything else you put there. Go through them one by one, or put them all on together.', at: T('wish-on'), act: (h) => h.tap(T('wish-on')), then: T('wish-bar') },
    {
      title: 'Let them look round',
      say: 'Give them a build and they have it in 3D, with their certificates. You choose what goes: the readings, the notes, the photos. They can change nothing.',
      act: async (h) => {
        await open('8 Orchard Road')
        h.ui({ screen: 'project', tab: 'more', moreView: 'share' })
        await h.find('.page')
      },
      then: first(T('share-account'), T('share-preview')),
    },
  ],
}

/** The last part, which is about putting things in once, and about whoever else is in the company. */
const once = (as: As | undefined): Section => ({
  id: 'once',
  title: as === 'engineer' ? 'Your company, and what you pay' : 'Your company',
  blurb: as === 'staff' || !as ? 'Your details, prices and signature, put in once' : 'Your engineers, and your details put in once',
  pages: ['screen:settings', 'screen:account'],
  steps: [
    ...(as === 'engineer'
      ? [
          { title: 'What you pay', say: 'Account shows your membership and when it is next taken. Your card, your receipts and stopping are all behind one button.', ui: { screen: 'account' as const }, at: '.card{Membership}' },
        ]
      : []),
    ...(as === 'engineer' || as === 'creator'
      ? [
          { title: 'Your engineers', say: 'Add somebody and they have all of the company’s builds on their own phone, and can sign certificates in their own name.', ui: { screen: 'account' as const }, at: T('add-engineer') },
        ]
      : []),
    { title: 'Put in once', say: 'Your name, address, registration and logo go in Settings, and from there onto every certificate, quote and printout. So do your prices, your instruments and your signature.', ui: { screen: 'settings' }, at: '.page' },
    { title: 'That is all of it', say: 'It is one job from the first phone call to the next test. Leave the demo with the cross, and everything is your own again.', ui: { screen: 'home' }, at: T('today') },
  ],
})

const made = new Map<string, Show>()
/** The demo for whoever is watching it. `reads`: they can have a board read from a photo. */
export function officeFor(as?: As, reads = false): Show {
  const who = `${as}:${reads}`
  if (!made.has(who))
    made.set(
      who,
      makeShow({
        id: 'office',
        title: 'The paperwork',
        blurb: accountsOn ? 'Your day, quotes, invoices, certificates and customers, from the first phone call to being paid.' : 'Your day, quotes, invoices and certificates, from the first phone call to being paid.',
        sections: [DAY, START, FIND, QUOTE, SHOWN, PAID, DRAWN, SUMS, CERTS, ...(reads ? [BOARD] : []), ...(accountsOn ? [CUSTOMERS] : []), once(as)],
      }),
    )
  return made.get(who)!
}
