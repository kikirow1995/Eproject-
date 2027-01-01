// The demo for somebody whose electrician uses the app: their builds, what is waiting for them, and how to ask for more.
// It is also how an electrician sees what their customers get. Pat Lowe is signed in, with a house and a workshop.

import { placeWish } from '../model/placing'
import { useStore } from '../model/store'
import type { Placed } from '../model/types'
import { OTHER } from '../model/wishes'
import { pointOut } from './point'
import { B, box, makeShow, T, type Section, type Step } from './step'

/** One of Pat’s two, already open. */
const open = async (name: string) => {
  const s = useStore.getState()
  await s.openProject(s.index.find((m) => m.name === name)!.id)
}
/** Somewhere in the living room of the house. */
const lounge = (x: number, y: number, h: number, angle: number): Placed => {
  const b = useStore.getState().project!.buildings[0]
  return { buildingId: b.id, levelId: b.levels[0].id, x, y, h, angle }
}
/** Over the living room, looking at its back wall. */
const OVER: Step['shot'] = { from: [2.3, 6.2, -3.4], to: [2.5, 0.6, 2.9] }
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
    id: 'propose',
    title: 'Show what you would like',
    blurb: 'A socket here, a light there: put it on your home in 3D and send it',
    steps: [
      { title: 'Propose work', say: 'Would you like another socket, or a light somewhere? Propose work opens your home in 3D, with the things people ask for ready to choose.', at: `${HOUSE} button{Propose work}`, act: async (h) => {
          await h.tap(`${HOUSE} button{Propose work}`)
          await h.find('.wish-tray')
        }, then: '.wish-tray', shot: OVER },
      {
        title: 'A socket here',
        say: 'Choose what it is, then tap the spot. Put on as many as you like, and tap one to move it. You can do the same walking round, or on the plan.',
        at: '[data-kind="socket2"]',
        act: async (h) => {
          await h.tap('[data-kind="socket2"]')
          await h.wait(500)
          placeWish('socket2', lounge(4.5, 2.7, 0.45, Math.PI))
        },
        then: '',
      },
      {
        title: 'Or say it in your own words',
        say: 'For anything else, tap Something else and then the spot, and write what you would like there.',
        at: T('wish-own'),
        act: async (h) => {
          await h.tap(T('wish-own'))
          await h.wait(500)
          placeWish(OTHER, lounge(1.4, 3.94, 1.7, -Math.PI / 2))
          await h.type('.inspector textarea', 'Two lights on this wall, to read by')
        },
        then: '.inspector',
      },
      { title: 'Send it', say: 'Nobody sees any of it until you press Send. It all goes as one request, and you can put photos with it.', at: T('propose-send'), act: async (h) => {
          await h.tap(T('propose-send'))
          await h.find(T('ask-send'))
        }, then: '.modal' },
      { title: 'In the very same places', say: 'They see each thing where you put it, on their own drawing. Until they answer, you can still move something or add to it.', at: T('ask-send'), act: (h) => h.tap(T('ask-send')), then: '' },
    ],
  },
  {
    id: 'explain',
    title: 'Show a job',
    blurb: 'Go from place to place, point at each thing and say what you would like',
    steps: [
      { title: 'Scene by scene', say: 'Hard to put in one message? Request a job, then Show a job, scene by scene. Your home opens in 3D, with the first scene ready.', at: T('ask-job'), act: async (h) => {
          await h.tap(T('ask-job'))
          await h.tap(T('ask-explain'))
          await h.find(T('scene-words'))
        }, then: T('through-bar'), shot: OVER },
      { title: 'Tap what you mean', say: 'Tap a light, a socket or a room, and it shows in red. For a spot with nothing there yet, press Place first and then the wall. The picture of it takes itself.', at: T('scene-place'), act: async (h) => {
          await h.tap(T('scene-place'))
          const [b] = useStore.getState().project!.buildings
          const r = b.levels[0].rooms.find((x) => x.name === 'Living room') ?? b.levels[0].rooms[0]
          await pointOut(h, { t: 'room', id: r.id }, lounge(4.5, 2.7, 0.45, Math.PI))
        }, then: T('through-bar') },
      { title: 'Say what you would like', say: 'In your own words, in the box. Photo puts one from your phone with it. The box can be dragged to wherever it suits you, and made bigger or smaller.', at: T('scene-words'), act: async (h) => {
          await h.type(T('scene-words'), 'A double socket here for the television. The cable could come round from the one by the door')
        }, then: T('through-bar') },
      { title: 'Then the next scene', say: 'New scene keeps this one, and you go on to the next place: walk to it, or turn to the plan. Back and Next go between them, and any of them can be changed.', at: T('scene-new'), act: async (h) => {
          await h.tap(T('scene-new'))
          await h.type(T('scene-words'), 'And an outside light over the back door')
          await h.wait(500)
          await h.tap(T('scene-back'))
        }, then: '.scene-bar' },
      { title: 'Look it over and send it', say: 'Finish shows all of it. Send it, and your electrician goes through the same scenes, in the same places on their own drawing.', at: T('explain-finish'), act: async (h) => {
          await h.tap(T('explain-finish'))
          await h.find('.modal ' + T('explain-send'))
          await h.wait(900)
          await h.tap('.modal ' + T('explain-send'))
          await h.tap(T('ask-send'))
        }, then: '' },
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
        title: 'See it where it would go',
        say: 'Some quotes are for things you can see. See it in 3D takes you to each of them on your own home, before you say yes to any of it.',
        ui: { screen: 'home' },
        at: `${QUOTE} button{See it in 3D}`,
        act: async (h) => {
          await h.tap(`${QUOTE} button{See it in 3D}`)
          await h.find(T('offer-bar'))
        },
        then: T('offer-bar'),
      },
      {
        title: 'Say yes',
        say: 'Accept it, and your electrician knows at once. Nothing is paid here: they get in touch with you about a day.',
        ui: { screen: 'home' },
        at: `${QUOTE} button{Accept it}`,
        act: (h) => h.tap(`${QUOTE} button{Accept it}`),
        then: T('my-papers-rest'),
      },
      { title: 'Changed your mind?', say: 'It is kept with your other quotes and invoices, and you can change your answer. Paid invoices stay here too, for your records.', at: T('my-papers-rest') },
    ],
  },
  {
    id: 'ask',
    title: 'Request a job',
    blurb: 'New work, a fault, or a test, on a day that suits you',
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
      { title: 'Which days suit you', say: 'Tap the days that would do, the best one first, and say if it is a priority. They see that when they open it.', at: T('ask-days') },
      { title: 'Send it', say: 'It goes straight to them. If it cannot wait, there is a button at the top to ring them as well.', at: T('ask-send'), act: (h) => h.tap(T('ask-send')), then: '' },
      {
        title: 'Choose a day',
        say: 'They say yes to one of your days. If they cannot do any of them they offer you others, and you press the one you want. It is then in their calendar.',
        ui: { screen: 'requests' },
        at: T('choose-day'),
      },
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
      { title: 'Stop when you like', say: 'Receipts and stopping are behind this one button, and the card that pays is beside it. Your quotes and invoices stay with you, whether you pay or not.', at: B('Receipts, and stopping') },
      { title: 'That is all of it', say: 'Everything your electrician does for you ends up here, on any phone or computer you sign in on. Leave the demo with the cross, and it is your own again.', ui: { screen: 'home' }, at: T('builds') },
    ],
  },
]

export const CUSTOMER = makeShow({
  id: 'customer',
  title: 'Your builds',
  blurb: 'Look round your home in 3D, show what you would like and where, find your certificates, and say yes to a quote.',
  as: 'customer',
  sections: SECTIONS,
})

/** How the same demo is offered to an electrician. */
export const THEIRS = { ...CUSTOMER, title: 'What your customers see', blurb: 'The app as a customer has it: their home in 3D, their certificates, your quotes, and showing you what they would like.' }
