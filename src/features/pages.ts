// The app's own pages, the parts of its settings and its calculators, for Find: what each is called, what it is for, and the
// other words somebody may look for it by. Only what whoever is asking can open.

import { Armchair, BadgePoundSterling, Building2, CirclePlay, CircuitBoard, ClipboardCheck, ClipboardList, ClipboardPlus, CloudUpload, DraftingCompass, Ellipsis, Files, Film, FlaskConical, FolderInput, FolderOpen, Folders, Footprints, Gauge, GraduationCap, House, Images, Inbox, LayoutTemplate, Library, ListChecks, type LucideIcon, MessageSquareWarning, NotebookText, Package, Plug, PlugZap, PoundSterling, Printer, ReceiptText, Send, Settings, Share2, Sparkles, SunMoon, Tags, TextQuote, UserRound, Users, Workflow, Wrench } from 'lucide-react'
import { accountsOn } from '../account/config'
import { canAsk, openAi } from '../ai/state'
import { learns, type Role, useAccount } from '../account/state'
import { entered, type Found } from '../model/search'
import { emptyPages } from '../model/share'
import { readOnly, useStore, type UI } from '../model/store'
import type { Project } from '../model/types'
import { openTourMenu } from '../tour/state'
import { useTry } from '../try/state'
import { mayMake, startExplaining } from './explaining'
import { tellUs } from './feedback'
import { jobMenu, openSettings, type SettingsPart } from './jobs'
import { openThings } from './things'
import { CALCS } from './tools/list'

type Line = [id: string, title: string, say: string, words: string, icon: LucideIcon, go: Partial<UI> | (() => void)]

const part = (id: SettingsPart) => () => openSettings(id)
const toFurnish = () => {
  useStore.getState().jump({ tab: 'model' })
  openThings()
}

/** What there is wherever somebody is. */
const everywhere = (role?: Role): Line[] => [
  ...(role && canAsk() ? ([['ai', 'Ask AI', role === 'customer' ? 'Ask anything about your build or this app' : 'Ask anything, or have a property built from photos and plans', 'claude chat bot assistant artificial intelligence help question build for me photo floor plan', Sparkles, openAi]] satisfies Line[]) : []),
  ['jobs', 'Builds', 'Every build, in the folders you keep them in', 'list folder archive deleted bin finished booked', Folders, { screen: 'jobs' }],
  ['papers', 'Documents', 'Quotes, invoices, certificates, reports and drawings by job number, and what you are owed', 'money owing paid unpaid late accounts estimate bill payment files app save folder pdf job number paperwork', Files, { screen: 'papers' }],
  ['library', 'Certificates', 'Every one from every build, and what is due again', 'library reports eicr eic minor works fire alarm emergency lighting solar pv ev charger pat danger search bring in import', Library, { screen: 'library', libView: 'certs' }],
  ['things', 'Library', 'Furniture, appliances, finishes and building parts, and what you have made of your own', 'items assets textures materials brick tile floor paint door window garage conservatory make own another like offer everybody catalogue', Armchair, { screen: 'things', thingId: undefined }],
  ['templates', 'Certificate templates', 'What you always put, ready filled in', 'standard blank set up', LayoutTemplate, { screen: 'library', libView: 'templates' }],
  ...(learns(useAccount.getState().me) ? ([['learning', 'Learning', 'Lessons in the trade, a slide at a time, on builds of the app’s own', 'learn lesson train teach apprentice how to course slides test install fault', GraduationCap, { screen: 'learning', lesson: undefined, slide: undefined }]] satisfies Line[]) : []),
  ...(role === 'creator' ? ([['people', 'People', 'Customers, engineers, and who pays what', 'members customer engineer company add let in free link invite price membership subscription package', Users, { screen: 'people' }], ['films', 'Films and builds', 'A one-minute film for each sort of customer, to play or send, and the finished build behind it', 'video advert advertise marketing promote watch whatsapp example finished house site office', Film, { screen: 'films' }]] satisfies Line[]) : []),
  ...(role === 'creator' && !useTry.getState().on ? ([['try', 'Try it out', 'Be any of the people the app is for, all of them made up, and press everything through', 'test check every membership customer engineer electrician employee pretend practice account paid free', FlaskConical, { screen: 'try' }]] satisfies Line[]) : []),
  ...(role
    ? ([
        ['requests', 'Requests', 'What customers have asked for', 'jobs wanted booking message answer', Inbox, { screen: 'requests' }],
        ['shared', 'Shared jobs and notes', role === 'creator' ? 'Every engineer’s jobs and notes, and what is shared with you' : 'Jobs and notes other engineers have shared with you, and yours with them', 'explained steps scenes pass on tell show engineer', Share2, { screen: 'shared' }],
        ['account', 'Account', 'Your name, your sign-in and your team', 'password email sign out log out card payment membership subscription engineers ai credit top up switch off claude', UserRound, { screen: 'account' }],
      ] satisfies Line[])
    : []),
  ['company', 'Your company', 'The name, address, logo and registration on everything you send', 'settings phone website letterhead niceic napit scheme details', Building2, part('company')],
  ['engineers', 'Engineers and signatures', 'Whoever designs, installs, tests and signs', 'settings sign name position team staff', Users, part('people')],
  ['instruments', 'Test instruments', 'The serial numbers that go on certificates', 'settings tester meter mft calibration multifunction', Gauge, part('instruments')],
  ['money', 'Prices and payment', 'Your hourly rate, VAT, terms and bank details', 'settings labour markup days to pay deposit sort code account number reverse charge', BadgePoundSterling, part('money')],
  ['prices', 'Your price list', 'What things cost you and how long they take to fit', 'settings materials wholesaler spreadsheet import', Tags, part('prices')],
  ['wording', 'Wording for certificates', 'What you have typed before, offered again', 'settings phrases saved text observations', TextQuote, part('certs')],
  ['looks', 'How it looks, and what it tells you', 'Light or dark, and whether things are pointed out on the drawing', 'settings theme bright colours sun hints warnings checks advice wrong', SunMoon, part('looks')],
  ['device', accountsOn ? 'This device' : 'Back up, and this device', 'Backing up, putting things back, and the app on your home screen', 'settings backup restore save copy export import bring in files storage space install download offline phone whose mine', CloudUpload, part('device')],
  ['feedback', 'Feedback', 'Something wrong with the app, or an idea for it', 'report bug problem fault broken help support contact', MessageSquareWarning, () => tellUs()],
  // not while the app is tried out as somebody made up: a demo has a made-up world of its own
  ...(useTry.getState().on ? [] : ([['demos', 'Demos', 'Watch how everything is done, a part at a time', 'help guide tutorial learn show me how instructions training', CirclePlay, () => void openTourMenu()]] satisfies Line[])),
]

/** What there is on the job that is open. */
const onJob = (p: Project): Line[] => [
  ['work', 'Jobs on this build', 'What is to be done here, shown scene by scene on the drawing', 'new job work task scenes cut scene steps explain show instructions to do engineer folder', ClipboardCheck, { tab: 'jobs' }],
  ['details', 'Build details', 'Who it is for, where it is, and how far it has got', 'client customer address postcode phone email rename booked stage occupier', ListChecks, { tab: 'more', moreView: 'project' }],
  ...(p.only
    ? []
    : ([
        ['circuits', 'Circuits', 'Every board and what is on it', 'consumer unit fuse box schedule breaker mcb rcbo ways', CircuitBoard, { tab: 'circuits' }],
        ['supply', 'Supply and earthing', 'Ze, the fault current, the main fuse and the bonding', 'tn-s tn-c-s pme tt pscc pefc ipf tails cutout earthing conductor gas water dno mpan', PlugZap, { tab: 'circuits', supplySheet: true }],
        ['test', 'Test results', 'Every circuit, every point and every leg', 'testing readings schedule continuity insulation resistance polarity zs rcd dead live', Gauge, { tab: 'test', testView: 'schedule' }],
        ['walk', 'Walk round it', 'The building in 3D, on foot', '3d look round visit virtual teleport', Footprints, { tab: 'model', mode: 'walk' }],
        ['assets', 'Assets', 'Every piece of equipment, its number and when it is due, and the furniture', 'equipment register pat service maintenance tag code appliance furniture chairs tables list', Package, { tab: 'assets' }],
        // not in a copy that is only to be looked at
        ...(readOnly(useStore.getState()) ? [] : ([['furnish', 'Furniture and appliances', 'Put them in by picture, on the plan, in 3D or on foot', 'furnish fit out add sofa settee chair table desk bed wardrobe shelves worktop units rug curtains plant fridge washing machine computer racking library menu', Armchair, toFurnish]] satisfies Line[])),
        ['pat', 'PAT testing', 'Round what plugs in with the tester, room by room', 'portable appliance testing appliances equipment plug fuse class round test', Plug, { tab: 'assets', pat: 'round' }],
        ['print', 'Drawings to print', 'A plan of each floor, and the chart for the board door', 'pdf paper circuit chart label print plan', Printer, { tab: 'more', moreView: 'drawings' }],
        ['lab', 'Working diagrams', 'Lighting and control circuits you can switch on and watch', 'lab two way intermediate contactor relay starter wiring diagram', Workflow, { tab: 'circuits', labId: 'home' }],
      ] satisfies Line[])),
  ['materials', p.only === 'paper' ? 'Quote and invoice' : 'Materials and prices', 'What to buy, what to charge, and the bill for it', 'quote invoice estimate cost price labour parts shopping list wholesaler', PoundSterling, { tab: 'more', moreView: 'prices' }],
  ['progress', 'Progress and daily log', 'What has been done, on which day, and for how long', 'hours time sheet diary stages percent finished', ClipboardList, { tab: 'progress' }],
  ['certs', 'Certificates on this build', 'What has been made, and starting another', 'eicr eic minor works fire alarm emergency lighting solar pv ev charger pat danger new certificate report', Library, { tab: 'certs', certId: undefined }],
  ['notes', 'Notes', 'Notes, observations and whatever looks wrong, all on one page', 'to do snag waiting defect c1 c2 c3 fi remark faults warnings checks wrong', NotebookText, { tab: 'notes', noteShow: 'any' }],
  ['photos', 'Photos', 'Each with what it is of', 'picture camera image', Images, { tab: 'more', moreView: 'photos' }],
  ['files', 'Files on this build', 'Certificates, quotes, photos and drawings in one place', 'documents pdf download', FolderOpen, { tab: 'more', moreView: 'files' }],
  ['share', accountsOn ? 'Send it to a customer or engineer' : 'Share it with the client', 'A copy they can look round', 'share client copy link email link handover', Send, { tab: 'more', moreView: 'share' }],
  ['tidy', 'Copy it, back it up, file it away', 'And its folder, its stage, or deleting it', 'duplicate delete remove archive move folder backup', FolderInput, () => jobMenu([p.id])],
]

/** What a customer has: a few pages of their own, and what there is to see on the build that they have open. */
const forCustomer = (p?: Project): Line[] => {
  const none = p ? emptyPages(p) : []
  const seen = (tab: string, l: Line): Line[] => (none.includes(tab) ? [] : [l])
  return [
    ...(p
      ? ([
          ['walk', 'Walk round it', 'The building in 3D, on foot', '3d look round visit virtual teleport', Footprints, { tab: 'model', mode: 'walk' }],
          ...seen('circuits', ['circuits', 'Fuse board', 'What each fuse is for', 'circuits consumer unit fuse box breaker trip switch', CircuitBoard, { tab: 'circuits' }]),
          ...seen('test', ['test', 'Readings', 'What was measured, and what it means', 'test results tested', Gauge, { tab: 'test', testView: 'schedule' }]),
          ...seen('certs', ['certs', 'Certificates', 'For this build', 'eicr eic minor works report', Library, { tab: 'certs', certId: undefined }]),
          ...seen('assets', ['assets', 'Assets', 'The equipment there is, when it is due to be looked at, and the furniture', 'equipment register service maintenance number code appliance furniture chairs tables list', Package, { tab: 'assets' }]),
          // theirs as well: what they would like done goes here, whether or not there is anything on it yet
          ...(none.includes('jobs') && (p.shared?.look || p.only) ? [] : ([['work', 'Jobs on this build', 'What you would like done, and what you have been shown', 'new job work request ask explain scenes show electrician steps', ClipboardCheck, { tab: 'jobs' }]] satisfies Line[])),
          ...seen('notes', ['notes', 'Notes', 'What your electrician has noted down', 'observation fault remark', NotebookText, { tab: 'notes', noteShow: 'any' }]),
        ] satisfies Line[])
      : []),
    ...everywhere('customer').filter(([id]) => ['ai', 'requests', 'account', 'feedback', 'demos'].includes(id)),
  ]
}
const found = (list: Line[]): Found[] => {
  const { jump } = useStore.getState()
  return list.map(([id, title, sub, words, icon, go]) => entered({ type: 'page', group: 'app', id, title, sub, where: '', words, icon, run: typeof go === 'function' ? go : () => jump(go) }))
}

/** All of it for whoever is asking, with the job that is on the screen if there is one. */
export function pagesFound(role?: Role, p?: Project): Found[] {
  if (role === 'customer') return found(forCustomer(p))
  return found([
    ...(p ? onJob(p) : []),
    ...everywhere(role),
    ...CALCS.map((c): Line => [`calc-${c.id}`, c.label, c.say, `calculator tools work out ${c.also}`, c.icon, { screen: 'tools', calc: c.id }]),
  ])
}

/** The buttons of the menu, and the three ways of looking at a drawing: nobody looks for these, but they are gone to by name. */
const onMenu = (role?: Role, p?: Project): Line[] => [
  ['home', 'Home', '', '', House, { screen: 'home' }],
  ...(role === 'customer'
    ? []
    : ([
        ['settings', 'Settings', '', '', Settings, () => openSettings()],
        ['tools', 'Calculators', '', '', Wrench, { screen: 'tools', calc: undefined }],
      ] satisfies Line[])),
  // two pages go by this word: what is charged for work, which everybody has, and what people pay to use the app
  ...(role === 'creator' ? ([['fees', 'Prices', '', '', Users, () => void (__ACCOUNTS__ && import('../account/people').then((m) => m.openPeople('prices')))]] satisfies Line[]) : []),
  ...(p && !p.only
    ? ([
        ['plan', 'Plan', '', '', DraftingCompass, { tab: 'model', mode: '2d', face: 'plan' }],
        ['3d', '3D', '', '', DraftingCompass, { tab: 'model', mode: '3d' }],
      ] satisfies Line[])
    : []),
  ...(p ? ([['more', 'More', '', '', Ellipsis, { tab: 'more', moreView: 'menu' }]] satisfies Line[]) : []),
  // what is part of a page, or a tool, and goes by a name of its own
  ...(p && role !== 'customer' ? ([['faults', 'Faults', '', '', NotebookText, { tab: 'notes', noteShow: 'fault' }]] satisfies Line[]) : []),
  ...(p && mayMake(p, readOnly(useStore.getState()), role) ? ([['explain', 'New job', '', '', ClipboardPlus, () => startExplaining()]] satisfies Line[]) : []),
  ...(role === 'creator' ? ([['asked', 'To look at', '', '', Armchair, () => void import('./things/shown').then((m) => m.toLibrary('asked'))]] satisfies Line[]) : []),
]
/** What the menu and the pages themselves call some of them, where that is shorter. */
const SHORT: Record<string, string | ((p?: Project, role?: Role) => string)> = {
  prices: (_p, role) => (role === 'creator' ? 'fees' : 'prices'),
  quotes: 'papers',
  'quotes and invoices': 'papers',
  invoices: 'papers',
  quote: (p) => (p ? 'materials' : 'papers'),
  certs: (p) => (p ? 'certs' : 'library'),
  library: 'things',
  templates: 'templates',
  readings: 'test',
  walk: 'walk',
  model: 'plan',
  'look round': 'plan',
  photos: 'photos',
  shared: 'shared',
  films: 'films',
  board: 'circuits',
  jobs: (p) => (p ? 'work' : 'jobs'),
  // the button is at the top of it
  'new job': (p) => (p ? 'explain' : 'home'),
  'new build': 'home',
}
/** The page that goes by these words, as the menu has it or by its own title. */
export function pageCalled(words: string, role?: Role, p?: Project): Found | undefined {
  const same = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const want = same(words)
  if (!want) return undefined
  const all = [...found(onMenu(role, p)), ...pagesFound(role, p)]
  const by = SHORT[want]
  const id = typeof by === 'function' ? by(p, role) : by
  return (id && all.find((f) => f.id === id)) || all.find((f) => same(f.title) === want || same(f.id) === want)
}
