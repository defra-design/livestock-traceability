// The search at the start of the v4 services. It works like the search across
// all records (search.js): one box, and a full ear tag or CPH number goes
// straight to it. The box and results are in components/_service-search.html.
//   passportSearch  finds an animal, with animals and holdings in tabs
//   holdingSearch   finds a holding, for births, deaths, movements, drafts and
//                   suspended records

const { withPassport } = require('./back-office-v4-passport.js')
const { animals } = require('./table-data/versions/v4/livestock.json')
const { holdings } = require('./table-data/versions/v4/holdings.json')

const PAGE_SIZE = 25
const MIN_LENGTH = 2
const TABS = ['animals', 'holdings']
const HOLDING_SEARCH_VIEW = 'livestock-back-office/mvp/v4/holding-search'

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

// With "byAnimal", also by the ear tag of an animal on the holding
function findHoldings(search, byAnimal) {
  const term = normalise(search)
  const isTag = byAnimal && /^(uk)?\d+$/.test(term)
  return holdings
    .map(holding => ({
      ...holding,
      animalCount: animalsOn(holding).length,
      matches: [
        ['CPH number', holding.cph],
        ['Postcode', holding.address.postcode],
        ...holding.herdAndFlockMarks.filter(({ species }) => species === 'Cattle').map(({ mark }) => ['Herd mark', mark]),
        ...(isTag ? animalsOn(holding).map(({ earTagNumber }) => ['Ear tag number', earTagNumber]) : [])
      ].filter(([, value]) => normalise(value).includes(term)).map(([label]) => label).filter((label, i, labels) => labels.indexOf(label) === i)
    }))
    .filter(holding => holding.matches.length)
    .sort((a, b) => a.cph.localeCompare(b.cph, 'en', { numeric: true }))
}

// The page for a full ear tag (UK is optional) or a full CPH number
function exactMatch(search, holdingHref, animalHref) {
  if (!/^(uk)?[\d\s/.-]+$/i.test(search)) return null
  const digits = digitsOf(search)
  if (digits.length === 12) {
    const animal = animals.find(({ earTagNumber }) => earTagNumber === `UK${digits}`)
    return animal && animalHref ? { show: 'animals', href: animalHref(animal) } : null
  }
  if (digits.length === 9 && !/^uk/i.test(search)) {
    const holding = holdings.find(({ cph }) => digitsOf(cph) === digits)
    return holding && { show: 'holdings', href: holdingHref(holding) }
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

// The error for a search that is blank or too short, or nothing
function searchError(search, message) {
  if (normalise(search).length >= MIN_LENGTH) return undefined
  return { search: search ? `Search must be ${MIN_LENGTH} characters or more` : message }
}

// The search page for a passport service. "animalHref" gives the page for an animal.
// Back on the holding and the animal uses "<sessionKey>-results" and
// "<sessionKey>-list", saved in the session.
const passportSearch = ({ base, view, sessionKey, animalHref }) => (req, res) => {
  const data = req.session.data
  const search = single(req.query.search)
  const requested = single(req.query.show)
  const holdingHref = holding => `${base}/holding/${holding.id}`

  if (req.query.search === undefined) return res.render(view, { search })
  const errors = searchError(search, 'Enter an ear tag number, CPH number, herd mark or postcode')
  if (errors) return res.render(view, { search, errors })

  const tabHref = tab => `${base}/search?search=${encodeURIComponent(search)}&show=${tab}`
  // "show" is in the URL when Back returns here, so it does not go straight
  // to the same record again
  const exact = !requested && exactMatch(search, holdingHref, animalHref)
  if (exact) {
    data[`${sessionKey}-results`] = data[`${sessionKey}-list`] = tabHref(exact.show)
    return res.redirect(exact.href)
  }

  const found = {
    animals: findAnimals(search).map(animal => ({ ...withPassport(data, animal), href: animalHref(animal) })),
    holdings: findHoldings(search).map(holding => ({ ...holding, href: holdingHref(holding) }))
  }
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

// The search page for a service that starts with a holding.
//   searchHref    this page
//   holdingHref   the next page, for a holding
//   resultsKey    where the results' URL is saved in the session, for Back
//   byAnimal      whether an ear tag finds the holding the animal is on
//   countHeading  and countOf(data, holding): a count of something other than
//                 all the holding's animals
const holdingSearch = ({ serviceTitle, searchHref, holdingHref, resultsKey, byAnimal = true, countHeading, countOf }) => (req, res) => {
  const data = req.session.data
  const search = single(req.query.search)
  const render = locals => res.render(HOLDING_SEARCH_VIEW, { serviceTitle, searchHref, byAnimal, countHeading, search, ...locals })

  if (req.query.search === undefined) {
    delete data[resultsKey]
    return render()
  }
  const errors = searchError(search, `Enter a CPH number, herd mark${byAnimal ? ', postcode or ear tag number' : ' or postcode'}`)
  if (errors) return render({ errors })

  const pageHref = page => `${searchHref}?search=${encodeURIComponent(search)}&show=holdings&page=${page}`
  data[resultsKey] = pageHref(parseInt(single(req.query.page), 10) || 1)

  // "show" is in the URL when Back returns here, so it does not go straight on again
  const holdingOf = animal => holdings.find(({ cph }) => cph === animal.cph)
  const exact = !req.query.show && exactMatch(search, holdingHref, byAnimal && (animal => holdingHref(holdingOf(animal))))
  if (exact) return res.redirect(exact.href)

  const found = findHoldings(search, byAnimal).map(holding => ({
    ...holding,
    href: holdingHref(holding),
    // The holding from the data, not this copy, as services look it up there
    animalCount: countOf ? countOf(data, holdings.find(({ id }) => id === holding.id)) : holding.animalCount
  }))
  render({ searched: true, show: 'holdings', total: found.length, section: paginate(found, single(req.query.page), pageHref) })
}

// The page listing a holding's animals, for a service with that page
const passportHolding = ({ base, view, sessionKey }) => (req, res) => {
  const data = req.session.data
  const holding = holdings.find(({ id }) => id === req.params.holdingId)
  if (!holding) return res.redirect(`${base}/search`)

  const search = single(req.query.search)
  const all = animalsOn(holding).map(animal => withPassport(data, animal))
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

module.exports = { animalsOn, holdingSearch, passportHolding, passportSearch, single }
