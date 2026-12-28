// Search across all records: one box for animals, holdings and keepers. The
// first version, which asks what to search for, is kept at /search-v1.
//
// A full ear tag or CPH number that has a record goes straight to it. Anything
// else gets results in tabs, one for each type of record, opening on the type with
// the most results. Adding "show" to the URL always gives results, so
// that Back from a record does not open the same record again.

const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

const { trailMiddleware } = require('../../../data/back-office-v4-trail.js')
const { animals } = require('../../../data/table-data/versions/v4/livestock.json')
const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')
const { users: keepers } = require('../../../data/table-data/versions/v4/users.json')

const ROOT = '/livestock-back-office/mvp/v4'
const BASE = `${ROOT}/search`
const VIEW = 'livestock-back-office/mvp/v4/search'
const PAGE_SIZE = 25
const MIN_LENGTH = 3
// In A to Z order
const TABS = ['animals', 'holdings', 'keepers']

const holdingByCph = new Map(holdings.map(holding => [holding.cph, holding]))
const holdingById = new Map(holdings.map(holding => [holding.id, holding]))

// Spaces, slashes, dashes, dots and capital letters make no difference
const normalise = value => String(value || '').toLowerCase().replace(/[^a-z0-9@]/g, '')
const digitsOf = value => String(value || '').replace(/\D/g, '')

// A query string can repeat a name, so take the first value
const single = value => String(Array.isArray(value) ? value[0] : value || '').trim()

// Keepers linked to each holding, owner first
const keepersOf = holding => keepers
  .filter(keeper => keeper.holdings.some(link => link.holdingId === holding.id))
  .sort((a, b) => Number(b.name === holding.owner.name) - Number(a.name === holding.owner.name))

/* What can be searched. `matches` is shown in the "Matched on" column. */

const holdingRecords = holdings.map(holding => ({
  ...holding,
  fields: [
    ['CPH number', holding.cph],
    ['Holding name', holding.holdingName],
    ['Business name', holding.businessName],
    ['Town', holding.address.town],
    ['County', holding.address.county],
    ['Postcode', holding.address.postcode],
    ...holding.herdAndFlockMarks.map(({ species, mark }) => [`${species} mark`, mark]),
    ...keepersOf(holding).map(keeper => ['Keeper', keeper.name, true])
  ]
}))

const keeperRecords = keepers.map(keeper => ({
  ...keeper,
  fields: [
    ['Name', keeper.name],
    ['Phone number', keeper.phone],
    ['Town', keeper.address.town],
    ['County', keeper.address.county],
    ['Postcode', keeper.address.postcode],
    ['Email address', keeper.email],
    ...keeper.holdings.flatMap(link => [
      ['Holding', holdingById.get(link.holdingId).holdingName, true],
      ['CPH number', link.cph]
    ])
  ]
}))

// The fields that match, or null. All of the search can be in one field, or
// each word can be in a different one, such as "Oakfield Shrewsbury".
function matchFields(record, search) {
  const usable = record.fields.filter(([label]) =>
    // example.com is in every email address, so they need an @
    label !== 'Email address' || search.includes('@'))
  const describe = matched => [...new Set(matched.map(([label, value, named]) => (named ? `${label}: ${value}` : label)))]

  const whole = usable.filter(([, value]) => normalise(value).includes(normalise(search)))
  if (whole.length) return describe(whole)

  const words = search.split(/\s+/).map(normalise).filter(Boolean)
  if (words.length < 2) return null
  const perWord = words.map(word => usable.filter(([, value]) => normalise(value).includes(word)))
  return perWord.every(matched => matched.length) ? describe(perWord.flat()) : null
}

function findAnimals(search) {
  const term = normalise(search)
  const holding = holdings.find(({ cph }) => normalise(cph) === term)
  const tagPart = /^(uk)?\d+$/.test(term) ? term : null
  return animals
    .filter(animal => (tagPart && normalise(animal.earTagNumber).includes(tagPart)) || (holding && animal.cph === holding.cph))
    .map(animal => ({ ...animal, holding: holdingByCph.get(animal.cph) }))
}

function findRecords(records, search) {
  return records
    .map(record => ({ ...record, matches: matchFields(record, search) }))
    .filter(record => record.matches)
}

// The record for a full ear tag (UK is optional) or a full CPH number
function exactRecord(search) {
  if (!/^(uk)?[\d\s/.-]+$/i.test(search)) return null
  const digits = digitsOf(search)
  if (digits.length === 12) {
    const animal = animals.find(({ earTagNumber }) => earTagNumber === `UK${digits}`)
    return animal && `${ROOT}/cattle/${animal.earTagNumber}`
  }
  if (digits.length === 9 && !/^uk/i.test(search)) {
    const holding = holdings.find(({ cph }) => digitsOf(cph) === digits)
    return holding && `${ROOT}/holdings/${holding.id}`
  }
  return null
}

/* Sorting. Done here, not by the MoJ sortable table script, because that only
   sorts the rows on the page and results can run to several pages. */

const placeOf = ({ address }) => `${address.town}, ${address.county}, ${address.postcode}`
const isoDate = value => value.split('-').reverse().join('-')

// The columns of each table, and what each sorts by. The first is the default.
const COLUMNS = {
  animals: [
    { key: 'ear-tag', text: 'Ear tag', value: animal => animal.earTagNumber },
    { key: 'date-of-birth', text: 'Date of birth', value: animal => isoDate(animal.dateOfBirth) },
    { key: 'sex', text: 'Sex', value: animal => animal.sex },
    { key: 'breed', text: 'Breed', value: animal => animal.breed.code },
    { key: 'status', text: 'Status', value: animal => animal.status },
    { key: 'last-location', text: 'Last location', value: animal => animal.cph }
  ],
  holdings: [
    { key: 'cph', text: 'CPH number', value: holding => holding.cph },
    { key: 'name', text: 'Holding name', value: holding => holding.holdingName },
    { key: 'location', text: 'Location', value: placeOf },
    // Hidden for now – not deleted. The cell is hidden in search.html too.
    // { key: 'type', text: 'Type', value: holding => holding.holdingType },
    { key: 'status', text: 'Status', value: holding => holding.status },
    { key: 'matched-on', text: 'Matched on', value: holding => holding.matches.join(', ') }
  ],
  keepers: [
    { key: 'name', text: 'Name', value: keeper => keeper.name },
    { key: 'address', text: 'Address', value: placeOf },
    { key: 'phone', text: 'Phone number', value: keeper => keeper.phone },
    { key: 'holdings', text: 'Holdings', value: keeper => keeper.holdings.length },
    { key: 'matched-on', text: 'Matched on', value: keeper => keeper.matches.join(', ') }
  ]
}

const compare = (a, b) => (typeof a === 'number' ? a - b : a.localeCompare(b, 'en-GB'))

// Rows with the same value stay in the default order
function sortRecords(records, columns, column, order) {
  const direction = order === 'descending' ? -1 : 1
  return [...records].sort((a, b) =>
    direction * compare(column.value(a), column.value(b)) || compare(columns[0].value(a), columns[0].value(b)))
}

/* Advanced search. These records are left out unless their checkbox is ticked,
   except when the search is their full ear tag or CPH number. */

const isOpen = holding => holding.status === 'Active'
const OPTIONS = [
  {
    value: 'deceased-animals',
    text: 'Show deceased animals',
    type: 'animals',
    applies: animal => animal.status === 'Deceased'
  },
  {
    value: 'inactive-holdings',
    text: 'Show inactive holdings',
    type: 'holdings',
    applies: holding => !isOpen(holding)
  },
  {
    value: 'inactive-keepers',
    text: 'Show keepers with no active holdings',
    type: 'keepers',
    applies: keeper => !keeper.holdings.some(link => isOpen(holdingById.get(link.holdingId)))
  }
]

// The form sends one value for each ticked box. Links join them with commas.
const includedFrom = value => {
  const values = [].concat(value || []).join(',').split(',')
  return OPTIONS.map(option => option.value).filter(option => values.includes(option))
}

const isExactly = (record, search) => {
  const digits = digitsOf(search)
  return digits.length >= 9 && [record.earTagNumber, record.cph].some(id => id && digitsOf(id) === digits)
}

function paginate(items, requestedPage, pageHref) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(requestedPage, 10) || 1, 1), totalPages)
  return {
    page,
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

router.get(BASE, trailMiddleware, (req, res) => {
  const submitted = req.query.search !== undefined
  const search = single(req.query.search)
  const requested = single(req.query.show)

  const included = includedFrom(req.query.include)
  const options = OPTIONS.map(({ value, text }) => ({ value, text, checked: included.includes(value) }))
  const includeQuery = included.length ? `&include=${included.join(',')}` : ''

  if (!submitted) return res.render(VIEW, { search, options, advancedOpen: included.length > 0 })

  if (normalise(search).length < MIN_LENGTH) {
    return res.render(VIEW, {
      search,
      options,
      advancedOpen: included.length > 0,
      error: search ? `Search must be ${MIN_LENGTH} characters or more` : 'Enter something to search for'
    })
  }

  const exact = !requested && exactRecord(search)
  if (exact) {
    const type = exact.includes('/cattle/') ? 'animals' : 'holdings'
    return res.redirect(res.locals.recordHref(exact, `${BASE}?search=${encodeURIComponent(search)}&show=${type}${includeQuery}`))
  }

  const found = {
    animals: findAnimals(search),
    holdings: findRecords(holdingRecords, search),
    keepers: findRecords(keeperRecords, search)
  }
  for (const { type, applies } of OPTIONS.filter(({ value }) => !included.includes(value))) {
    found[type] = found[type].filter(record => !applies(record) || isExactly(record, search))
  }
  const counts = Object.fromEntries(TABS.map(tab => [tab, found[tab].length]))
  // The type with the most results. If types tie, the first in A to Z order.
  const largest = TABS.reduce((best, tab) => (counts[tab] > counts[best] ? tab : best))
  const show = TABS.includes(requested) ? requested : largest
  const tabHref = tab => `${BASE}?search=${encodeURIComponent(search)}&show=${tab}${includeQuery}`

  const columns = COLUMNS[show]
  const column = columns.find(({ key }) => key === single(req.query.sort)) || columns[0]
  const order = single(req.query.order) === 'descending' ? 'descending' : 'ascending'
  const sorted = column !== columns[0] || order === 'descending'
  // Left out of the URL while the default order is used
  const sortQuery = sorted ? `&sort=${column.key}&order=${order}` : ''
  const results = paginate(sortRecords(found[show], columns, column, order), single(req.query.page), page => `${tabHref(show)}${sortQuery}&page=${page}`)

  res.render(VIEW, {
    search,
    searched: true,
    options,
    advancedOpen: included.length > 0,
    show,
    total: counts.animals + counts.holdings + counts.keepers,
    section: {
      total: counts[show],
      ...results,
      // Choosing a heading sorts by it, and choosing it again reverses the order
      columns: columns.map(({ key, text }) => {
        const current = key === column.key
        const next = current && order === 'ascending' ? 'descending' : 'ascending'
        return { text, sort: current ? order : 'none', href: `${tabHref(show)}&sort=${key}&order=${next}` }
      })
    },
    tabs: TABS.map(tab => ({
      text: tab[0].toUpperCase() + tab.slice(1),
      count: counts[tab],
      href: tabHref(tab),
      current: tab === show
    })),
    // Where Back returns to from a record: these results, in this order
    resultsHref: `${tabHref(show)}${sortQuery}${results.page > 1 ? `&page=${results.page}` : ''}`
  })
})

module.exports = router
