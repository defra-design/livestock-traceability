const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Back office view: find the holding by CPH or postcode, then the calf, dam and sire screens of the default keeper view on
// one page, check calf details, the list of animals, submit and confirmation.
// Only the ear tag number is required on the calf details. The "Select the user
// you are helping" screen still exists at /identify-confirmation but is hidden
// from this flow.
//
// This file also serves the CPH search and "Who are you helping?" screens for
// the default and enhanced keeper views (see IDENTIFY_NEXT below).
const BASE = '/livestock-back-office/mvp/v4/birth-registration/back-office-view'
const VIEWS = 'livestock-back-office/mvp/v4/birth-registration/back-office-view'
const START = '/livestock-back-office/mvp/v4/'

// Save before redirecting, so the next page never loads with old answers
router.use(BASE, (req, res, next) => {
  const redirect = res.redirect.bind(res)
  res.redirect = (...args) => req.session.save(() => redirect(...args))
  next()
})

// Holdings and the people registered to them, read-only, from the same data
// the v4 back office uses. A person is linked to a holding through their
// holdings list (role: owner, keeper or agent).
const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')
const { holdingSearch } = require('../../../data/back-office-v4-service-search.js')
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

// Matches all or part of the CPH number. With includePostcode (default
// keeper view only), also matches all or part of the holding's postcode.
function searchHoldings(search, includePostcode = false) {
  const query = normaliseCph(search)
  if (!query) return []
  return holdings.filter(holding =>
    normaliseCph(holding.cph).includes(query) ||
    (includePostcode && normalisePostcode(holding.address && holding.address.postcode).includes(query))
  )
}

function findHolding(id) {
  return holdings.find(holding => holding.id === id)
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

// The default keeper and back office views offer a fixed, shorter list on
// every holding: Oliver Grant, Tom Hughes and Megan Lloyd (plus 'Someone
// else' in the page)
const SHORT_LIST_VIEWS = ['default-keeper-view', 'back-office-view']
const SHORT_LIST_PEOPLE = ['user-006', 'bo-extra-001', 'bo-extra-002']

function peopleForView(view, holding) {
  if (!SHORT_LIST_VIEWS.includes(view)) return peopleForHolding(holding)
  if (!holding) return []
  return SHORT_LIST_PEOPLE.map(id => {
    const extra = EXTRA_PEOPLE.find(person => person.id === id)
    if (extra) return extra
    const user = users.find(item => item.id === id)
    const membership = (user.holdings || []).find(item => item.holdingId === holding.id)
    return { ...user, holdingRole: membership ? membership.role : 'owner' }
  })
}

// Details of the calf currently being entered or edited. Saved calves are
// copied into data['calves'] from these fields on the check page.
const CALF_FIELDS = [
  'date-of-receipt-type', 'date-of-receipt', 'ear-tag-number', 'dob', 'dob-day', 'dob-month', 'dob-year', 'sex',
  'breed', 'dam-type', 'genetic-dam-number', 'surrogate-genetic-dam-number',
  'surrogate-dam-number', 'sire-number', 'sire-name'
]

function getCalves(data) {
  return Array.isArray(data['calves']) ? data['calves'] : []
}

function clearCurrentCalf(data) {
  CALF_FIELDS.forEach(f => delete data[f])
  delete data['current-calf']
  delete data['calf-valid']
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// A d/m/yyyy value as [day, month, year], or nothing if it's not a real date
function realDateParts(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return
  const [day, month, year] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
    return [day, month, year].map(String)
  }
}

function isInFuture([day, month, year]) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return new Date(Number(year), Number(month) - 1, Number(day)) > today
}

// Typed ear tags are saved in capitals without spaces
function normaliseEarTag(value) {
  return String(value || '').toUpperCase().replace(/\s/g, '')
}

// UK tags are UK and 12 numbers. Tags from other countries vary in length.
function isFullEarTag(value) {
  return /^UK\d{12}$/.test(value) || /^(?!UK)[A-Z]{2}\d{8,12}$/.test(value)
}

// Errors for the dam and sire ear tags. All can be left blank.
function parentErrors(data) {
  const errors = {}
  const calfTag = data['ear-tag-number']
  const check = (field, name) => {
    const tag = data[field]
    if (!tag) return
    if (!isFullEarTag(tag)) {
      errors[field] = `Enter the full ear tag number of the ${name}, for example UK123456501100`
    } else if (tag === calfTag) {
      errors[field] = `Ear tag number of the ${name} must be different from the calf's`
    }
  }
  if (data['dam-type'] === 'genetic') {
    check('genetic-dam-number', 'genetic dam')
  } else if (data['dam-type'] === 'surrogate') {
    data['surrogate-genetic-dam-number'] = normaliseEarTag(data['surrogate-genetic-dam-number'])
    check('surrogate-genetic-dam-number', 'genetic dam')
    check('surrogate-dam-number', 'surrogate dam')
  }
  data['sire-number'] = normaliseEarTag(data['sire-number'])
  check('sire-number', 'sire')
  return errors
}

// Whether the ear tag is already used by another calf in this registration
function isDuplicateTag(data) {
  const currentIndex = data['current-calf'] === undefined ? -1 : Number(data['current-calf'])
  return getCalves(data).some((calf, i) =>
    i !== currentIndex && calf['ear-tag-number'] === data['ear-tag-number'])
}

// Today for the date of receipt option, for example "5 January 1978"
function todayForLabel() {
  return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// The CPH search and "Who are you helping?" screens come first in all three
// views on the start page. Each view has its own copy of the two pages in its
// folder; these routes serve all of them. After choosing a person, each view
// goes to its own first calf screen.
const ROOT = '/livestock-back-office/mvp/v4/birth-registration'
const IDENTIFY_NEXT = {
  'default-keeper-view': `${ROOT}/default-keeper-view/calf-details`,
  'enhanced-keeper-view': `${ROOT}/enhanced-keeper-view/calf-details`,
  'back-office-view': BASE
}

Object.entries(IDENTIFY_NEXT).forEach(([view, next]) => {
  const viewBase = `${ROOT}/${view}`
  const viewTemplates = `livestock-back-office/mvp/v4/birth-registration/${view}`
  // The default keeper view searches by postcode as well as CPH
  const includePostcode = view !== 'enhanced-keeper-view'

  // The back office view has its own search, below
  if (view !== 'back-office-view') {
    // First screen: search for the holding by CPH and choose one result
    router.get(`${viewBase}/holding-search`, (req, res) => {
      const search = (req.query.search || '').trim()
      req.session.data['bo-search'] = search
      const results = searchHoldings(search, includePostcode)
      res.render(`${viewTemplates}/holding-search`, { search, results })
    })

    router.post(`${viewBase}/holding-search`, (req, res) => {
      const data = req.session.data
      const search = (data['search'] || '').trim()
      delete data['search']

      if (!findHolding(data['bo-holding-id'])) {
        return res.render(`${viewTemplates}/holding-search`, {
          search,
          results: searchHoldings(search, includePostcode),
          errors: { 'bo-holding-id': 'Select the holding' }
        })
      }

      // A different holding means a different set of people to choose from
      delete data['bo-person-id']
      delete data['bo-other-name']
      delete data['bo-other-email']
      res.redirect(`${viewBase}/identify-confirmation`)
    })
  }

  // Second screen: choose which registered keeper or agent is being helped
  router.get(`${viewBase}/identify-confirmation`, (req, res) => {
    const holding = findHolding(req.session.data['bo-holding-id'])
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }
    res.render(`${viewTemplates}/identify-confirmation`, { holding, people: peopleForView(view, holding) })
  })

  router.post(`${viewBase}/identify-confirmation`, (req, res) => {
    const data = req.session.data
    const holding = findHolding(data['bo-holding-id'])
    if (!holding) {
      return res.redirect(`${viewBase}/holding-search`)
    }

    const people = peopleForView(view, holding)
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

// Holding chosen from the search results table. Goes straight to the form,
// skipping the "Select the user you are helping" screen.
router.get(`${BASE}/select-holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/holding-search`)
  }
  data['bo-holding-id'] = holding.id
  delete data['bo-person-id']
  delete data['bo-other-name']
  delete data['bo-other-email']

  // Start a new registration for this holding
  data['bo-started'] = new Date().toISOString()
  delete data['calves']
  delete data['add-another']
  delete data['change']
  clearCurrentCalf(data)
  res.redirect(BASE)
})

// The holding and person shown in the keeper sidebar (_keeper-sidebar.html)
function sidebarLocals(data, view) {
  const keeperHolding = findHolding(data['bo-holding-id']) || findHolding(DEFAULT_HOLDING_ID)
  const people = peopleForView(view, keeperHolding)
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

// The enhanced keeper view's pages are served by their own routes file, which
// loads after this one, so give them the sidebar details here
router.use(`${ROOT}/enhanced-keeper-view`, (req, res, next) => {
  Object.assign(res.locals, sidebarLocals(req.session.data))
  next()
})

// Same for the multi-page (default keeper) view, whose calf, dam and sire
// pages show the sidebar like the single page form
router.use(`${ROOT}/default-keeper-view`, (req, res, next) => {
  Object.assign(res.locals, sidebarLocals(req.session.data, 'default-keeper-view'))
  next()
})

// Back from the form. Never to the holding search once there are calves, as
// choosing a holding there starts a new registration and clears them.
function formBackHref(data, query = {}) {
  // Changing an answer on a calf that has already been to the check page,
  // unless Back on the check page led here
  if (data['calf-valid'] && query.from !== 'back') return `${BASE}/check-calf-details`
  if (getCalves(data).length) return `${BASE}/tag-list`
  return data['bo-search-path'] || `${BASE}/holding-search`
}

// Everything the single page form needs, including the sidebar's holding and person
function formLocals(data, query) {
  return { maxDob: todayForDatePicker(), todayLabel: todayForLabel(), backHref: formBackHref(data, query), ...sidebarLocals(data, 'back-office-view') }
}

router.get(`${BASE}/holding-search`, holdingSearch({
  serviceTitle: 'Register a cattle birth',
  searchHref: `${BASE}/holding-search`,
  holdingHref: holding => `${BASE}/select-holding/${holding.id}`,
  resultsKey: 'bo-search-path'
}))

router.get(BASE, (req, res) => {
  res.render(`${VIEWS}/index`, formLocals(req.session.data, req.query))
})

router.post(BASE, (req, res) => {
  const data = req.session.data

  const errors = {}

  // Date of receipt is optional: today, or a custom date that must be real
  if (data['date-of-receipt-type'] === 'today') {
    data['date-of-receipt'] = todayForDatePicker()
  } else if (data['date-of-receipt-type'] === 'custom') {
    const receiptParts = realDateParts(data['date-of-receipt'])
    if (!(data['date-of-receipt'] || '').trim()) {
      errors['date-of-receipt'] = 'Enter the date of receipt'
    } else if (!receiptParts) {
      errors['date-of-receipt'] = 'Date of receipt must be a real date, for example 01/05/2026'
    } else if (isInFuture(receiptParts)) {
      errors['date-of-receipt'] = 'Date of receipt must be today or in the past'
    }
  } else {
    delete data['date-of-receipt']
  }

  // The ear tag number is the only required answer
  if (!data['ear-tag-number']) {
    errors['ear-tag-number'] = 'Enter all or part of the animal ear tag number you are registering'
  } else if (isDuplicateTag(data)) {
    errors['ear-tag-number'] = 'This animal ear tag number has already been added to this registration'
  }

  // Date picker gives a single d/m/yyyy value - split it into the
  // dob-day/month/year fields the check page reads. It can be left blank.
  const dobParts = realDateParts(data['dob'])
  if (dobParts) {
    [data['dob-day'], data['dob-month'], data['dob-year']] = dobParts
    if (isInFuture(dobParts)) {
      errors['dob'] = 'Date of birth must be today or in the past'
    }
  } else {
    delete data['dob-day']
    delete data['dob-month']
    delete data['dob-year']
    if ((data['dob'] || '').trim()) {
      errors['dob'] = 'Date of birth must be a real date, for example 01/05/2026'
    }
  }

  Object.assign(errors, parentErrors(data))

  if (Object.keys(errors).length > 0) {
    delete data['calf-valid']
    return res.render(`${VIEWS}/index`, { ...formLocals(data), errors })
  }
  data['calf-valid'] = true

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
  const data = req.session.data
  // Nothing loaded, for example after pressing Back from the list of calves,
  // or the form still has errors
  if (!data['calf-valid']) {
    return res.redirect(`${BASE}/tag-list`)
  }
  // Date of receipt is optional, so it may not be there
  res.render(`${VIEWS}/check-calf-details`, {
    receiptParts: realDateParts(data['date-of-receipt']),
    backHref: req.query.from === 'list' ? `${BASE}/tag-list` : `${BASE}?from=back`
  })
})

router.post(`${BASE}/check-calf-details`, (req, res) => {
  const data = req.session.data
  if (!data['calf-valid']) {
    return res.redirect(`${BASE}/tag-list`)
  }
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
  data['calf-valid'] = true
  // From the tag list, Back returns to it. From Back on the tag list, Back carries on.
  res.redirect(`${BASE}/check-calf-details${req.query.from === 'back' ? '' : '?from=list'}`)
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
  data['calf-valid'] = true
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
  data['calf-valid'] = true
  res.redirect(`${BASE}/remove-calf?from=tag-list`)
})

router.get(`${BASE}/remove-calf`, (req, res) => {
  // Nothing to remove, for example if the page is opened directly
  if (req.session.data['current-calf'] === undefined) return res.redirect(`${BASE}/tag-list`)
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

// A calf is ready to send when it has everything except the sire details, the
// same rule as the warning on the check page
function isReadyToSend(calf) {
  const hasDob = calf['dob-day'] && calf['dob-month'] && calf['dob-year']
  const hasDam = calf['dam-type'] && calf['genetic-dam-number'] &&
    (calf['dam-type'] !== 'surrogate' || calf['surrogate-dam-number'])
  return Boolean(calf['date-of-receipt'] && calf['ear-tag-number'] && hasDob && calf['sex'] && calf['breed'] && hasDam)
}

// Results per page, as in the other v4 results tables
const PAGE_SIZE = 25

function paginate(items, requestedPage, pageHref) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(requestedPage, 10) || 1, 1), totalPages)
  return {
    pageItems: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    pagination: totalPages > 1 ? {
      previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
      next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
      items: Array.from({ length: totalPages }, (_, i) => i + 1).map(number => ({
        number,
        current: number === page,
        href: pageHref(number)
      }))
    } : null,
    showingFrom: items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1,
    showingTo: Math.min(page * PAGE_SIZE, items.length),
    total: items.length
  }
}

// The Registration preview table, one page at a time. Each calf keeps its
// place in the full list for its links.
function tagListLocals(data, query) {
  const items = getCalves(data).map((calf, index) => ({
    calf,
    index,
    ready: isReadyToSend(calf),
    // yyyymmdd, so the column sorts in date order; 0 when not supplied
    dobSort: calf['dob-year'] && calf['dob-month'] && calf['dob-day']
      ? calf['dob-year'] + calf['dob-month'].padStart(2, '0') + calf['dob-day'].padStart(2, '0')
      : '0'
  }))
  return {
    // The last calf's check page
    backHref: items.length ? `${BASE}/calf/${items.length - 1}?from=back` : BASE,
    paging: paginate(items, query.page, pageNumber => `${BASE}/tag-list?page=${pageNumber}`),
    incompleteCount: items.filter(item => !item.ready).length
  }
}

// The tabbed version's Incomplete and Ready to send tabs. Each calf keeps its place in the full
// list for its links. Each tab has its own page number, and its page links
// keep the other tab's page and reopen the same tab.
function tagListTabsLocals(data, query) {
  const items = getCalves(data).map((calf, index) => ({ calf, index }))
  const tabItems = {
    incomplete: items.filter(item => !isReadyToSend(item.calf)),
    'ready-to-send': items.filter(item => isReadyToSend(item.calf))
  }
  const tabs = {}
  Object.keys(tabItems).forEach(id => {
    tabs[id] = paginate(tabItems[id], query[`${id}-page`], pageNumber => {
      const params = new URLSearchParams()
      Object.keys(tabItems).forEach(tabId => {
        const page = tabId === id ? pageNumber : query[`${tabId}-page`]
        if (page) params.set(`${tabId}-page`, page)
      })
      return `${BASE}/tag-list-tabs?${params.toString()}#${id}`
    })
  })
  return { tabs }
}

// The Registration preview, and a tabbed version of it kept for review.
// Nothing links to tag-list-tabs.
Object.entries({
  'tag-list': tagListLocals,
  'tag-list-tabs': tagListTabsLocals
}).forEach(([page, getLocals]) => {
  router.get(`${BASE}/${page}`, (req, res) => {
    res.render(`${VIEWS}/${page}`, getLocals(req.session.data, req.query))
  })

  router.post(`${BASE}/${page}`, (req, res) => {
    const data = req.session.data
    const addAnother = data['add-another']
    delete data['add-another']

    const errors = {}
    let incompleteHref
    if (!addAnother) {
      errors['add-another'] = 'Select yes to add additional animals or no to continue'
    } else if (addAnother === 'no' && getCalves(data).length === 0) {
      errors['incomplete'] = 'Add at least one animal before continuing'
    } else if (addAnother === 'no' && !getCalves(data).some(isReadyToSend)) {
      errors['incomplete'] = 'Complete the details for at least one animal before continuing'
      incompleteHref = `${BASE}/calf/0`
    }
    if (Object.keys(errors).length > 0) {
      return res.render(`${VIEWS}/${page}`, { ...getLocals(data, req.query), errors, incompleteHref })
    }

    if (addAnother === 'yes') {
      clearCurrentCalf(data)
      return res.redirect(BASE)
    }

    res.redirect(`${BASE}/submit`)
  })
})

router.get(`${BASE}/submit`, (req, res) => {
  // Only complete animals go forward from here. Incomplete ones stay as drafts.
  const toSend = getCalves(req.session.data).filter(isReadyToSend)
  if (toSend.length === 0) {
    return res.redirect(`${BASE}/tag-list`)
  }
  res.render(`${VIEWS}/submit`, { toSend })
})

// Mock signed-in back office staff member. The prototype has no sign-in,
// so this stands in for whoever is logged in.
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'Livestock support team',
  email: 'sarah.thompson@example.com'
}

// For example "9 December 2026 at 10:46am"
function formatDateTime(date) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  // Worked out by hand: en-GB formatting gives 0:24pm for 12:24pm
  const hour = date.getHours()
  const time = `${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`
  return `${day} at ${time}`
}

// Receipt for the confirmation page: what was sent and on whose behalf.
// Built before the calves are cleared. Used by the single-page and
// multi-page views.
function buildReceipt(data, calves, view) {
  const { keeperHolding, keeper } = sidebarLocals(data, view)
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

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  // Only complete animals are registered and counted on the receipt
  const calves = getCalves(data).filter(isReadyToSend)
  // Nothing to send, for example after pressing Back from the confirmation page
  if (calves.length === 0) {
    return res.redirect(`${BASE}/tag-list`)
  }
  data['registered-count'] = calves.length
  data['bo-receipt'] = buildReceipt(data, calves, 'back-office-view')

  delete data['calves']
  clearCurrentCalf(data)
  res.redirect(`${BASE}/confirmation`)
})

// Multi-page (default keeper) view: save the same receipt before its own
// submit route (in a later routes file) clears the calves
router.post(`${ROOT}/default-keeper-view/submit`, (req, res, next) => {
  const calves = getCalves(req.session.data)
  if (calves.length) {
    req.session.data['bo-receipt'] = buildReceipt(req.session.data, calves, 'default-keeper-view')
  }
  next()
})

router.get(`${BASE}/confirmation`, (req, res) => {
  // Nothing has been sent, for example the page was opened directly
  if (req.session.data['registered-count'] === undefined) {
    return res.redirect(START)
  }
  res.render(`${VIEWS}/confirmation`)
})

module.exports = router
