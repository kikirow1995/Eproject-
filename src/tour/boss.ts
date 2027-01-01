// The demo for whoever runs the app: who uses it, on what terms, what they ask for, and what comes in.

import { B, box, first, makeShow, T, type Section } from './step'

const REED = '[data-firm]{Reed Electrical}'

const SECTIONS: Section[] = [
  {
    id: 'see-to',
    title: 'What wants seeing to',
    blurb: 'One list, with your own builds and everybody else’s questions in it',
    steps: [
      { title: 'Welcome', say: 'This one is only for you: the people who use your app, and what they pay. Everybody in it is made up, so have a go at anything.', at: T('today') },
      { title: 'One list to work down', say: 'It starts with today, then whoever is waiting for you: a customer with a fault, a build another electrician has sent, a test that is due.', at: T('today') },
      { title: 'Deal with it there', say: 'Each line has its own button. Jo has sent you a build: Add to my builds, and it is one of yours, drawing and all.', at: `${T('today')} button{Add to my builds}`, act: (h) => h.tap(`${T('today')} button{Add to my builds}`), then: T('home-jobs') },
    ],
  },
  {
    id: 'people',
    title: 'Everybody who uses it',
    blurb: 'Companies and customers, and whether they pay',
    pages: ['screen:people'],
    set: async () => ({ screen: 'people' }),
    steps: [
      { title: 'People', say: 'Every company of electricians that uses your app, how many engineers it has, and whether it pays.', at: T('firms') },
      { title: 'All about one of them', say: 'Press a company for how to reach them, what they pay, their engineers and their builds.', at: REED, act: (h) => h.tap(REED), then: '.modal' },
      {
        title: 'Free or paying is up to you',
        say: 'Change it whenever you like. Let somebody in free and their payments stop that day, and they keep everything.',
        at: '.modal .seg{Pays}',
        act: async (h) => {
          await h.tap('.modal .seg button{Free}')
          await h.tap(B('Let them in free'))
        },
      },
      {
        title: 'Customers',
        say: 'The same for customers: what they have been given to look at, what they pay, and whose next test is coming up.',
        ui: { screen: 'people' },
        at: '.page .seg{Customers}',
        act: async (h) => {
          await h.tap('.modal [aria-label="Close"]')
          await h.tap('.page .seg button{Customers}')
        },
        then: T('customers'),
      },
    ],
  },
  {
    id: 'let-in',
    title: 'Let somebody in',
    blurb: 'Free or paying, with a link you send them yourself',
    set: async () => ({ screen: 'people' }),
    steps: [
      {
        title: 'Add someone',
        say: 'Say you are at Morgan’s house, and they would like their certificates on their phone. Put in their name and email.',
        at: T('add-person'),
        act: async (h) => {
          await h.tap(T('add-person'))
          await h.tap('.modal .seg button{A customer}')
          await h.type(box('Name'), 'Morgan Price')
          await h.type(box('Email'), 'morgan.price@example.com')
        },
        then: '.modal',
      },
      { title: 'You choose, each time', say: 'Nobody is let in free, or asked to pay, unless you say so.', at: '.modal .pair', act: (h) => h.tap(T('let-in-free')) },
      { title: 'Their own link', say: 'Send it by text, WhatsApp or email, there and then. They choose a password, and they are in.', at: T('make-link'), act: (h) => h.tap(T('make-link')), then: T('send-link') },
    ],
  },
  {
    id: 'package',
    title: 'A price of their own',
    blurb: 'Regular testing, or looking after the place, for so much a month',
    set: async () => ({ screen: 'people' }),
    steps: [
      {
        title: 'A package',
        say: 'Ali rents out a café and pays £25 a month. It covers the testing, and the membership is part of it.',
        at: '.page .seg{Customers}',
        act: async (h) => {
          await h.tap('.page .seg button{Customers}')
          await h.tap('[data-person]{Ali Khan}')
        },
        then: '.modal section{Package}',
      },
      { title: 'When it has been tested', say: 'It has been tested moves the next one on by itself. You are told again when that is coming up, so nobody is forgotten.', at: B('It has been tested', '.modal') },
      {
        title: 'Offer one',
        say: 'Offer the same to anybody, at whatever price you agree. It shows on their Account page for them to take.',
        at: '.modal section{Package}',
        act: async (h) => {
          await h.tap('.modal [aria-label="Close"]')
          await h.tap('[data-person]{Dee Walsh}')
          await h.tap(T('their-package'))
          await h.type(box('Price a month'), '15')
        },
        then: '.modal',
      },
    ],
  },
  {
    id: 'jobs',
    title: 'Anybody’s builds',
    blurb: 'Open any build of any company, to help or to check',
    set: async () => ({ screen: 'people' }),
    steps: [
      { title: 'Their builds', say: 'Every build of every company, by name, address or who made it. Nobody else can do this.', at: '.page .seg{Their builds}', act: (h) => h.tap('.page .seg button{Their builds}'), then: T('their-jobs') },
      { title: 'Open one', say: 'You see all of it, as they do. Anything you change is saved to their company, so you can put something right for them.', at: '[data-job]{Mill Lane Business Park}', act: (h) => h.tap('[data-job]{Mill Lane Business Park}'), then: T('theirs') },
    ],
  },
  {
    id: 'asked',
    title: 'What customers ask for',
    blurb: 'From a request to a day in the diary',
    pages: ['screen:requests'],
    set: async () => ({ screen: 'requests' }),
    steps: [
      { title: 'Requests', say: 'What your customers have asked for, the ones to answer first. New work comes to you, even on a build that one of your engineers made, unless they choose the engineer.', at: '[data-request]' },
      { title: 'Say yes to a day', say: 'The days that would suit them have a button each. Press one and it is agreed: they see it, the job is booked in, and it is in your calendar. Undo takes it back.', at: T('say-yes-day') },
      { title: 'Or offer them others', say: 'If you cannot do theirs, tap the days that you can. What you have on already is marked. They choose one, and you are told which.', at: T('set-day'), act: (h) => h.tap(T('set-day')), then: '.modal' },
    ],
  },
  {
    id: 'said',
    title: 'What people say about it',
    blurb: 'Problems, ideas and questions, and your answers',
    pages: ['screen:feedback'],
    set: async () => ({ screen: 'feedback' }),
    steps: [
      { title: 'Feedback', say: 'Anybody can tell you about a problem or an idea from inside the app. It comes here with the page they were on.', at: '[data-feedback]' },
      {
        title: 'Answer them',
        say: 'They see what you say, and where it has got to.',
        at: '[data-feedback] button{Answer}',
        act: async (h) => {
          await h.tap('[data-feedback] button{Answer}')
          await h.type(box('Your answer'), 'Good idea. I will have that done this month.')
        },
        then: '.modal',
      },
    ],
  },
  {
    id: 'films',
    title: 'Films and builds',
    blurb: 'A film to send to each sort of customer, and the build that is in it',
    pages: ['screen:films'],
    set: async () => ({ screen: 'films' }),
    steps: [
      { title: 'Four short films', say: 'One for customers at home, one for engineers, one for site developers and one for commercial customers. Press a picture to play it.', at: T('films') },
      { title: 'Send one to anybody', say: 'By text, WhatsApp or email, or copy the link. The words are ready, and you can change them. They need no account to watch it.', at: '[data-film="home"] button{Send it…}', act: (h) => h.tap('[data-film="home"] button{Send it…}'), then: '.modal' },
      {
        title: 'So they can reach you',
        say: 'Switch this on and your name, logo, phone, email and website are under each film, for whoever opens the link.',
        at: T('films'),
        act: (h) => h.tap('.modal [aria-label="Close"]'),
        then: T('film-card'),
      },
      {
        title: 'And the build in each',
        say: 'Under each film is the build that is in it, finished: a home, a street of new houses, a block of offices, and one half way for engineers. Open the build to walk round it. Nothing that you change there is saved.',
        at: '[data-build="home"]',
        act: async (h) => {
          await h.tap('[data-build="home"] button{Open the build}')
          await h.find(T('example'))
        },
        then: T('example'),
      },
      {
        title: 'As they see it',
        say: 'This is what that customer would have in front of them, to show on your own screen. Keep a copy puts one with your own builds, to try things on.',
        at: `${T('example')} button{As they see it}`,
        act: async (h) => {
          await h.tap(`${T('example')} button{As they see it}`)
          await h.find(`${T('example')} button{Back to the build}`)
        },
        then: T('example'),
      },
    ],
  },
  {
    id: 'library',
    title: 'The library',
    blurb: 'All there is to put in, and what somebody wants everybody to have',
    pages: ['screen:things'],
    set: async () => ({ screen: 'things' }),
    steps: [
      { title: 'All there is to put in', say: 'Nearly two thousand things, each with a picture: items, assets that plug in, finishes and building parts. Open one to put it in a build, or to make one like it in another size or other colours.', at: '.lib-bar .seg' },
      { title: 'What waits for you', say: 'What another company makes is only theirs, until they want everybody to have it. Then it comes to you, under To look at. Jo has sent you one.', at: '.lib-which button{To look at}', act: (h) => h.tap('.lib-which button{To look at}'), then: '.lib-ask' },
      { title: 'Look at it first', say: 'Turn it round, and see how big it is and whose it is. Nobody else has it before you say yes.', at: '.lib-ask', act: (h) => h.tap('.lib-ask'), then: '.lib-see' },
      {
        title: 'Then yes or no',
        say: 'A few words go with the answer, if you like. With a yes everybody has a copy, without the name of whoever made it. You can take it away from them again.',
        at: '.lib-answer',
        act: async (h) => {
          await h.type('.lib-answer textarea', 'Just what a workshop wants.')
          await h.tap('.lib-answer button{Yes, everybody}')
        },
        then: '.lib-asked .empty',
      },
    ],
  },
  {
    id: 'learning',
    title: 'Learning',
    blurb: 'Lessons for whoever is learning with you, each for you to say yes to',
    pages: ['screen:learning'],
    set: async () => ({ screen: 'learning' }),
    steps: [
      { title: 'Lessons', say: 'Short lessons for the engineers who work with you. Those under To approve are waiting for you, and nobody else sees one before you say yes.', at: '.learn-page .seg' },
      {
        title: 'Go through one',
        say: 'Each is a few slides on one of the app’s own builds, with figures that the app has worked out and something to answer. Try it opens the build at the same place.',
        at: '.learn-open',
        act: async (h) => {
          await h.tap('.learn-open')
          await h.tap('.lesson-next')
        },
        then: '.lesson-say',
      },
      {
        title: 'Say yes or no',
        say: 'If it is not right, press No and say why. You can ask the AI to write one, and so can whoever works with you: each of those waits here for you as well.',
        at: '.lesson button{Say yes or no}',
        act: async (h) => {
          await h.tap('.lesson button{Say yes or no}')
          await h.tap('.lesson-answer button{Yes, use it}')
          await h.look('.learn-page .seg')
        },
        // on a phone what has come of it is said over the top of the page
        then: first('.toast', '.learn-page .seg'),
      },
    ],
  },
  {
    id: 'try',
    title: 'Try it out yourself',
    blurb: 'Be any of the people the app is for, and press everything',
    pages: ['screen:try'],
    set: async () => ({ screen: 'try' }),
    steps: [
      { title: 'Be anybody', say: 'Every sort of person who uses the app, all of them made up. Be one of them, press everything, then be the next one along. None of it reaches anybody real.', at: T('try-people') },
      { title: 'What there is to try', say: 'Each has a list of what to do as them, and what works is ticked. If something does not, write it down there: all of it can come to you as feedback once you stop.', at: '[data-person="owner"]', act: (h) => h.tap('[data-person="owner"] button{What there is to try}'), then: '[data-person="owner"] .try-task' },
      { title: 'Or check them all', say: 'This goes through what can be done without pressing anything, as each person in turn, and says what went through.', at: T('try-check') },
    ],
  },
  {
    id: 'prices',
    title: 'What you charge',
    blurb: 'Your prices, and what comes in each month',
    set: async () => ({ screen: 'people' }),
    steps: [
      { title: 'What comes in', say: 'What everybody who pays comes to in a month, and how many of them there are.', at: '.page .seg{Prices}', act: (h) => h.tap('.page .seg button{Prices}'), then: '.page :has(> .price-big)' },
      { title: 'Change a price', say: 'Put in a new one and save it. It is for whoever joins from then on: anybody already paying stays at the price they joined at.', at: first('.page .field{Customer, a month}', '.page .grid') },
      { title: 'That is all of it', say: 'It all follows your own sign-in, so it is on your phone too. Leave the demo with the cross, and everything is your own again.', ui: { screen: 'home' }, at: T('today') },
    ],
  },
]

export const BOSS = makeShow({
  id: 'boss',
  title: 'Running the app',
  blurb: 'Only you see this: who uses it and what they pay, requests and feedback, films and builds, the library, lessons, and trying it all out.',
  as: 'creator',
  sections: SECTIONS,
})
