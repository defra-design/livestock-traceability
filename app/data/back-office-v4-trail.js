// Where Back goes on the v4 back office search and record pages.
//
// Staff can move between animals, holdings and keepers in any order, so a page
// has no fixed parent. Each link to a record carries the pages that led to it,
// in "back" in the URL, oldest first. Back goes to the last one and passes on
// the rest, so it always retraces the route to where it began.
//
// It is in the URL, not the session, so it works with several tabs open.
//
// Views get:
//   backHref          for the Back link
//   backText          names the page Back goes to, as there are many areas
//   recordHref(path)  for a link to another page. A page already on the route
//                     is a return to it, so the route never loops.
//   tabHref(path)     for sub navigation, where Back does not change
//   trail             for hidden inputs in a form that reloads the page

const { holdings } = require('./table-data/versions/v4/holdings.json')
const { users: keepers } = require('./table-data/versions/v4/users.json')

const ROOT = '/livestock-back-office/mvp/v4'
const MAX_PAGES = 12

// The tabs of a record are one page, as moving between them does not change Back
const pathOf = url => url.split('?')[0].replace(/\/(overview|activity-history|validation-summary)$/, '')

function withTrail(url, trail) {
  if (!trail.length) return url
  return url + (url.includes('?') ? '&' : '?') + trail.map(page => `back=${encodeURIComponent(page)}`).join('&')
}

// Used when a page is opened directly, with no route to retrace
function parentOf(path) {
  const [, holding, page, item] = path.match(/^(.*\/holdings\/[^/]+)\/([^/]+)(\/[^/]+)?\/?$/) || []
  if (item) return `${holding}/${page}`
  if (page && !['overview', 'activity-history'].includes(page)) return `${holding}/overview`
  return `${ROOT}/search`
}

const SEARCHES = { search: 'search', cattle: 'animal search', holdings: 'holding search', users: 'keeper search' }
const HOLDING_PAGES = {
  'cattle-register': 'cattle on holding',
  'in-progress': 'in progress',
  'animal-error-record': 'cattle with errors',
  'activity-history': 'activity history'
}

// "Back to" and the page's name, matching its heading or tab. Just "Back" for
// a page with no name here.
function backTextFor(url) {
  const [path, query] = url.split('?')
  const [area, id, page, item] = path.slice(ROOT.length + 1).split('/')
  const name = nameOf(area, id, page, item, new URLSearchParams(query))
  return name ? `Back to ${name}` : 'Back'
}

function nameOf(area, id, page, item, query) {
  if (area === 'services') return 'services'
  if (SEARCHES[area] && !id) return query.get('search') ? 'search results' : SEARCHES[area]
  if (area === 'cattle') return id
  if (area === 'users') return keepers.find(keeper => keeper.id === id)?.name
  if (area !== 'holdings') return null
  const holding = holdings.find(holding => holding.id === id)
  if (!holding) return null
  if (!page) return `${holding.cph} details`
  if (page === 'overview') return `${holding.cph} overview`
  if (item) return item.startsWith('birth') ? 'registration details' : 'report details'
  return HOLDING_PAGES[page]
}

function trailMiddleware(req, res, next) {
  // Only pages in this prototype, so the URL cannot send anyone elsewhere
  const trail = [].concat(req.query.back || [])
    .filter(page => typeof page === 'string' && page.startsWith(`${ROOT}/`) && !page.includes('\\'))
    .slice(-MAX_PAGES)

  const [path, query = ''] = req.originalUrl.split('?')
  const ownQuery = query.split('&').filter(pair => pair && !pair.startsWith('back=')).join('&')
  const here = path + (ownQuery ? `?${ownQuery}` : '')

  res.locals.trail = trail
  res.locals.backHref = trail.length
    ? withTrail(trail[trail.length - 1], trail.slice(0, -1))
    : parentOf(path)
  res.locals.backText = backTextFor(res.locals.backHref)
  res.locals.tabHref = url => withTrail(url, trail)
  res.locals.recordHref = (url, from = here) => {
    const route = [...trail, from]
    const visited = route.findIndex(page => pathOf(page) === pathOf(url))
    return withTrail(url, visited === -1 ? route.slice(-MAX_PAGES) : route.slice(0, visited))
  }
  next()
}

module.exports = { trailMiddleware }
