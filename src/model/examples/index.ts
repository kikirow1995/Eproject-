// The app's own builds, finished: one for each sort of client that there is a film for, and the two that everybody is offered.
// Everybody and everything in them is made up. Only words are here, so that any page can list them: what makes a build is not
// loaded until it is asked for (`make`). To open one see open.ts. Every making has ids of its own, so things on one are found by name.

import { withJob } from '../job'
import { loadShelf } from '../library'
import type { ID, Project } from '../types'

/** The four that go with the films, by the films' own ids. */
export type ExampleId = 'home' | 'trade' | 'site' | 'work'

export interface Made {
  p: Project
  /** Every photo on it by its id, and which file of public/demos it is. */
  pics: Record<ID, string>
  /** The same client's other places, a job each. Only `work` has any: the eleven besides Harbour House, each here for its certificate. */
  more?: Project[]
}

export interface Example {
  id: ExampleId | 'house' | 'plots'
  /** Who it is for: the films' own words. */
  who: string
  name: string
  /** What is in it, in a line. */
  say: string
  make(): Promise<Made>
}

/** What makes one, once the library that it is furnished out of, and what works on a job, have come as well. */
const ready = async <T>(code: Promise<T>): Promise<T> => (await Promise.all([code, loadShelf(), withJob()]))[0]

export const EXAMPLES: Example[] = [
  {
    id: 'home',
    who: 'Customers at home',
    name: '8 Orchard Road',
    say: 'A four-bedroom house with a garage, a charger and lights in the garden, tested and certified, with its quote and its invoice.',
    make: async () => (await ready(import('./house'))).orchardRoad({ finished: true }),
  },
  {
    id: 'trade',
    who: 'Engineers',
    name: '8 Orchard Road, part way',
    say: 'The same house in the middle of the job: traced from the plan, half of it tested, the certificate begun, and two things to move.',
    make: async () => (await ready(import('./house'))).orchardRoad({ finished: false }),
  },
  {
    id: 'site',
    who: 'Site developers',
    name: 'Orchard Rise',
    say: 'Eight houses on a new road, handed over: every plot tested with a certificate of its own, the street lights, and the whole of the log.',
    make: async () => (await ready(import('./site'))).orchardRise(),
  },
  {
    id: 'work',
    who: 'Commercial customers',
    name: 'Harbour House',
    say: 'Three floors of offices with a café and a car park: four boards, the fire alarm, emergency lights and chargers, and what is due when.',
    make: async () => (await ready(import('./office'))).harbourHouse(),
  },
  {
    id: 'house',
    who: 'Everybody',
    name: '14 Orchard Close',
    say: 'A house to look round and try things on, with one reading that is too high.',
    make: async () => (await ready(import('./plain'))).orchardClose(),
  },
  {
    id: 'plots',
    who: 'Everybody',
    name: 'Mill Lane Business Park',
    say: 'Two units and a gatehouse with a road, a car park and lights between them: tested, certified and handed over.',
    make: async () => (await ready(import('./plain'))).millLane(),
  },
]

export const exampleOf = (id: Example['id']): Example => EXAMPLES.find((x) => x.id === id)!
