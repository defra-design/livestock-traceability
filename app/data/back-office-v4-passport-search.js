// Finding an animal, at the start of the v4 passport services (amend, reissue
// and replace). It works like the search across all records (search.js): one box,
// with results in tabs. A full ear tag or CPH number goes straight to it.
// The page is components/_passport-search.html.

const { animals } = require('./table-data/versions/v4/livestock.json')
const { holdings } = require('./table-data/versions/v4/holdings.json')

const PAGE_SIZE = 25
const MIN_LENGTH = 3
const TABS = ['animals', 'holdings']

// Spaces, slashes, dashes and capital letters make no difference
const normalise = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const digitsOf = value => String(value || '').replace(/\D/g, '')
// A query string can repeat a name, so take the first value
const single = value => String(Array.isArray(value) ? value[0] : value || '').trim()

const byEarTag = (a, b) => a.earTagNumber.localeCompare(b.earTagNumber)

// The animals on a holding, in ear tag order
const animalsOn = holding => animals.filter(({ cph }) => cph === holding.cph).sort(byEarTag)

// By all or part of an ear tag, or a full CPH number
function findAnimals(search) {
  const term = normalise(search)
  const isTag = /^(uk)?\d+$/.test(term)
  return animals
    .filter(({ earTagNumber, cph }) => (isTag && normalise(earTagNumber).includes(term)) || normalise(cph) === term)
    .sort(byEarTag)
}

function findHoldings(search) {
  const term = normalise(search)
  return holdings
    .map(holding => ({
      ...holding,
      animalCount: animalsOn(holding).length,
      matches: [
        ['CPH number', holding.cph],
        ['Postcode', holding.address.postcode],
        ...holding.herdAndFlockMarks.filter(({ species }) => species === 'Cattle').map(({ mark }) => ['Herd mark', mark])
      ].filter(([, value]) => normalise(value).includes(term)).map(([label]) => label)
    }))
    .filter(holding => holding.matches.length)
    .sort((a, b) => a.cph.localeCompare(b.cph, 'en', { numeric: true }))
}

// The page for a full ear tag (UK is optional) or a full CPH number
function exactMatch(search, base, animalHref) {
  if (!/^(uk)?[\d\s/.-]+$/i.test(search)) return null
  const digits = digitsOf(search)
  if (digits.length === 12) {
    const animal = animals.find(({ earTagNumber }) => earTagNumber === `UK${digits}`)
    return animal && { show: 'animals', href: animalHref(animal) }
  }
  if (digits.length === 9 && !/^uk/i.test(search)) {
    const holding = holdings.find(({ cph }) => digitsOf(cph) === digits)
    return holding && { show: 'holdings', href: `${base}/holding/${holding.id}` }
  }
  return null
}

function paginate(items, requestedPage, pageHref) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(requestedPage, 10) || 1, 1), totalPages)
  return {
    total: items.length,
    items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    from: (page - 1) * PAGE_SIZE + 1,
    to: Math.min(page * PAGE_SIZE, items.length),
    pagination: totalPages > 1 ? {
      previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
      next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
      items: Array.from({ length: totalPages }, (_, i) => ({ number: i + 1, current: i + 1 === page, href: pageHref(i + 1) }))
    } : null
  }
}

// The search page for a service. "animalHref" gives the page for an animal.
// Back on the holding and the animal uses "<sessionKey>-results" and
// "<sessionKey>-list", saved in the session.
const passportSearch = ({ base, view, sessionKey, animalHref }) => (req, res) => {
  const data = req.session.data
  const search = single(req.query.search)
  const requested = single(req.query.show)

  if (req.query.search === undefined) return res.render(view, { search })
  if (normalise(search).length < MIN_LENGTH) {
    return res.render(view, {
      search,
      errors: { search: search ? `Search must be ${MIN_LENGTH} characters or more` : 'Enter an ear tag number, CPH number, herd mark or postcode' }
    })
  }

  const tabHref = tab => `${base}/search?search=${encodeURIComponent(search)}&show=${tab}`
  // "show" is in the URL when Back returns here, so it does not go straight
  // to the same record again
  const exact = !requested && exactMatch(search, base, animalHref)
  if (exact) {
    data[`${sessionKey}-results`] = data[`${sessionKey}-list`] = tabHref(exact.show)
    return res.redirect(exact.href)
  }

  const found = { animals: findAnimals(search).map(animal => ({ ...animal, href: animalHref(animal) })), holdings: findHoldings(search) }
  // Opens on the type with the most results
  const largest = found.holdings.length > found.animals.length ? 'holdings' : 'animals'
  const show = TABS.includes(requested) ? requested : largest
  const pageHref = page => `${tabHref(show)}&page=${page}`
  // For Back on the holding and the animal
  data[`${sessionKey}-results`] = data[`${sessionKey}-list`] = pageHref(parseInt(single(req.query.page), 10) || 1)

  res.render(view, {
    search,
    searched: true,
    show,
    total: found.animals.length + found.holdings.length,
    section: paginate(found[show], single(req.query.page), pageHref),
    tabs: TABS.map(tab => ({
      text: tab[0].toUpperCase() + tab.slice(1),
      count: found[tab].length,
      href: tabHref(tab),
      current: tab === show
    }))
  })
}

// The page listing a holding's animals, for a service with that page
const passportHolding = ({ base, view, sessionKey }) => (req, res) => {
  const data = req.session.data
  const holding = holdings.find(({ id }) => id === req.params.holdingId)
  if (!holding) return res.redirect(`${base}/search`)

  const search = single(req.query.search)
  const all = animalsOn(holding)
  const matches = all.filter(({ earTagNumber }) => normalise(earTagNumber).includes(normalise(search)))
  const holdingHref = `${base}/holding/${holding.id}`
  data[`${sessionKey}-list`] = req.originalUrl
  res.render(view, {
    holding,
    holdingHref,
    search,
    holdingTotal: all.length,
    section: paginate(matches, single(req.query.page), page => `${holdingHref}?${new URLSearchParams({ ...(search && { search }), page })}`),
    backHref: data[`${sessionKey}-results`] || `${base}/search`
  })
}

module.exports = { animalsOn, passportHolding, passportSearch, single }
