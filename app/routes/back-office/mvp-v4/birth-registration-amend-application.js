const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Amend an existing application: a copy of the single-page (back office view)
// flow with its own routes, so it can change without affecting that flow.
// Search by ear tag, CPH number or postcode, review the holding's details,
// users and birth registrations, then amend a registration on the single-page
// calf details form, check calf details, the list of animals, submit and
// confirmation.
const BASE = '/livestock-back-office/mvp/v4/birth-registration/amend-application'
const VIEWS = 'livestock-back-office/mvp/v4/birth-registration/amend-application'
const START = '/livestock-back-office/mvp/v4/'

// Holdings and the people registered to them, read-only, from the same data
// the v4 back office uses. A person is linked to a holding through their
// holdings list (role: owner, keeper or agent).
const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')
const { users } = require('../../../data/table-data/versions/v2/users.json')

// Used when the form is opened directly without choosing a holding and person
const DEFAULT_HOLDING_ID = 'holding-001'

// CPH numbers compared without slashes, spaces or case
function normaliseCph(value) {
  return String(value || '').toLowerCase().replace(/[\s/]/g, '')
}

// Postcodes compared without spaces or case
function normalisePostcode(value) {
  return String(value || '').toLowerCase().replace(/\s/g, '')
}

function findHolding(id) {
  return holdings.find(holding => holding.id === id)
}

// Birth registrations to review and amend. Each holding's births come from the
// v4 birth events, with sex and breed from the livestock data. Oakfield Farm
// also has its own cattle register, as in the v4 back office.
const { events } = require('../../../data/table-data/versions/v4/events-livestock.json')
const { animals: livestock } = require('../../../data/table-data/livestock.json')
const { animals: oakfieldAnimals } = require('../../../data/table-data/livestock-oakfield-cattle-register.json')
const OAKFIELD_CPH = '35/244/0001'

// Ear tags compared without spaces or case
function normaliseEarTag(value) {
  return String(value || '').toLowerCase().replace(/\s/g, '')
}

// 17-05-2023 as 17 May 2023
function formatDate(value) {
  const [day, month, year] = String(value || '').split('-').map(Number)
  if (!day || !month || !year) return ''
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// 17-05-2023 as 20230517, so dates sort in order in the results table
function dateSortValue(value) {
  const [day, month, year] = String(value || '').split('-')
  if (!day || !month || !year) return ''
  return `${year}${month.padStart(2, '0')}${day.padStart(2, '0')}`
}

function recordFromEvent(event) {
  const details = event.details || {}
  const registration = details.registration || {}
  const animal = livestock.find(item => item.earTagNumber === event.animal_id) || {}
  return {
    earTag: event.animal_id,
    holdingCph: details.holding_cph,
    dateOfBirth: formatDate(event.event_date),
    dateOfBirthRaw: event.event_date,
    dateOfBirthSort: dateSortValue(event.event_date),
    sex: animal.sex,
    breed: animal.breed && animal.breed.name,
    breedCode: animal.breed && animal.breed.code,
    damType: details.surrogate_dam_id ? 'Surrogate' : 'Genetic',
    geneticDam: details.dam_id,
    surrogateDam: details.surrogate_dam_id,
    sire: details.sire_id,
    registeredDate: formatDate(registration.registered_date),
    reference: registration.defra_reference,
    status: animal.status
  }
}

function recordFromOakfield(animal) {
  const dam = animal.dam || {}
  return {
    earTag: animal.earTagNumber,
    holdingCph: OAKFIELD_CPH,
    dateOfBirth: formatDate(animal.dateOfBirth),
    dateOfBirthRaw: animal.dateOfBirth,
    dateOfBirthSort: dateSortValue(animal.dateOfBirth),
    sex: animal.sex,
    breed: animal.breed && animal.breed.name,
    breedCode: animal.breed && animal.breed.code,
    damType: dam.type,
    geneticDam: dam.geneticDam && dam.geneticDam.earTagNumber,
    surrogateDam: dam.surrogateDam && dam.surrogateDam.earTagNumber,
    sire: animal.sire && animal.sire.earTagNumber,
    registeredDate: formatDate(animal.dateOfRegistration),
    status: animal.status
  }
}

const BIRTH_RECORDS = [
  ...events.filter(event => event.event_type === 'birth').map(recordFromEvent),
  ...oakfieldAnimals.map(recordFromOakfield)
]

function recordsForHolding(holding) {
  if (!holding) return []
  return BIRTH_RECORDS.filter(record => record.holdingCph === holding.cph)
}

// Animals whose ear tag matches all or part of the search, with their
// holding, in ear tag order (the results table starts sorted by ear tag)
function searchAnimals(search) {
  const query = normaliseEarTag(search)
  if (!query) return []
  return BIRTH_RECORDS
    .filter(record => normaliseEarTag(record.earTag).includes(query))
    .map(record => ({ ...record, holding: holdings.find(holding => holding.cph === record.holdingCph) }))
    .filter(record => record.holding)
    .sort((a, b) => a.earTag.localeCompare(b.earTag))
}

// Cattle herd marks registered to a holding
function cattleHerdMarks(holding) {
  return (holding.herdAndFlockMarks || [])
    .filter(item => item.species === 'Cattle')
    .map(item => item.mark)
}

// Holdings matching all or part of the CPH number, cattle herd mark or
// postcode, in CPH order (the results table starts sorted by CPH number)
function searchHoldingsBy(type, search) {
  const query = type === 'postcode' ? normalisePostcode(search)
    : type === 'herd-mark' ? normaliseEarTag(search)
      : normaliseCph(search)
  if (!query) return []
  const matches = {
    postcode: holding => normalisePostcode(holding.address && holding.address.postcode).includes(query),
    'herd-mark': holding => cattleHerdMarks(holding).some(mark => normaliseEarTag(mark).includes(query)),
    cph: holding => normaliseCph(holding.cph).includes(query)
  }
  return holdings
    .filter(matches[type])
    .sort((a, b) => String(a.cph).localeCompare(String(b.cph), 'en', { numeric: true }))
    .map(holding => ({ ...holding, herdMarks: cattleHerdMarks(holding) }))
}

// Extra keepers and agents shown on every holding in this view only, so the
// "Who are you helping?" list has more people to choose from. Hard-coded
// here rather than added to the shared users data.
const EXTRA_PEOPLE = [
  { id: 'bo-extra-001', name: 'Tom Hughes', holdingRole: 'keeper', email: 'tom.hughes@example.com', phone: '07700 900321' },
  { id: 'bo-extra-002', name: 'Megan Lloyd', holdingRole: 'keeper', email: 'megan.lloyd@example.com', phone: '07700 900322' },
  { id: 'bo-extra-003', name: 'Farm Admin Services Ltd (Priya Shah)', holdingRole: 'agent', email: 'priya.shah@example.com', phone: '07700 900323' },
  { id: 'bo-extra-004', name: 'Gareth Pryce', holdingRole: 'agent', email: 'gareth.pryce@example.com', phone: '07700 900324' }
]

// Most senior role first
const ROLE_ORDER = ['owner', 'keeper', 'agent']

function roleRank(person) {
  const rank = ROLE_ORDER.indexOf(String(person.holdingRole || '').toLowerCase())
  return rank === -1 ? ROLE_ORDER.length : rank
}

// Owners, keepers and agents registered for a holding, in that order
function peopleForHolding(holding) {
  if (!holding) return []
  const registered = users
    .map(user => {
      const membership = (user.holdings || []).find(item => item.holdingId === holding.id)
      return membership ? { ...user, holdingRole: membership.role } : null
    })
    .filter(Boolean)
  return [...registered, ...EXTRA_PEOPLE].sort((a, b) => roleRank(a) - roleRank(b))
}

// Details of the calf currently being entered or edited. Saved calves are
// copied into data['calves'] from these fields on the check page.
const CALF_FIELDS = [
  'date-of-receipt', 'ear-tag-number', 'dob', 'dob-day', 'dob-month', 'dob-year', 'sex',
  'breed', 'dam-type', 'genetic-dam-number', 'surrogate-genetic-dam-number',
  'surrogate-dam-number', 'sire-number', 'sire-name'
]

function getCalves(data) {
  return Array.isArray(data['calves']) ? data['calves'] : []
}

function clearCurrentCalf(data) {
  CALF_FIELDS.forEach(f => delete data[f])
  delete data['current-calf']
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// Search by ear tag, CPH number or postcode, review the holding's records,
// then amend a birth registration on the calf details form
const ROOT = '/livestock-back-office/mvp/v4/birth-registration'
const IDENTIFY_NEXT = {
  'amend-application': BASE
}

Object.entries(IDENTIFY_NEXT).forEach(([view, next]) => {
  const viewBase = `${ROOT}/${view}`
  const viewTemplates = `livestock-back-office/mvp/v4/birth-registration/${view}`
  // First screen: how do you want to find the record? Each answer goes to
  // its own search page.
  const SEARCH_TYPES = {
    'ear-tag': { label: 'animal ear tag number', error: 'Enter all or part of the animal ear tag number', hint: 'Enter all or part of the number, for example UK123456700001' },
    'herd-mark': { label: 'herd mark', error: 'Enter all or part of the herd mark', hint: 'Enter all or part of the herd mark, for example UK654322' },
    cph: { label: 'CPH number', error: 'Enter all or part of the CPH number', hint: 'Enter all or part of the number, for example 35/244/0001' },
    postcode: { label: 'postcode', error: 'Enter all or part of the postcode', hint: 'Enter all or part of the postcode, for example SY4 1AB' }
  }

  router.get(`${viewBase}/holding-search`, (req, res) => {
    res.render(`${viewTemplates}/holding-search`)
  })

  router.post(`${viewBase}/holding-search`, (req, res) => {
    const searchType = req.session.data['search-type']
    if (!SEARCH_TYPES[searchType]) {
      return res.render(`${viewTemplates}/holding-search`, {
        errors: { 'search-type': 'Select how you want to find the record' }
      })
    }
    res.redirect(`${viewBase}/search/${searchType}`)
  })

  // Second screen: search by the chosen type. Ear tag results are a table of
  // animals linked by ear tag and CPH number; the other searches give a table
  // of holdings linked by CPH number.
  // Results are shown 25 a page, as on the front office cattle on holding page
  const PAGE_SIZE = 25

  function paginate(items, query, pageHref) {
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
    const requestedPage = parseInt(query.page, 10) || 1
    const page = Math.min(Math.max(requestedPage, 1), totalPages)
    const pagination = totalPages > 1 ? {
      previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
      next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
      items: Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNumber => ({
        number: pageNumber,
        current: pageNumber === page,
        href: pageHref(pageNumber)
      }))
    } : null
    return {
      pageItems: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      pagination,
      showingFrom: items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1,
      showingTo: Math.min(page * PAGE_SIZE, items.length),
      total: items.length
    }
  }

  function searchLocals(searchType, query) {
    const search = (query.search || '').trim()
    const locals = { searchType, searchFor: SEARCH_TYPES[searchType], search }
    if ('search' in query && !search) {
      locals.errors = { search: SEARCH_TYPES[searchType].error }
    } else if (search) {
      const matches = searchType === 'ear-tag' ? searchAnimals(search) : searchHoldingsBy(searchType, search)
      const pageHref = pageNumber => {
        const params = new URLSearchParams({ search, page: pageNumber })
        return `${viewBase}/search/${searchType}?${params.toString()}`
      }
      const { pageItems, ...paging } = paginate(matches, query, pageHref)
      Object.assign(locals, paging)
      locals[searchType === 'ear-tag' ? 'animals' : 'results'] = pageItems
    }
    return locals
  }

  router.get(`${viewBase}/search/:type`, (req, res) => {
    const searchType = req.params.type
    if (!SEARCH_TYPES[searchType]) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    // Remembered for the review page's back link
    req.session.data['v4-am-search-path'] = req.originalUrl
    res.render(`${viewTemplates}/search`, searchLocals(searchType, req.query))
  })

  // CPH numbers in the search results link here: show the holding overview
  // without an animal highlighted
  router.get(`${viewBase}/select-holding/:holdingId`, (req, res) => {
    const data = req.session.data
    const holding = findHolding(req.params.holdingId)
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    data['bo-holding-id'] = holding.id
    delete data['am-ear-tag']
    res.redirect(`${viewBase}/holding-overview`)
  })

  // Holding overview, holding details and activity history, laid out as the
  // front office v8 pages of the same names
  ;['holding-overview', 'holding-details', 'activity-history'].forEach(page => {
    router.get(`${viewBase}/${page}`, (req, res) => {
      const data = req.session.data
      const holding = findHolding(data['bo-holding-id'])
      if (!holding) {
        return res.redirect(`${viewBase}/holding-search`)
      }
      res.render(`${viewTemplates}/${page}`, {
        holding,
        herdMarks: (holding.herdAndFlockMarks || []).filter(item => item.species === 'Cattle').map(item => item.mark),
        registeredUsers: peopleForHolding(holding).length,
        searchHref: data['v4-am-search-path'] || `${viewBase}/holding-search`
      })
    })
  })

  // Ear tag results link here: review the animal and the holding it belongs to
  router.get(`${viewBase}/select-animal/:earTag`, (req, res) => {
    const data = req.session.data
    const animal = searchAnimals(req.params.earTag).find(item => item.earTag === req.params.earTag)
    if (!animal) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    data['am-ear-tag'] = animal.earTag
    data['bo-holding-id'] = animal.holding.id
    res.redirect(`${viewBase}/review`)
  })

  // Review the holding, its users and its birth registrations before amending
  router.get(`${viewBase}/review`, (req, res) => {
    const data = req.session.data
    const holding = findHolding(data['bo-holding-id'])
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    const records = recordsForHolding(holding)
    const searchedAnimal = records.find(record => record.earTag === data['am-ear-tag'])
    res.render(`${viewTemplates}/review`, {
      holding,
      people: peopleForHolding(holding),
      records,
      searchedAnimal,
      // Reached from the holding overview when no animal was searched for
      searchHref: data['am-ear-tag']
        ? (data['v4-am-search-path'] || `${viewBase}/holding-search`)
        : `${viewBase}/holding-overview`
    })
  })

  // Amend a birth registration: start the single-page form for its holding
  router.get(`${viewBase}/amend/:earTag`, (req, res) => {
    const data = req.session.data
    const holding = findHolding(data['bo-holding-id'])
    const record = recordsForHolding(holding).find(item => item.earTag === req.params.earTag)
    if (!record) {
      return res.redirect(`${viewBase}/review`)
    }
    data['am-amend-ear-tag'] = record.earTag
    data['bo-started'] = new Date().toISOString()
    delete data['calves']
    delete data['add-another']
    delete data['change']
    clearCurrentCalf(data)
    res.redirect(next)
  })

  // Second screen: choose which registered keeper or agent is being helped
  router.get(`${viewBase}/identify-confirmation`, (req, res) => {
    const holding = findHolding(req.session.data['bo-holding-id'])
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    res.render(`${viewTemplates}/identify-confirmation`, { holding, people: peopleForHolding(holding) })
  })

  router.post(`${viewBase}/identify-confirmation`, (req, res) => {
    const data = req.session.data
    const holding = findHolding(data['bo-holding-id'])
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }

    const people = peopleForHolding(holding)
    if (data['bo-person-id'] !== 'other' && !people.some(person => person.id === data['bo-person-id'])) {
      return res.render(`${viewTemplates}/identify-confirmation`, {
        holding,
        people,
        errors: { 'bo-person-id': 'Select who you are helping' }
      })
    }

    // Start a new registration for this keeper
    data['bo-started'] = new Date().toISOString()
    delete data['calves']
    delete data['add-another']
    delete data['change']
    clearCurrentCalf(data)
    res.redirect(next)
  })
})

// The holding and person shown in the keeper sidebar (_keeper-sidebar.html)
function sidebarLocals(data) {
  const keeperHolding = findHolding(data['bo-holding-id']) || findHolding(DEFAULT_HOLDING_ID)
  const people = peopleForHolding(keeperHolding)
  // 'Someone else' is someone not registered on the holding, with an
  // optional name and email
  const otherPerson = data['bo-person-id'] === 'other'
    ? {
        name: (data['bo-other-name'] || '').trim() || 'Name not provided',
        holdingRole: 'not registered on holding',
        email: (data['bo-other-email'] || '').trim()
      }
    : null
  const keeper = otherPerson || people.find(person => person.id === data['bo-person-id']) ||
    people.find(person => person.holdingRole === 'owner') || people[0]
  // When the registration was started (choosing who is being helped), for
  // example 3 December 2026. Today if not started that way.
  const started = data['bo-started'] ? new Date(data['bo-started']) : new Date()
  const submissionStarted = started.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return { keeperHolding, keeper, submissionStarted }
}

// Everything the single page form needs, including the sidebar's holding and person
function formLocals(data) {
  return { maxDob: todayForDatePicker(), ...sidebarLocals(data) }
}

// Mock signed-in back office staff member. The prototype has no sign-in,
// so this stands in for whoever is logged in.
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'BCMS Customer Services',
  email: 'sarah.thompson@example.com'
}

// For example "9 December 2026 at 10:46am"
function formatDateTime(date) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const time = date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '')
  return `${day} at ${time}`
}

// Receipt for the confirmation page: what was sent and on whose behalf.
// Built before the calves are cleared.
function buildReceipt(data, calves) {
  const { keeperHolding, keeper } = sidebarLocals(data)
  const now = new Date()
  const started = data['bo-started'] ? new Date(data['bo-started']) : now
  return {
    reference: 'BR-' + now.getTime().toString().slice(-8),
    birthCount: calves.length,
    channel: 'Telephone',
    statement: 'Read to the caller and agreed',
    startedAt: formatDateTime(started),
    submittedAt: formatDateTime(now),
    submittedBy: SIGNED_IN_STAFF,
    keeper: keeper ? {
      name: keeper.name,
      role: keeper.holdingRole,
      email: keeper.email,
      phone: keeper.phone
    } : null,
    holding: keeperHolding ? {
      cph: keeperHolding.cph,
      holdingName: keeperHolding.holdingName,
      businessName: keeperHolding.businessName,
      address: keeperHolding.address
    } : null,
    calves: calves.map(calf => ({ ...calf }))
  }
}

router.get(BASE, (req, res) => {
  res.render(`${VIEWS}/index`, formLocals(req.session.data))
})

router.post(BASE, (req, res) => {
  const data = req.session.data

  // The ear tag number is the only required answer
  if (!data['ear-tag-number']) {
    return res.render(`${VIEWS}/index`, {
      ...formLocals(data),
      errors: { 'ear-tag-number': 'Enter all or part of the animal ear tag number you are registering' }
    })
  }

  // Date picker gives a single d/m/yyyy value - split it into the
  // dob-day/month/year fields the check page reads
  const dobParts = (data['dob'] || '').trim().split('/')
  if (dobParts.length === 3 && dobParts.every(Boolean)) {
    [data['dob-day'], data['dob-month'], data['dob-year']] = dobParts
  } else {
    delete data['dob-day']
    delete data['dob-month']
    delete data['dob-year']
  }

  // Keep only the dam answers for the option chosen. The surrogate option has
  // its own genetic dam field on this page; the check page reads genetic-dam-number.
  if (data['dam-type'] === 'surrogate') {
    data['genetic-dam-number'] = data['surrogate-genetic-dam-number']
  } else if (data['dam-type'] === 'genetic') {
    delete data['surrogate-genetic-dam-number']
    delete data['surrogate-dam-number']
  }

  res.redirect(`${BASE}/check-calf-details`)
})

router.get(`${BASE}/check-calf-details`, (req, res) => {
  res.render(`${VIEWS}/check-calf-details`)
})

router.post(`${BASE}/check-calf-details`, (req, res) => {
  const data = req.session.data
  const calf = {}
  CALF_FIELDS.forEach(f => {
    if (data[f] !== undefined) calf[f] = data[f]
  })
  const calves = getCalves(data)
  if (data['current-calf'] !== undefined && calves[data['current-calf']]) {
    calves[data['current-calf']] = calf
  } else {
    calves.push(calf)
  }
  data['calves'] = calves
  clearCurrentCalf(data)
  res.redirect(`${BASE}/tag-list`)
})

// Load a saved calf back into the form fields so it can be checked and changed
router.get(`${BASE}/calf/:index`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const calf = getCalves(data)[index]
  if (!calf) {
    return res.redirect(`${BASE}/tag-list`)
  }
  clearCurrentCalf(data)
  Object.assign(data, calf)
  data['current-calf'] = index
  res.redirect(`${BASE}/check-calf-details`)
})

// Tag list "Change": load a saved calf into the single page form
router.get(`${BASE}/calf/:index/change`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const calf = getCalves(data)[index]
  if (!calf) {
    return res.redirect(`${BASE}/tag-list`)
  }
  clearCurrentCalf(data)
  Object.assign(data, calf)
  data['current-calf'] = index
  res.redirect(BASE)
})

// Tag list "Remove": load a saved calf, then ask to confirm. "No" goes back
// to the tag list.
router.get(`${BASE}/calf/:index/remove`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const calf = getCalves(data)[index]
  if (!calf) {
    return res.redirect(`${BASE}/tag-list`)
  }
  clearCurrentCalf(data)
  Object.assign(data, calf)
  data['current-calf'] = index
  res.redirect(`${BASE}/remove-calf?from=tag-list`)
})

router.get(`${BASE}/remove-calf`, (req, res) => {
  const returnHref = req.query.from === 'tag-list' ? `${BASE}/tag-list` : undefined
  res.render(`${VIEWS}/remove-calf`, { returnHref })
})

router.post(`${BASE}/remove-calf`, (req, res) => {
  const data = req.session.data
  if (data['current-calf'] !== undefined) {
    const calves = getCalves(data)
    calves.splice(Number(data['current-calf']), 1)
    data['calves'] = calves
  }
  clearCurrentCalf(data)
  res.redirect(`${BASE}/tag-list`)
})

router.get(`${BASE}/tag-list`, (req, res) => {
  res.render(`${VIEWS}/tag-list`)
})

router.post(`${BASE}/tag-list`, (req, res) => {
  const data = req.session.data
  const addAnother = data['add-another']
  delete data['add-another']

  if (addAnother === 'yes') {
    clearCurrentCalf(data)
    return res.redirect(BASE)
  }

  res.redirect(`${BASE}/submit`)
})

router.get(`${BASE}/submit`, (req, res) => {
  res.render(`${VIEWS}/submit`)
})

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  const calves = getCalves(data)
  data['registered-count'] = calves.length
  data['bo-receipt'] = buildReceipt(data, calves)

  delete data['calves']
  clearCurrentCalf(data)
  res.redirect(`${BASE}/confirmation`)
})

router.get(`${BASE}/confirmation`, (req, res) => {
  // Nothing has been sent, for example the page was opened directly
  if (req.session.data['registered-count'] === undefined) {
    return res.redirect(START)
  }
  res.render(`${VIEWS}/confirmation`)
})

module.exports = router
