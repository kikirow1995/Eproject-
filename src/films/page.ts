// The page that somebody sees when they open a link to one of the films: the film, what it is about, and how to reach whoever
// sent it. It is a page of its own, and not the app, so that it opens at once on any phone with nobody signed in, and so that
// a message with the link in it shows a picture. vite.config.ts makes one for each film as the app is built.

import { BEST, called, type Film, howLong } from './films.ts'

/** Where to ask what goes under a film. None: a copy of the app with no accounts, where nobody has said. */
export interface Site {
  url: string
  key: string
}

const safe = (x: string) => x.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const picked = (x: string) => safe(x).replace(/\*([^*]+)\*/g, '<em>$1</em>')

/** What is said in a film, out of its captions, so that it is only ever written down once. */
export const saidIn = (captions: string): string[] =>
  captions
    .split(/\r?\n\r?\n/)
    .map((part) => part.split(/\r?\n/))
    .filter((lines) => lines.some((x) => x.includes('-->')))
    .map((lines) => lines.slice(lines.findIndex((x) => x.includes('-->')) + 1).join(' ').trim())
    .filter(Boolean)

const ASK: Record<Film['id'], [string, string]> = {
  home: ['Want this for your home?', 'Ask whoever sent you this, and they will show you.'],
  trade: ['Want it on your own jobs?', 'Ask whoever sent you this for an account of your own.'],
  site: ['Got a site coming up?', 'Ask whoever sent you this, and they will show you yours.'],
  work: ['Want this for your building?', 'Ask whoever sent you this, and they will show you.'],
}

const BOLT = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#ffb224"/><path d="M35 9 17 36h13l-3 19 20-28H33z" fill="#1a1203"/></svg>'

const STYLE = `
@font-face { font-family: 'Inter Display'; font-weight: 400; font-display: swap; src: url(../inter-400.woff2) format('woff2') }
@font-face { font-family: 'Inter Display'; font-weight: 600; font-display: swap; src: url(../inter-600.woff2) format('woff2') }
* { box-sizing: border-box; margin: 0 }
html { background: #080c15; color: #f6f3ec; color-scheme: dark; -webkit-text-size-adjust: 100% }
body { min-height: 100svh; font: 400 17px/1.55 'Inter Display', system-ui, -apple-system, 'Segoe UI', sans-serif; letter-spacing: .002em; background: radial-gradient(120% 70vw at 50% -12vw, #16315c 0, #0d1a33 34%, #080c15 72%) no-repeat; padding-bottom: env(safe-area-inset-bottom) }
a { color: inherit }
header, main, footer { width: min(1080px, 100%); margin: 0 auto; padding: 0 max(20px, env(safe-area-inset-left)) }
header { padding-top: max(16px, env(safe-area-inset-top)); padding-bottom: 16px }
.mark { display: inline-flex; align-items: center; gap: 10px; font-weight: 600; font-size: 19px; letter-spacing: -.02em }
.mark svg { width: 30px; height: 30px }
.screen { position: relative; aspect-ratio: 16 / 9; max-height: calc(100svh - 84px); max-width: calc((100svh - 84px) * 16 / 9); margin: 0 auto; border-radius: 18px; overflow: hidden; background: #05070d; box-shadow: 0 0 0 1px #ffffff1f, 0 30px 90px -20px #000c, 0 0 120px -40px #ffb22466 }
.screen video { display: block; width: 100%; height: 100%; object-fit: contain }
.play { position: absolute; inset: 0; width: 100%; border: 0; padding: 0; background: linear-gradient(#0000 55%, #05070daa); color: #1a1203; cursor: pointer; display: grid; place-items: center; font: inherit }
.play[hidden] { display: none }
.play i { width: clamp(64px, 10vw, 104px); aspect-ratio: 1; border-radius: 50%; background: #ffb224; display: grid; place-items: center; box-shadow: 0 0 0 10px #ffb2242e, 0 14px 50px #000a; transition: transform .18s }
.play:hover i { transform: scale(1.06) }
.play svg { width: 42%; margin-left: 7% }
.play b { position: absolute; right: 16px; bottom: 14px; color: #f6f3ec; font-weight: 600; font-size: 15px; background: #05070db3; border-radius: 8px; padding: 3px 9px }
/* what the film ends on is still there to be read */
.play.again { background: none }
.play.again b { display: none }
.play.again i { position: absolute; top: 80%; transform: translateY(-50%); width: auto; aspect-ratio: auto; display: inline-flex; align-items: center; gap: 9px; height: clamp(36px, 5vw, 48px); padding: 0 clamp(14px, 2vw, 22px); border-radius: 99px; font: 600 clamp(14px, 1.7vw, 17px)/1 'Inter Display', system-ui, sans-serif; white-space: nowrap; box-shadow: 0 8px 30px #000a }
.play.again:hover i { transform: translateY(-50%) scale(1.04) }
.play.again svg { width: 1.15em; margin: 0 }
:focus-visible { outline: 3px solid #60a5fa; outline-offset: 3px }
.says { padding: 34px 0 8px; max-width: 800px }
.kind { color: #ffb224; font-weight: 600; font-size: 15px }
h1 { font-weight: 600; font-size: clamp(36px, 7vw, 66px); line-height: 1.04; letter-spacing: -.035em; margin: 8px 0 14px; text-wrap: balance }
h1 em { font-style: normal; color: #ffb224 }
.about { font-size: clamp(18px, 2.3vw, 22px); line-height: 1.45; color: #bec5d2; text-wrap: pretty }
.from { margin: 30px 0 0; padding: 22px; border-radius: 18px; background: #111a2be6; box-shadow: 0 0 0 1px #ffffff1a; display: flex; flex-wrap: wrap; align-items: center; gap: 16px 18px }
.from img { width: 76px; height: 76px; object-fit: contain; background: #fff; border-radius: 12px; padding: 7px; flex: none }
.from div { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere }
.from h2 { font-size: 21px; font-weight: 600; letter-spacing: -.02em; line-height: 1.25 }
.from p { color: #bec5d2; margin-top: 3px }
.from nav { display: flex; flex-wrap: wrap; gap: 10px }
.from nav a { display: inline-flex; align-items: center; min-height: 46px; padding: 0 20px; border-radius: 12px; background: #22304a; text-decoration: none; font-weight: 600 }
.from nav a:first-child { background: #ffb224; color: #1a1203 }
.points { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 30px 24px; margin: 54px 0 0 }
.points img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 14px; background: #111a2b; box-shadow: 0 0 0 1px #ffffff1a }
.points h2 { font-size: 21px; font-weight: 600; letter-spacing: -.02em; margin: 15px 0 5px }
.points p { color: #bec5d2 }
details { margin: 46px 0 0; color: #bec5d2 }
summary { cursor: pointer; font-weight: 600; color: #f6f3ec; padding: 8px 0 }
details p { margin-top: 6px; max-width: 760px }
footer { color: #8b95a7; font-size: 14.5px; padding-top: 44px; padding-bottom: 30px; display: flex; flex-wrap: wrap; gap: 8px 24px; justify-content: space-between }
@media (max-width: 700px) { main { padding: 0 } main > :not(.screen) { margin-left: 20px; margin-right: 20px } .screen { border-radius: 0; max-width: none; max-height: none } .says { padding-top: 26px } .play b { right: 12px; bottom: 10px } .points { margin-top: 44px } }
@media (max-height: 480px) { header { display: none } .screen { max-height: 100svh; max-width: calc(100svh * 16 / 9); border-radius: 0 } }
@media (prefers-reduced-motion: reduce) { .play i { transition: none } }
`

/** Runs in the page. It is written out as it stands, so it must use nothing from outside itself. */
function onPage(site: Site | null, title: string): void {
  const one = <T extends Element>(q: string) => document.querySelector<T & HTMLElement>(q)!
  const film = one<HTMLVideoElement>('video')
  const play = one('.play')
  film.controls = false
  play.hidden = false
  play.addEventListener('click', () => void film.play())
  // whatever says it can play the clearer one and then can't is given the other, from where it had got to
  film.addEventListener('error', () => {
    if (!film.currentSrc.endsWith('best.mp4')) return
    const at = film.currentTime
    film.src = 'film.mp4'
    film.currentTime = at
    if (play.hidden) void film.play()
  })
  film.addEventListener('play', () => {
    film.controls = true
    play.hidden = true
  })
  film.addEventListener('ended', () => {
    // back in the page to see who to ask, and not left on a black screen
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    film.controls = false
    play.hidden = false
    play.classList.add('again')
    play.removeAttribute('aria-label')
    play.querySelector('i')!.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>Play it again'
  })
  if (!site) return
  void fetch(`${site.url}/rest/v1/rpc/under_films`, { method: 'POST', headers: { apikey: site.key, authorization: `Bearer ${site.key}`, 'content-type': 'application/json' }, body: '{}' })
    .then((r) => (r.ok ? r.json() : null))
    .then((co: Record<'name' | 'logo' | 'phone' | 'email' | 'website' | 'scheme' | 'registration', string> | null) => {
      if (!co?.name) return
      const box = one('.from')
      if (/^data:image\//.test(co.logo)) {
        const img = new Image()
        img.alt = ''
        img.src = co.logo
        box.prepend(img)
      }
      const said = co.scheme && co.registration ? `${co.name}, ${co.scheme} ${co.registration}` : co.name
      box.querySelector('p')!.textContent = said
      const ways = document.createElement('nav')
      const way = (label: string, to: string) => {
        const a = document.createElement('a')
        a.href = to
        a.textContent = label
        ways.append(a)
      }
      const phone = co.phone.replace(/[^\d+]/g, '')
      const web = co.website.trim()
      if (phone) way(`Call ${co.phone.trim()}`, `tel:${phone}`)
      if (co.email.includes('@')) way('Email', `mailto:${co.email.trim()}?subject=${encodeURIComponent(title)}`)
      if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(web)) way('Website', /^https?:\/\//i.test(web) ? web : `https://${web}`)
      if (ways.children.length) box.append(ways)
    })
    .catch(() => undefined)
}

/** `said`: what is said in it, from its captions. */
export function filmPage(f: Film, said: readonly string[], site?: Site): string {
  const name = called(f)
  // for the picture in a message, which is only found by the whole of its address. The web server puts in what this site is called as the page is asked for (fly/Caddyfile)
  const here = `https://{{.Host}}/films/${f.id}/`
  const [ask, who] = ASK[f.id]
  const about = safe(f.about)
  const mins = howLong(f)
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${safe(name)} · EProject</title>
<meta name="description" content="${about}">
<meta name="theme-color" content="#0d1a33">
<meta name="robots" content="noindex">
<meta property="og:site_name" content="EProject">
<meta property="og:type" content="video.other">
<meta property="og:title" content="${safe(name)}">
<meta property="og:description" content="${about}">
${
  site
    ? `<meta property="og:url" content="${here}">
<meta property="og:image" content="${here}card.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${safe(name)}: a short film">
<meta property="og:video" content="${here}film.mp4">
<meta property="og:video:type" content="video/mp4">
<meta property="og:video:width" content="1920">
<meta property="og:video:height" content="1080">`
    : ''
}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="../../favicon.svg">
<link rel="apple-touch-icon" href="../../icon-192.png">
<link rel="preload" href="../inter-600.woff2" as="font" type="font/woff2" crossorigin>
<style>${STYLE}</style>
</head>
<body>
<header><span class="mark">${BOLT}EProject</span></header>
<main>
<div class="screen">
<video controls playsinline preload="metadata" poster="poster.jpg" width="1920" height="1080" aria-label="${safe(name)}"><source src="best.mp4" type='${BEST}'><source src="film.mp4" type="video/mp4"><track kind="captions" src="captions.vtt" srclang="en-GB" label="English"></video>
<button class="play" type="button" aria-label="Play the film, ${mins}" hidden><i><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.8v16.4a1 1 0 0 0 1.5.9l14-8.2a1 1 0 0 0 0-1.8l-14-8.2A1 1 0 0 0 6 3.8z"/></svg></i><b>${mins}</b></button>
</div>
<section class="says">
<p class="kind">A short film</p>
<h1>${picked(f.title)}</h1>
<p class="about">${about}</p>
</section>
<section class="from"><div><h2>${safe(ask)}</h2><p>${safe(who)}</p></div></section>
<section class="points">
${f.points.map((x) => `<article><img src="${x.still}.jpg" width="960" height="600" loading="lazy" alt=""><h2>${safe(x.title)}</h2><p>${safe(x.say)}</p></article>`).join('\n')}
</section>
${said.length ? `<details><summary>Read what is said in it</summary><p>${said.map(safe).join(' ')}</p></details>` : ''}
</main>
<footer><span>The people, buildings and prices in the film are made up.</span><a href="../../">Have an account? Sign in</a></footer>
<script>(${onPage.toString()})(${JSON.stringify(site ?? null).replaceAll('<', '\\u003c')}, ${JSON.stringify(name)})</script>
</body>
</html>
`
}
