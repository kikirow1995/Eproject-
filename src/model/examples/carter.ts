// The company whose work the example builds are: Carter Electrical, which is made up, and is the one in the demos as well.
// (tour/firm.ts makes the whole of it, with its jobs. Only what goes on a build is here, and examples.test.ts sees that the two say the same.)

import { ALEX, ROBIN } from '../../tour/firm'
import { defaultTrade } from '../quote'
import { defaultSettings } from '../store'
import type { ID, Settings, Trade } from '../types'

export const CARTER: Settings['company'] = { name: 'Carter Electrical', address: '2 Market Place\nWestbury', postcode: 'BA13 3ZZ', phone: '01632 960 100', email: 'office@carter.example', website: 'carter.example', scheme: '', registration: 'EX 10442', logo: '' }

/** What Alex Carter's account goes by in the made-up company that can be tried out: the papers on a build are in Alex's name, so they are nobody else's to be paid for. */
export const ALEXS: ID = '00000000-0000-4000-8000-000000000011'

/** Alex's signature. */
export const SIGNED =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAOYAAABMBAMAAACLw9YAAAAAMFBMVEUWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlQWIlRvOfnnAAAAEHRSTlMAESIzRFVmd4iZqrvM3e7/dpUBFQAABUFJREFUeNrtmG1sU1UYx3/3tuvabs7iFkIQ1sIkhOikOoxGIq9KiCFQXaKGBBkvJgjyGj4oIa6GxIQAbpqIhgmbb4sayaYmIoO5QmIwMCxEgWGAUgShBml1Dsa22+OHu7X3tt1222z71OdLT57ec/7P+/OcA1nKUpayNABZzg07hJzImGL1jLiebc7TI62n9cbfE0dazaku6+2RxjyA5W4S07Sl9eDyYYPM9WHuSWSaW4QQ0Q3DZ1rkqCPB5Q3RA6+s8ve4hwnzIEhhl563MLoJMDf8MTyQpiAQ0CtkEW+pZlccw4KZXwG06IvC+t96F5V1/W/My1yedQBVFVpWTnffcbbq/je+nLme1wEqdRE6tc7IxkPpoJh1ReguwOVHtLx9ZUaq2ZMZ177JXoCI1je5kww1o2jGpt3nAJjq05rWUCm4JxhbjiorT8e28kvLAcJaPd8sN4I5xw+j7ps4saRARLg12NeSZm0/5wQo+NUZ/7s93whm7e1rc+fcutT6S2sgkmbhU5MhL6hxZ6OBfUWrwyJ6fPOETNzZoBY92z8aRw0+NJi2CiE2uzKLIHNvE7O2x3lPDR6yAWX3dCXTOcHapf5q43764Cd8X7j6anqYmride1L9VTRyPDToAV1roCLj9PTP6o3VjjjvY0M7Ax0ZQpoVbdWVngaQDRVbs/jXcLPU2za3u28VpHDuY2MPA7KhbLNwySjkgXk6zGmh3uL1QNEe5eTuAIYxi35sNxiwH9br9axoAGnaM+Wu1vAH/lRdp1967hs16qR7BxZReuMnva9MwlWyJSB66mezON7+vck7S5JGgouLZgFMaTo+YGWQVm9M4NiUNUIcX+HQJWUyprwzfH52gpM6ZroA6diEYu+AkMsSWTOEaJujLh+Mz0dJh6wTQijq8DK/6e1HAeyRKhdgraZYbXxjmralgHw1UUvGhEPP963HOfrFtIq28vniP4CxoVX+qBdwVu8HGO+iwQ0gBS6GzycOw9KOJC0tQsSbc15sQ15iflb9CZy8CdDgRq5qBN5xfA2whd6bzvh3kRcktHpTzcbkFNuumd7tsWZi9yWK5gFqmoGcTmBpBUjXOQFwlirVKseA3Fn6fYc2pppsuzQGjAlpvaz/auYNgO37gfx2oNYN9iDnAbnd1qnKWQ1YdZhPXPCk6isrNLexaCzklUI95s6/APIjQFkz4L4Mk5YiAJOofx2AZRsAocka6bXvVqZs/X4N1xxby526j3LafIB0ehdQ6wHpJvAztAE5inqfMR0BMMUDYXRLyJ2yf5rcmiE9LmRU3zCmlJ8CzOEIyEt9QAFYrBAB5GgpAI8vAlAsfUouDt2ZfCplwtq0l075Snxc0fpFPlPgBfI9C8F+GzB1QqkLvgRmqEGb86367f3vAUjzA92b+isSD+sUuhYPGm3glnqcXmAJxS5mHgGkO5J0BtgKpqvNANKevvDf9cMLL+64pNT3f3laH9S9ncTTRvO4YD6Dsw6ka+RX4HcDhCjdAJQ6WOtZVAesjRURaVVN0xcrBrqutehy+LCm8sf9v9dNQRDGNZLjs6myVM07C2D75Nmj5PasnPbRZ+nMCDqB9sWXlVf7VksawdbpMF90wCG/KqPthCpSzefAdKF8msZcYtfnxPp4dtmjvRVkwVlADv8eOArkbkt1SmFaQ27xFf1ArykbtcomoGhvlwNggQgN1Z2+Un+Fdnq1M7O48FWzCPXqUDZUjwpSQG+VAq0Io/cLEX1/yJ8uzN0JxUmnjFQyZMppXz3aGUlSh1zZR5aylKUsZSlLWcpSAv0Pyqt8pgenADIAAAAASUVORK5CYII='

/** Where a build's own papers and certificates are numbered from, so that no two builds have the same, nor the made-up company's other jobs. */
export interface Run {
  cert: number
  quote: number
  invoice: number
}

/** The company's settings as they were when a build was priced and certified. */
export function carter(run: Run): { settings: Settings; trade: Trade } {
  const settings = defaultSettings()
  const trade: Trade = {
    ...defaultTrade(),
    rate: 48,
    vat: 20,
    vatNo: 'GB 000 0000 00',
    quoteSeq: run.quote,
    invoiceSeq: run.invoice,
    terms: 'Work to be paid for within 14 days of the invoice.',
    bank: { name: 'Carter Electrical', sort: '00-00-00', account: '00000000' },
    payTo: '',
  }
  Object.assign(settings, {
    company: CARTER,
    engineers: [
      { id: 'alex', name: ALEX.name, position: 'Electrician', signature: SIGNED },
      { id: 'robin', name: ROBIN.name, position: 'Electrician', signature: '' },
    ],
    instruments: { ...settings.instruments, mft: 'MT 40211' },
    certSeq: run.cert,
    trade,
  } satisfies Partial<Settings>)
  return { settings, trade }
}
