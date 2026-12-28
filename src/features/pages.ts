// The app's own pages, the parts of its settings and its calculators, for Find: what each is called, what it is for, and the
// other words somebody may look for it by. Only what whoever is asking can open.

import { BadgePoundSterling, Building2, CirclePlay, CircuitBoard, ClipboardList, CloudUpload, Film, Folders, FolderInput, FolderOpen, Footprints, Gauge, Images, Inbox, LayoutTemplate, Library, ListChecks, MessageSquareWarning, NotebookText, Package, PlugZap, PoundSterling, Printer, ReceiptText, Send, Share2, SunMoon, Tags, TextQuote, UserRound, Users, Workflow, type LucideIcon } from 'lucide-react'
import { accountsOn } from '../account/config'
import type { Role } from '../account/state'
import { entered, type Found } from '../model/search'
import { useStore, type UI } from '../model/store'
import type { Project } from '../model/types'
import { openTourMenu } from '../tour/state'
import { tellUs } from './feedback'
import { jobMenu, openSettings, type SettingsPart } from './jobs'
import { CALCS } from './tools/list'

type Line = [id: string, title: string, say: string, words: string, icon: LucideIcon, go: Partial<UI> | (() => void)]

const part = (id: SettingsPart) => () => openSettings(id)

/** What there is wherever somebody is. */
const everywhere = (role?: Role): Line[] => [
  ['jobs', 'Jobs', 'Every job, in the folders you keep them in', 'list folder archive deleted bin finished booked', Folders, { screen: 'jobs' }],
  ['papers', 'Quotes and invoices', 'Every one there is, and what you are owed', 'money owing paid unpaid late accounts estimate bill payment', ReceiptText, { screen: 'papers' }],
  ['library', 'Certificates', 'Every one from every job, and what is due again', 'library reports eicr eic minor works fire alarm search bring in import', Library, { screen: 'library', libView: 'certs' }],
  ['templates', 'Certificate templates', 'What you always put, ready filled in', 'standard blank set up', LayoutTemplate, { screen: 'library', libView: 'templates' }],
  ...(role === 'creator' ? ([['people', 'People', 'Customers, engineers, and who pays what', 'members customer engineer company add let in free link invite price membership subscription package', Users, { screen: 'people' }], ['films', 'Films to send', 'A one-minute film for each sort of customer, to play or send', 'video advert advertise marketing promote watch whatsapp', Film, { screen: 'films' }]] satisfies Line[]) : []),
  ...(role
    ? ([
        ['requests', 'Requests', 'What customers have asked for', 'jobs wanted booking message answer', Inbox, { screen: 'requests' }],
        ['shared', 'Shared notes', role === 'creator' ? 'Every engineer’s notes, and what is shared with you' : 'Notes other engineers have shared with you, and yours with them', 'explained steps pass on tell show engineer', Share2, { screen: 'shared' }],
        ['account', 'Account', 'Your name, your sign-in and your team', 'password email sign out log out card payment membership subscription engineers', UserRound, { screen: 'account' }],
      ] satisfies Line[])
    : []),
  ['company', 'Your company', 'The name, address, logo and registration on everything you send', 'settings phone website letterhead niceic napit scheme details', Building2, part('company')],
  ['engineers', 'Engineers and signatures', 'Whoever designs, installs, tests and signs', 'settings sign name position team staff', Users, part('people')],
  ['instruments', 'Test instruments', 'The serial numbers that go on certificates', 'settings tester meter mft calibration multifunction', Gauge, part('instruments')],
  ['money', 'Prices and payment', 'Your hourly rate, VAT, terms and bank details', 'settings labour markup days to pay deposit sort code account number reverse charge', BadgePoundSterling, part('money')],
  ['prices', 'Your price list', 'What things cost you and how long they take to fit', 'settings materials wholesaler spreadsheet import', Tags, part('prices')],
  ['wording', 'Wording for certificates', 'What you have typed before, offered again', 'settings phrases saved text observations', TextQuote, part('certs')],
  ['looks', 'How it looks, and what it tells you', 'Light or dark, and whether it says when something looks wrong', 'settings theme bright colours sun hints warnings checks advice', SunMoon, part('looks')],
  ['device', accountsOn ? 'This device' : 'Back up, and this device', 'Backing up, putting things back, and the app on your home screen', 'settings backup restore save copy export storage space install download offline phone whose mine', CloudUpload, part('device')],
  ['feedback', 'Feedback', 'Something wrong with the app, or an idea for it', 'report bug problem fault broken help support contact', MessageSquareWarning, () => tellUs()],
  ['demos', 'Demos', 'Watch how everything is done, a part at a time', 'help guide tutorial learn show me how instructions training', CirclePlay, () => void openTourMenu()],
]

/** What there is on the job that is open. */
const onJob = (p: Project): Line[] => [
  ['details', 'Job details', 'Who it is for, where it is, and how far it has got', 'client customer address postcode phone email rename booked stage occupier', ListChecks, { tab: 'more', moreView: 'project' }],
  ...(p.only
    ? []
    : ([
        ['circuits', 'Circuits', 'Every board and what is on it', 'consumer unit fuse box schedule breaker mcb rcbo ways', CircuitBoard, { tab: 'circuits' }],
        ['supply', 'Supply and earthing', 'Ze, the fault current, the main fuse and the bonding', 'tn-s tn-c-s pme tt pscc pefc ipf tails cutout earthing conductor gas water dno mpan', PlugZap, { tab: 'circuits', supplySheet: true }],
        ['test', 'Test results', 'Every circuit, every point and every leg', 'testing readings schedule continuity insulation resistance polarity zs rcd dead live', Gauge, { tab: 'test', testView: 'schedule' }],
        ['walk', 'Walk round it', 'The building in 3D, on foot', '3d look round visit virtual', Footprints, { tab: 'model', mode: 'walk' }],
        ['assets', 'Assets', 'Every piece of equipment, its tag and when it is due', 'equipment register pat service maintenance', Package, { tab: 'assets' }],
        ['print', 'Drawings to print', 'A plan of each floor, and the chart for the board door', 'pdf paper circuit chart label print plan', Printer, { tab: 'more', moreView: 'drawings' }],
        ['lab', 'Working diagrams', 'Lighting and control circuits you can switch on and watch', 'lab two way intermediate contactor relay starter wiring diagram', Workflow, { tab: 'circuits', labId: 'home' }],
      ] satisfies Line[])),
  ['materials', p.only === 'paper' ? 'Quote and invoice' : 'Materials and prices', 'What to buy, what to charge, and the bill for it', 'quote invoice estimate cost price labour parts shopping list wholesaler', PoundSterling, { tab: 'more', moreView: 'prices' }],
  ['progress', 'Progress and daily log', 'What has been done, on which day, and for how long', 'hours time sheet diary stages percent finished', ClipboardList, { tab: 'progress' }],
  ['certs', 'Certificates on this job', 'What has been made, and starting another', 'eicr eic minor works new certificate report', Library, { tab: 'certs', certId: undefined }],
  ['notes', 'Notes', 'Notes, observations and faults, all on one page', 'to do snag waiting defect c1 c2 c3 fi remark', NotebookText, { tab: 'notes', noteShow: 'any' }],
  ['photos', 'Photos', 'Each with what it is of', 'picture camera image', Images, { tab: 'more', moreView: 'photos' }],
  ['files', 'Files on this job', 'Certificates, quotes, photos and drawings in one place', 'documents pdf download', FolderOpen, { tab: 'more', moreView: 'files' }],
  ['share', accountsOn ? 'Send it to a customer or engineer' : 'Share it with the client', 'A copy they can look round', 'share client copy link email link handover', Send, { tab: 'more', moreView: 'share' }],
  ['tidy', 'Copy it, back it up, file it away', 'And its folder, its stage, or deleting it', 'duplicate delete remove archive move folder backup', FolderInput, () => jobMenu([p.id])],
]

/** All of it for whoever is asking, with the job that is on the screen if there is one. */
export function pagesFound(role?: Role, p?: Project): Found[] {
  const { jump } = useStore.getState()
  return [
    ...(p ? onJob(p) : []),
    ...everywhere(role),
    ...CALCS.map((c): Line => [`calc-${c.id}`, c.label, c.say, `calculator tools work out ${c.also}`, c.icon, { screen: 'tools', calc: c.id }]),
  ].map(([id, title, sub, words, icon, go]) => entered({ type: 'page', group: 'app', id, title, sub, where: '', words, icon, run: typeof go === 'function' ? go : () => jump(go) }))
}
