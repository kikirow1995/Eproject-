// The demo for somebody whose electrician uses the app: their builds, what is waiting for them, and how to ask for more.
// It is also how an electrician sees what their customers get. Pat Lowe is signed in, with a house and a workshop.

import { useStore } from '../model/store'
import { B, box, makeShow, T, type Section } from './step'

/** One of Pat’s two, already open. */
const open = async (name: string) => {
  const s = useStore.getState()
  await s.openProject(s.index.find((m) => m.name === name)!.id)
}
const HOUSE = '[data-build]{8 Orchard Road}'
const WORKSHOP = '[data-build]{Workshop}'
const QUOTE = '[data-sent]{Car charger}'

const SECTIONS: Section[] = [
  {
    id: 'home',
    title: 'Your first page',
    blurb: 'What is waiting for you, your builds, and your electrician',
    pages: ['screen:home'],
    steps: [
      { title: 'Welcome', say: 'This is what you see when you sign in. Pat, the house and the electrician here are all made up, so have a go at anything: your own is not touched.', at: '.page h1' },
      { title: 'Waiting for you', say: 'Anything that needs an answer from you comes first: a quote to say yes or no to, or an invoice to pay.', at: T('my-papers') },
      { title: 'What you have asked for', say: 'Then the things you have asked your electrician for, and the day they are coming.', at: T('asked') },
      { title: 'Your builds', say: 'Each place they have put in for you, with how its last test went and when the next one is due.', at: T('builds') },
      { title: 'Your electrician', say: 'And who looks after it all. Ring them or write to them from here.', at: T('electrician') },
    ],
  },
  {
    id: 'look',
    title: 'Look round in 3D',
    blurb: 'Walk through your home, room by room, and see where the cables run',
    pages: ['tab:model'],
    steps: [
      { title: 'In at the front door', say: 'Look round puts you in the hall. Push the stick, or use the arrow keys, to walk. Drag to look about you.', at: T('look-round'), act: async (h) => {
          await h.tap(T('look-round'))
          await h.find('.show-round')
        }, then: '.show-round' },
      {
        title: 'Room by room',
        say: 'Or be shown round. The arrows take you to each room in turn, and say what there is in it.',
        at: '.show-round',
        act: async (h) => {
          for (let n = 0; n < 3; n++) {
            await h.tap('[aria-label="Next room"]')
            await h.wait(1300)
          }
        },
      },
      {
        title: 'Where the cables run',
        say: 'Turn off “As it will look” and you see every cable in the walls and over the ceilings. Worth a look before you drill.',
        at: T('more-3d'),
        act: async (h) => {
          await h.tap(T('more-3d'))
          await h.tap(B('As it will look'))
        },
        then: '',
      },
    ],
  },
  {
    id: 'switch',
    title: 'When something goes off',
    blurb: 'Which switch in the fuse board works what',
    pages: ['tab:circuits', 'tab:test'],
    set: async () => {
      await open('8 Orchard Road')
      return { screen: 'project', tab: 'circuits' }
    },
    steps: [
      { title: 'Your fuse board', say: 'When something goes off, look here. These are the switches as they are on your wall, with what each of them is for.', at: T('fuse-board') },
      { title: 'What is on one', say: 'Press one for everything that goes off with it, room by room. Show me where puts it on the plan, and It keeps going off asks for help.', at: '[data-circuit]{ground floor}', act: (h) => h.tap('[data-circuit]{ground floor}'), then: '.modal' },
    ],
  },
  {
    id: 'certs',
    title: 'Your certificates',
    blurb: 'Kept in one place, with when the next test is due',
    pages: ['tab:certs'],
    steps: [
      { title: 'With each build', say: 'Certificates opens the ones for that place. They are there for good: for a buyer, a tenant or an insurer.', at: `${HOUSE} button{Certificates}`, act: (h) => h.tap(`${HOUSE} button{Certificates}`), then: '.cx-card' },
      { title: 'To read or to keep', say: 'PDF opens it here. From there you can save it, print it or send it on to somebody.', at: '.cx-card button{PDF}', act: async (h) => {
          await h.tap('.cx-card button{PDF}')
          await h.find('.pdf-view')
        }, then: '.pdf-view' },
      {
        title: 'When one is nearly due',
        say: 'Back on the first page, the workshop is due for its next test. Ask for a test puts it to your electrician, with the date filled in.',
        ui: { screen: 'home' },
        at: `${WORKSHOP} button{Ask for a test}`,
      },
    ],
  },
  {
    id: 'quote',
    title: 'A quote',
    blurb: 'Read it, say yes, or change your mind',
    pages: ['screen:papers'],
    steps: [
      { title: 'Read it first', say: 'Look at it opens the quote just as your electrician wrote it, with what is in it and how long the price stands.', at: `${QUOTE} button{Look at it}`, act: async (h) => {
          await h.tap(`${QUOTE} button{Look at it}`)
          await h.find('.pdf-view')
        }, then: '.pdf-view' },
      {
        title: 'Say yes',
        say: 'Accept it, and your electrician knows at once. Nothing is paid here: they get in touch with you about a day.',
        at: `${QUOTE} button{Accept it}`,
        act: async (h) => {
          await h.tap('.pdf-view [aria-label="Close"] || .pdf-view button{Close}')
          await h.tap(`${QUOTE} button{Accept it}`)
        },
        then: T('my-papers-rest'),
      },
      { title: 'Changed your mind?', say: 'It is kept with your other quotes and invoices, and you can change your answer. Paid invoices stay here too, for your records.', at: T('my-papers-rest') },
    ],
  },
  {
    id: 'ask',
    title: 'Ask for something',
    blurb: 'New work, a fault, or a test, without a phone call',
    pages: ['screen:requests'],
    steps: [
      { title: 'What do you need?', say: 'New work, something that is wrong, or a test. Your electrician sees it when they next open the app.', at: T('ask'), act: (h) => h.tap(T('ask')), then: T('ask-kinds') },
      {
        title: 'Say what is wrong',
        say: 'A few words will do. You can put photos with it, and leave a number to ring.',
        at: `${T('ask-kinds')} button{Something is wrong}`,
        act: async (h) => {
          await h.tap(`${T('ask-kinds')} button{Something is wrong}`)
          await h.type(box('What is wrong?'), 'The light over the stairs will not come on')
        },
        then: '.modal',
      },
      { title: 'Send it', say: 'It goes straight to them. If it cannot wait, there is a button at the top to ring them as well.', at: T('ask-send'), act: (h) => h.tap(T('ask-send')), then: '' },
      { title: 'See how it is getting on', say: 'Requests shows where each one has got to, what they have said, and the day they are coming. That day goes in your own calendar with one press.', ui: { screen: 'requests' }, at: '[data-request]' },
    ],
  },
  {
    id: 'pay',
    title: 'What you pay',
    blurb: 'Your membership, your details, and how to stop',
    pages: ['screen:account'],
    steps: [
      { title: 'Your membership', say: 'Account shows what you pay and when it is next taken. If your electrician has let you in free, it says so.', ui: { screen: 'account' }, at: '.card{Membership}' },
      { title: 'Stop when you like', say: 'Card, receipts and stopping is all behind this one button. Your quotes and invoices stay with you, whether you pay or not.', at: B('Card, receipts') },
      { title: 'That is all of it', say: 'Everything your electrician does for you ends up here, on any phone or computer you sign in on. Leave the demo with the cross, and it is your own again.', ui: { screen: 'home' }, at: T('builds') },
    ],
  },
]

export const CUSTOMER = makeShow({
  id: 'customer',
  title: 'Your builds',
  blurb: 'Look round your home in 3D, find your certificates, say yes to a quote, and ask for something.',
  as: 'customer',
  sections: SECTIONS,
})

/** How the same demo is offered to an electrician. */
export const THEIRS = { ...CUSTOMER, title: 'What your customers see', blurb: 'The app as a customer has it: their home in 3D, their certificates, your quotes, and asking you for something.' }
