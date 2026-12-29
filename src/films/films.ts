// The four films about EProject, one for each sort of person it is for. The programs in films/ make them, and they are kept in
// public/films: the film, its first picture, a picture for a message with a link to it, what is said in it, and a few stills.
// Both the creator's Films page and the page that each one plays on (page.ts) come from this list, so nothing of the app is in it.

export type FilmId = 'home' | 'trade' | 'site' | 'work'

export interface Film {
  id: FilmId
  /** With stars round the part to pick out. */
  title: string
  /** Who it was made for. */
  who: string
  /** In seconds. */
  long: number
  /** What it is about, in a line. */
  about: string
  /** To go with it when it is sent. */
  words: string
  /** The same again without playing it, each beside a still from it. */
  points: { still: string; title: string; say: string }[]
}

export const FILMS: Film[] = [
  {
    id: 'home',
    title: 'Your home, made *clear*',
    who: 'Customers at home',
    long: 80,
    about: 'Everything behind your walls on your phone: what each fuse is for, your certificates, and your electrician a tap away.',
    words: 'Here is a short film about what you get with your electrics from us: your own home in 3D on your phone, what every fuse is for, your certificates, and a way to ask for work and pick the day.',
    points: [
      { still: 'one', title: 'See behind the walls', say: 'Walk round your own home in 3D, with every cable, socket and switch in its place. Press a fuse to see what it looks after.' },
      { still: 'two', title: 'Show what you would like', say: 'Put a socket here and a light there, or say what is wrong and add a photo. Then pick the days that suit you.' },
      { still: 'three', title: 'All in one place', say: 'Look over your quote and say yes with one tap. Your certificates are kept safe, and are easy to find.' },
    ],
  },
  {
    id: 'trade',
    title: 'Draw it *once*',
    who: 'Engineers',
    long: 81,
    about: 'One drawing gives you the cable runs, the calculations, the test sheet, the certificate, the quote and the invoice.',
    words: 'Here is a short film about EProject. You draw the job once, and it runs the cables, does the calculations, puts your readings on the certificate, and makes the quote and the invoice.',
    points: [
      { still: 'one', title: 'Drawn in minutes', say: 'Draw the job, or trace over the plan you were given. Drop in a socket, and its cable is routed, measured and counted.' },
      { still: 'two', title: 'Worked out as you go', say: 'Volt drop, Zs and cable size to BS 7671, on every circuit, while you are still deciding where things go.' },
      { still: 'three', title: 'The rest follows', say: 'Price it from the drawing, test it, and your readings land on the certificate. The invoice is already written.' },
    ],
  },
  {
    id: 'site',
    title: 'Walk it *before* you build it',
    who: 'Site developers',
    long: 72,
    about: 'Every plot, road and lamp post in 3D before the first brick is laid, and every certificate plot by plot at handover.',
    words: 'Here is a short film about how we do the electrics on a site: every plot in 3D before it is built, how far each one has got, and its certificates and assets all there at handover.',
    points: [
      { still: 'one', title: 'Walk the finished site', say: 'Go inside any plot, and see where every socket, switch and light is going while it still costs nothing to move one.' },
      { still: 'two', title: 'How far every plot has got', say: 'First fix, second fix, tested and signed off, without leaving your desk.' },
      { still: 'three', title: 'A handover with nothing missing', say: 'Every certificate, every circuit and every asset, plot by plot.' },
    ],
  },
  {
    id: 'work',
    title: 'Know your *building*',
    who: 'Commercial customers',
    long: 75,
    about: 'Every board, circuit and light in one place, with what is due and when, ready for whoever asks.',
    words: 'Here is a short film about how we look after the electrics in a building: every board, circuit and light in one place, what is due and when, and a way to say what has failed and pick a day that suits you.',
    points: [
      { still: 'one', title: 'Straight to it', say: 'Type what you are looking for, and you are standing in front of it.' },
      { still: 'two', title: 'Nothing creeps up on you', say: 'Every asset carries its own record: what it is, when it went in, and when it is next due.' },
      { still: 'three', title: 'Put right round your day', say: 'Point to what has failed, say what is wrong, and choose a day that keeps you open.' },
    ],
  },
]

/** The title as it is said, without the stars. */
export const called = (f: Pick<Film, 'title'>): string => f.title.replaceAll('*', '')
/** 1:03. */
export const howLong = (f: Pick<Film, 'long'>): string => `${Math.floor(f.long / 60)}:${String(f.long % 60).padStart(2, '0')}`
/** What `best.mp4` is, for a browser to say if it can play it. */
export const BEST = 'video/mp4; codecs="av01.0.09M.10, mp4a.40.2"'
/** Where one of its files is, from the front of the site. The film is there twice: `best.mp4`, a much clearer one to be played, and `film.mp4`, small enough to be sent in any message and played by anything. */
export const filmFile = (id: FilmId, file: '' | 'best.mp4' | 'film.mp4' | 'poster.jpg' | 'card.jpg' | 'captions.vtt' | `${string}.jpg`): string => `films/${id}/${file}`
