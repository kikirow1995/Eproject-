// The demo for whoever runs the app: who uses it, on what terms, what they ask for, and what comes in.

import { B, box, first, makeShow, T, type Section } from './step'

const REED = '[data-firm]{Reed Electrical}'

const SECTIONS: Section[] = [
  {
    id: 'see-to',
    title: 'What wants seeing to',
    blurb: 'One list, with your own jobs and everybody else’s questions in it',
    steps: [
      { title: 'Welcome', say: 'This one is only for you: the people who use your app, and what they pay. Everybody in it is made up, so have a go at anything.', at: T('today') },
      { title: 'One list to work down', say: 'It starts with today, then whoever is waiting for you: a customer with a fault, a job another electrician has sent, a test that is due.', at: T('today') },
      { title: 'Deal with it there', say: 'Each line has its own button. Jo has sent you a job: Add to my jobs, and it is one of yours, drawing and all.', at: `${T('today')} button{Add to my jobs}`, act: (h) => h.tap(`${T('today')} button{Add to my jobs}`), then: T('home-jobs') },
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
      { title: 'All about one of them', say: 'Press a company for how to reach them, what they pay, their engineers and their jobs.', at: REED, act: (h) => h.tap(REED), then: '.modal' },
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
    title: 'Anybody’s jobs',
    blurb: 'Open any job of any company, to help or to check',
    set: async () => ({ screen: 'people' }),
    steps: [
      { title: 'Their jobs', say: 'Every job of every company, by name, address or who made it. Nobody else can do this.', at: '.page .seg{Their jobs}', act: (h) => h.tap('.page .seg button{Their jobs}'), then: T('their-jobs') },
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
    title: 'Films to send',
    blurb: 'One for each sort of customer, to play or to send',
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
      { title: 'Or check the lot', say: 'This goes through all of it by itself, from both sides, and says what went through.', at: T('try-check') },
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
  blurb: 'Only you see this: who uses it, letting people in free or paying, packages, requests, feedback and prices.',
  as: 'creator',
  sections: SECTIONS,
})
