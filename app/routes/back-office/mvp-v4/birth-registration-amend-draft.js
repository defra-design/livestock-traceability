const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Amend an application (draft): a copy of the amend an application
// (suspense) journey with its own routes and session data, so it can change
// without affecting that journey. Search holdings by CPH number or postcode, open a
// holding's list of animals, then check an animal's details and change any
// of them. Changes are kept in the session only.
const BASE = '/livestock-back-office/mvp/v4/birth-registration/amend-draft'
const VIEWS = 'livestock-back-office/mvp/v4/birth-registration/amend-draft'

const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')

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

// Why a registration went into suspense, and the answer it points at
const SUSPENSE_REASONS = [
  { reason: 'Genetic dam not found on the holding', field: 'genetic-dam-number' },
  { reason: 'Date of birth not supplied', field: 'dob' },
  { reason: 'Breed not recognised', field: 'breed' },
  { reason: 'Sex not supplied', field: 'sex' },
  { reason: 'Date of birth is after the date of receipt', field: 'dob' },
  { reason: 'Surrogate dam not found on the holding', field: 'surrogate-dam-number' }
]

const SAMPLE_BREEDS = ['Aberdeen Angus (AA)', 'Holstein Friesian (HF)', 'Limousin Cross (LIMX)', 'Hereford (HE)', 'Charolais (CH)', 'Simmental Cross (SMX)']

// How many animals each holding has in suspense, by position in the holdings
// data. Some holdings have none, so the count column shows 0.
const SUSPENSE_COUNTS = [6, 3, 0, 2, 1, 0, 4, 0, 1, 2, 0, 0, 3, 1, 0, 2]

function cattleHerdMark(holding) {
  const mark = (holding.herdAndFlockMarks || []).find(item => item.species === 'Cattle')
  return mark ? mark.mark : 'UK' + String(100000 + holdings.indexOf(holding) * 7919).slice(-6)
}

const pad = (value, length) => String(value).padStart(length, '0')

// Mock birth registrations in suspense for one holding, built the same way
// every time so links and counts stay stable
function buildSuspenseAnimals(holding) {
  const index = holdings.indexOf(holding)
  const count = SUSPENSE_COUNTS[index % SUSPENSE_COUNTS.length]
  const herdMark = cattleHerdMark(holding)
  return Array.from({ length: count }, (_, i) => {
    const seed = index * 7 + i
    const { reason, field } = SUSPENSE_REASONS[seed % SUSPENSE_REASONS.length]
    const surrogate = field === 'surrogate-dam-number'
    const birthDay = 1 + (seed * 3) % 27
    const birthMonth = 9 + (seed % 3)
    const receiptDay = Math.min(birthDay + 4, 28)
    const animal = {
      'ear-tag-number': `${herdMark}${(seed % 9) + 1}${pad(301 + i * 13 + index, 5)}`,
      'date-of-receipt': `${receiptDay}/${birthMonth}/2026`,
      dob: `${birthDay}/${birthMonth}/2026`,
      sex: seed % 2 ? 'female' : 'male',
      breed: SAMPLE_BREEDS[seed % SAMPLE_BREEDS.length],
      'dam-type': surrogate ? 'surrogate' : 'genetic',
      'genetic-dam-number': `${herdMark}${pad(100 + seed, 6)}`,
      'surrogate-dam-number': surrogate ? `${herdMark}${pad(900 + seed, 6)}` : '',
      'sire-number': seed % 3 ? `UK${pad(500000 + seed * 37, 6)}${pad(200 + seed, 6)}` : '',
      'sire-name': seed % 3 ? ['Duke', 'Major', 'Rocky', 'Hector'][seed % 4] : '',
      suspenseReason: reason,
      suspenseField: field,
      suspendedDate: `${receiptDay}/${birthMonth}/2026`,
      // Days before today the draft was started. Set against today, not a
      // fixed date, so the table always has drafts at different stages; some
      // are past their expiry and are never shown.
      startedDaysAgo: (seed * 5) % 31
    }
    // Blank the answer the reason says is missing or wrong
    if (reason === 'Date of birth not supplied') animal.dob = ''
    if (reason === 'Sex not supplied') animal.sex = ''
    if (reason === 'Breed not recognised') animal.breed = ''
    if (reason === 'Date of birth is after the date of receipt') {
      animal.dob = `${Math.min(receiptDay + 2, 28)}/${birthMonth}/2026`
    }
    return animal
  })
}

// Every answer that can be changed, with how it is asked
const FIELDS = {
  'date-of-receipt': { label: 'Date of receipt', type: 'date', error: 'Enter the date of receipt' },
  'ear-tag-number': { label: 'Animal ear tag number', type: 'text', hint: 'For example, UK123456700001', error: 'Enter the animal ear tag number' },
  dob: { label: 'Date of birth', type: 'date', error: 'Enter the date of birth' },
  sex: { label: 'Sex of the calf', type: 'radios', options: [{ value: 'male', text: 'Male' }, { value: 'female', text: 'Female' }], error: 'Select the sex of the calf' },
  breed: { label: 'Breed', type: 'breed', error: 'Select the breed' },
  'dam-type': { label: 'How was the calf born?', type: 'radios', options: [{ value: 'genetic', text: 'Calf born via genetic dam' }, { value: 'surrogate', text: 'Calf born via surrogate dam' }], error: 'Select how the calf was born' },
  'genetic-dam-number': { label: 'Genetic dam ear tag number', type: 'text', error: 'Enter the genetic dam ear tag number' },
  'surrogate-dam-number': { label: 'Surrogate dam ear tag number', type: 'text', error: 'Enter the surrogate dam ear tag number' },
  'sire-number': { label: 'Sire ear tag number (optional)', type: 'text', optional: true },
  'sire-name': { label: 'Sire name (optional)', type: 'text', optional: true }
}

// Changes made in this session, by holding and the animal's original ear tag
function getAmendments(data) {
  if (!data['v4-ad-amendments'] || typeof data['v4-ad-amendments'] !== 'object') {
    data['v4-ad-amendments'] = {}
  }
  return data['v4-ad-amendments']
}

// Animals submitted or deleted in this session, by holding: no longer in suspense
function getRemoved(data) {
  if (!data['v4-ad-removed'] || typeof data['v4-ad-removed'] !== 'object') {
    data['v4-ad-removed'] = {}
  }
  return data['v4-ad-removed']
}

// A draft expires this many days after it was started, and drops off the
// table on its expiry date
const DRAFT_EXPIRY_DAYS = 27
const DAY_MS = 24 * 60 * 60 * 1000

function startOfToday() {
  const today = new Date()
  return new Date(today.getFullYear(), today.getMonth(), today.getDate())
}

// Date started, expiry date and days left for a draft, with the dates as
// dd-mm-yyyy for the shortDateFormat filter and yyyymmdd for sorting
function draftDates(animal) {
  const today = startOfToday()
  const started = new Date(today.getTime() - animal.startedDaysAgo * DAY_MS)
  const expires = new Date(started.getTime() + DRAFT_EXPIRY_DAYS * DAY_MS)
  const asRaw = date => `${pad(date.getDate(), 2)}-${pad(date.getMonth() + 1, 2)}-${date.getFullYear()}`
  const asSort = date => `${date.getFullYear()}${pad(date.getMonth() + 1, 2)}${pad(date.getDate(), 2)}`
  return {
    startedRaw: asRaw(started),
    startedSort: asSort(started),
    expiresRaw: asRaw(expires),
    expiresInDays: Math.round((expires - today) / DAY_MS)
  }
}

// A holding's animals in suspense with any changes applied. `id` stays the
// original ear tag so links keep working if the ear tag is changed.
function suspenseAnimals(data, holding) {
  const amendments = getAmendments(data)[holding.id] || {}
  const removed = getRemoved(data)[holding.id] || []
  return buildSuspenseAnimals(holding)
    .filter(animal => !removed.includes(animal['ear-tag-number']))
    .map(animal => ({ ...animal, ...draftDates(animal) }))
    // Drafts drop off on their expiry date
    .filter(animal => animal.expiresInDays > 0)
    .map(animal => {
      const changes = amendments[animal['ear-tag-number']]
      const amended = { ...animal, ...(changes || {}), id: animal['ear-tag-number'], amended: Boolean(changes) }
      return { ...amended, ...dobForTable(amended.dob), ready: isComplete(amended) }
    })
}

// Every required answer given: the surrogate dam only for a surrogate birth,
// the sire answers are optional
const REQUIRED_FIELDS = ['date-of-receipt', 'ear-tag-number', 'dob', 'sex', 'breed', 'dam-type', 'genetic-dam-number']

function isComplete(animal) {
  return REQUIRED_FIELDS.every(field => animal[field]) &&
    (animal['dam-type'] !== 'surrogate' || Boolean(animal['surrogate-dam-number']))
}

// d/m/yyyy as dd-mm-yyyy for the shortDateFormat filter, as in the other
// tables, and as yyyymmdd so the column sorts in date order
function dobForTable(value) {
  const [day, month, year] = String(value || '').split('/')
  if (!day || !month || !year) return { dobRaw: '', dobSort: '' }
  return {
    dobRaw: `${pad(day, 2)}-${pad(month, 2)}-${year}`,
    dobSort: `${year}${pad(month, 2)}${pad(day, 2)}`
  }
}

function findAnimal(data, holding, id) {
  return suspenseAnimals(data, holding).find(animal => animal.id === id)
}

// Save before redirecting, so the next page never loads with old answers
router.use(BASE, (req, res, next) => {
  const redirect = res.redirect.bind(res)
  res.redirect = (...args) => req.session.save(() => redirect(...args))
  next()
})

// Search: CPH number or postcode, as in the register a birth search, each with its count of animals in suspense
router.get(`${BASE}/search`, (req, res) => {
  const search = (req.query.search || '').trim()
  const locals = { search }
  if (search) {
    const query = normaliseCph(search)
    locals.results = !query ? [] : holdings
      .filter(holding =>
        normaliseCph(holding.cph).includes(query) ||
        normalisePostcode(holding.address && holding.address.postcode).includes(query))
      .sort((a, b) => String(a.cph).localeCompare(String(b.cph), 'en', { numeric: true }))
      .map(holding => ({ ...holding, suspenseCount: suspenseAnimals(req.session.data, holding).length }))
  }
  // Remembered for the summary page's back link
  req.session.data['v4-ad-search-path'] = req.originalUrl
  res.render(`${VIEWS}/search`, locals)
})

// Registration summary: the holding's animals in suspense
router.get(`${BASE}/holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/search`)
  }
  // Show the success banner once, after an animal is changed or deleted
  const banner = data['v4-ad-banner']
  delete data['v4-ad-banner']
  res.render(`${VIEWS}/summary`, summaryLocals(data, holding, { banner }, req.query.page))
})

// What can be done to the animal chosen in the table
const ACTIONS = [
  { value: 'submit', text: 'Submit' },
  { value: 'delete', text: 'Delete' }
]

// Animals are shown 25 a page, as in the amend an existing application
// search results
const PAGE_SIZE = 25

function paginate(items, requestedPage, pageHref) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(requestedPage, 10) || 1, 1), totalPages)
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
    page,
    pageItems: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    pagination,
    showingFrom: items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1,
    showingTo: Math.min(page * PAGE_SIZE, items.length),
    total: items.length
  }
}

function summaryLocals(data, holding, extra, requestedPage) {
  const holdingHref = `${BASE}/holding/${holding.id}`
  const { pageItems, ...paging } = paginate(suspenseAnimals(data, holding), requestedPage, pageNumber => `${holdingHref}?page=${pageNumber}`)
  return {
    holding,
    actions: ACTIONS,
    animals: pageItems,
    ...paging,
    searchHref: data['v4-ad-search-path'] || `${BASE}/search`,
    ...extra
  }
}

// Continue from the summary: check the animals ticked and the action chosen,
// then ask for confirmation before doing anything
router.post(`${BASE}/holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/search`)
  }
  const ticked = [].concat(req.body['ad-selected-animals'] || []).filter(value => value && value !== '_unchecked')
  const action = ACTIONS.some(item => item.value === req.body['ad-action']) ? req.body['ad-action'] : ''
  delete data['ad-selected-animals']
  delete data['ad-action']
  const animals = ticked.map(id => findAnimal(data, holding, id)).filter(Boolean)
  const showErrors = (errors) => res.render(`${VIEWS}/summary`, summaryLocals(data, holding, {
    action,
    selected: animals.map(animal => animal.id),
    errors
  }, req.query.page))
  const showError = (message) => showErrors({ 'ad-selected-animals': message })

  // Both answers are needed: which animals, and what to do to them
  const errors = {}
  if (!animals.length) errors['ad-selected-animals'] = 'Select at least one animal'
  if (!action) errors['ad-action'] = 'Select an action'
  if (Object.keys(errors).length) {
    return showErrors(errors)
  }

  // Only registrations that are ready to send can be submitted
  const notReady = animals.filter(animal => !animal.ready)
  if (action === 'submit' && notReady.length) {
    const tags = notReady.map(animal => animal['ear-tag-number']).join(', ')
    return showError(`${tags} cannot be submitted until ${notReady.length === 1 ? 'its' : 'their'} details are complete`)
  }

  data['v4-ad-confirm'] = {
    holdingId: holding.id,
    action,
    animalIds: animals.map(animal => animal.id),
    page: parseInt(req.query.page, 10) || 1
  }
  res.redirect(`${BASE}/holding/${holding.id}/confirm`)
})

// The action waiting to be confirmed for this holding, if there is one
function pendingAction(data, holding) {
  const pending = data['v4-ad-confirm']
  if (!holding || !pending || pending.holdingId !== holding.id) return null
  const animals = pending.animalIds.map(id => findAnimal(data, holding, id)).filter(Boolean)
  return animals.length ? { ...pending, animals } : null
}

// Confirm: are you sure you want to submit or delete the chosen animals?
router.get(`${BASE}/holding/:holdingId/confirm`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const pending = pendingAction(req.session.data, holding)
  if (!pending) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  res.render(`${VIEWS}/confirm`, {
    holding,
    action: pending.action,
    animals: pending.animals,
    summaryHref: `${BASE}/holding/${holding.id}${pending.page > 1 ? `?page=${pending.page}` : ''}`
  })
})

// Mock signed-in back office staff member, as in the birth flow
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'Livestock support team',
  email: 'sarah.thompson@example.com'
}

// For example "9 December 2026 at 10:46am"
function formatDateTime(date) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const hour = date.getHours()
  return `${day} at ${hour % 12 || 12}:${pad(date.getMinutes(), 2)}${hour < 12 ? 'am' : 'pm'}`
}

// Do the action. Submitting goes to a confirmation page; deleting goes back
// to the summary with a success banner.
router.post(`${BASE}/holding/:holdingId/confirm`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  const pending = pendingAction(data, holding)
  if (!pending) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  const { action, animals } = pending
  delete data['v4-ad-confirm']

  const removed = getRemoved(data)
  removed[holding.id] = [...(removed[holding.id] || []), ...animals.map(animal => animal.id)]

  if (action === 'submit') {
    const now = new Date()
    data['v4-ad-receipt'] = {
      holdingId: holding.id,
      reference: 'BR-' + now.getTime().toString().slice(-8),
      birthCount: animals.length,
      submittedAt: formatDateTime(now),
      submittedBy: SIGNED_IN_STAFF
    }
    return res.redirect(`${BASE}/holding/${holding.id}/confirmation`)
  }

  const what = animals.length === 1 ? animals[0]['ear-tag-number'] : `${animals.length} animals`
  data['v4-ad-banner'] = `${what} deleted`
  res.redirect(`${BASE}/holding/${holding.id}`)
})

// Confirmation: the receipt for the drafts just submitted
router.get(`${BASE}/holding/:holdingId/confirmation`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const receipt = req.session.data['v4-ad-receipt']
  // Nothing has been sent for this holding, for example the page was opened directly
  if (!holding || !receipt || receipt.holdingId !== holding.id) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  res.render(`${VIEWS}/confirmation`, { holding, receipt })
})

// Check details: every answer for one animal, each with a Change link
router.get(`${BASE}/holding/:holdingId/animal/:earTag`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(req.session.data, holding, req.params.earTag)
  if (!animal) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  res.render(`${VIEWS}/check-details`, { holding, animal })
})

// Mock activity for one draft, newest first: when it was started, and when it
// was last saved if it is more than a day old
function draftActivity(animal) {
  const daysAgo = days => {
    const date = startOfToday()
    date.setDate(date.getDate() - days)
    return `${pad(date.getDate(), 2)}-${pad(date.getMonth() + 1, 2)}-${date.getFullYear()}`
  }
  const activity = [{ dateRaw: animal.startedRaw, activity: 'Draft birth registration started', reporter: 'James Williams' }]
  if (animal.startedDaysAgo > 1) {
    activity.unshift({ dateRaw: daysAgo(Math.floor(animal.startedDaysAgo / 2)), activity: 'Draft birth registration updated', reporter: 'Tilly Bennett' })
  }
  return activity
}

// Activity history: what has happened to one animal's draft
router.get(`${BASE}/holding/:holdingId/animal/:earTag/activity-history`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(req.session.data, holding, req.params.earTag)
  if (!animal) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  res.render(`${VIEWS}/activity-history`, { holding, animal, activity: draftActivity(animal) })
})

// Continue from check details: back to the registration summary
router.post(`${BASE}/holding/:holdingId/animal/:earTag`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(req.session.data, holding, req.params.earTag)
  if (animal && animal.amended) {
    req.session.data['v4-ad-banner'] = `Details for ${animal['ear-tag-number']} updated`
  }
  res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
})

// Change one answer
function changeLocals(holding, animal, fieldName, extra) {
  return { holding, animal, fieldName, field: FIELDS[fieldName], value: animal[fieldName], ...extra }
}

router.get(`${BASE}/holding/:holdingId/animal/:earTag/change/:field`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(req.session.data, holding, req.params.earTag)
  if (!animal || !FIELDS[req.params.field]) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }
  res.render(`${VIEWS}/change`, changeLocals(holding, animal, req.params.field))
})

router.post(`${BASE}/holding/:holdingId/animal/:earTag/change/:field`, (req, res) => {
  const data = req.session.data
  const fieldName = req.params.field
  const field = FIELDS[fieldName]
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(data, holding, req.params.earTag)
  if (!animal || !field) {
    return res.redirect(holding ? `${BASE}/holding/${holding.id}` : `${BASE}/search`)
  }

  // The answer is posted as "ad-value" so it never overwrites other session data
  const value = String(req.body['ad-value'] || '').trim()
  delete data['ad-value']
  if (!value && !field.optional) {
    return res.render(`${VIEWS}/change`, changeLocals(holding, animal, fieldName, {
      value,
      errors: { 'ad-value': field.error }
    }))
  }

  const amendments = getAmendments(data)
  amendments[holding.id] = amendments[holding.id] || {}
  const changes = amendments[holding.id][animal.id] || {}
  changes[fieldName] = value
  // A genetic dam birth has no surrogate dam
  if (fieldName === 'dam-type' && value === 'genetic') changes['surrogate-dam-number'] = ''
  amendments[holding.id][animal.id] = changes

  res.redirect(`${BASE}/holding/${holding.id}/animal/${encodeURIComponent(animal.id)}`)
})

// Start: clear any changes from an earlier visit
router.get(`${BASE}/start`, (req, res) => {
  const data = req.session.data
  ;['v4-ad-amendments', 'v4-ad-removed', 'v4-ad-search-path', 'v4-ad-banner', 'ad-value', 'v4-ad-confirm', 'v4-ad-receipt'].forEach(key => delete data[key])
  res.redirect(`${BASE}/search`)
})

module.exports = router
