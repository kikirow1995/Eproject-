// A phone with the app on it from before there were any films opens that copy of it for every page of this site, a link to a
// film too. It then looks for its own files beside the film, where there are none, and the web server gives it this for
// them (fly/Caddyfile): it puts up the page that was asked for.
fetch(location.pathname, { cache: 'no-cache' })
  .then((r) => r.text())
  .then((page) => {
    document.open()
    document.write(page)
    document.close()
  })
