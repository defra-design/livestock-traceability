const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Amend an application (suspense): search holdings by CPH number, see how
// many birth registrations each holding has in suspense, open a holding's
// list of animals in suspense (laid out as the registration summary), then
// check an animal's details and change any of them. Changes are kept in the
// session only.
const BASE = '/livestock-back-office/mvp/v4/birth-registration/amend-suspense'
const VIEWS = 'livestock-back-office/mvp/v4/birth-registration/amend-suspense'

const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')

// CPH numbers compared without slashes, spaces or case
function normaliseCph(value) {
  return String(value || '').toLowerCase().replace(/[\s/]/g, '')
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
      suspendedDate: `${receiptDay}/${birthMonth}/2026`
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
  if (!data['v4-as-amendments'] || typeof data['v4-as-amendments'] !== 'object') {
    data['v4-as-amendments'] = {}
  }
  return data['v4-as-amendments']
}

// Animals submitted or deleted in this session, by holding: no longer in suspense
function getRemoved(data) {
  if (!data['v4-as-removed'] || typeof data['v4-as-removed'] !== 'object') {
    data['v4-as-removed'] = {}
  }
  return data['v4-as-removed']
}

// A holding's animals in suspense with any changes applied. `id` stays the
// original ear tag so links keep working if the ear tag is changed.
function suspenseAnimals(data, holding) {
  const amendments = getAmendments(data)[holding.id] || {}
  const removed = getRemoved(data)[holding.id] || []
  return buildSuspenseAnimals(holding).filter(animal => !removed.includes(animal['ear-tag-number'])).map(animal => {
    const changes = amendments[animal['ear-tag-number']]
    const amended = { ...animal, ...(changes || {}), id: animal['ear-tag-number'], amended: Boolean(changes) }
    return { ...amended, ...dobForTable(amended.dob), ready: amended.amended && isComplete(amended) }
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

// Search: CPH number results, each with its count of animals in suspense
router.get(`${BASE}/search`, (req, res) => {
  const search = (req.query.search || '').trim()
  const locals = { search }
  if ('search' in req.query && !search) {
    locals.errors = { search: 'Enter all or part of the CPH number' }
  } else if (search) {
    const query = normaliseCph(search)
    locals.results = holdings
      .filter(holding => normaliseCph(holding.cph).includes(query))
      .sort((a, b) => String(a.cph).localeCompare(String(b.cph), 'en', { numeric: true }))
      .map(holding => ({ ...holding, suspenseCount: suspenseAnimals(req.session.data, holding).length }))
  }
  // Remembered for the summary page's back link
  req.session.data['v4-as-search-path'] = req.originalUrl
  res.render(`${VIEWS}/search`, locals)
})

// Registration summary: the holding's animals in suspense
router.get(`${BASE}/holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/search`)
  }
  // Show the success banner once, after an animal is changed, submitted or deleted
  const banner = data['v4-as-banner']
  delete data['v4-as-banner']
  res.render(`${VIEWS}/summary`, summaryLocals(data, holding, { banner }))
})

// What can be done to the animal chosen in the table
const ACTIONS = [
  { value: 'submit', text: 'Submit' },
  { value: 'delete', text: 'Delete' }
]

function summaryLocals(data, holding, extra) {
  return {
    holding,
    actions: ACTIONS,
    animals: suspenseAnimals(data, holding),
    searchHref: data['v4-as-search-path'] || `${BASE}/search`,
    ...extra
  }
}

// Continue from the summary: do the chosen action to the animals ticked in the table
router.post(`${BASE}/holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/search`)
  }
  const ticked = [].concat(req.body['as-selected-animals'] || []).filter(value => value && value !== '_unchecked')
  const action = ACTIONS.some(item => item.value === req.body['as-action']) ? req.body['as-action'] : ''
  delete data['as-selected-animals']
  delete data['as-action']
  const animals = ticked.map(id => findAnimal(data, holding, id)).filter(Boolean)
  const showErrors = (errors) => res.render(`${VIEWS}/summary`, summaryLocals(data, holding, {
    action,
    selected: animals.map(animal => animal.id),
    errors
  }))
  const showError = (message) => showErrors({ 'as-selected-animals': message })

  // Both answers are needed: which animals, and what to do to them
  const errors = {}
  if (!animals.length) errors['as-selected-animals'] = 'Select at least one animal'
  if (!action) errors['as-action'] = 'Select an action'
  if (Object.keys(errors).length) {
    return showErrors(errors)
  }

  // Only registrations that are ready to send can be submitted
  const notReady = animals.filter(animal => !animal.ready)
  if (action === 'submit' && notReady.length) {
    const tags = notReady.map(animal => animal['ear-tag-number']).join(', ')
    return showError(`${tags} cannot be submitted until ${notReady.length === 1 ? 'its' : 'their'} details are checked and complete`)
  }

  const removed = getRemoved(data)
  removed[holding.id] = [...(removed[holding.id] || []), ...animals.map(animal => animal.id)]
  const what = animals.length === 1 ? animals[0]['ear-tag-number'] : `${animals.length} animals`
  data['v4-as-banner'] = `${what} ${action === 'submit' ? 'submitted' : 'deleted'}`
  res.redirect(`${BASE}/holding/${holding.id}`)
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

// Continue from check details: back to the registration summary
router.post(`${BASE}/holding/:holdingId/animal/:earTag`, (req, res) => {
  const holding = findHolding(req.params.holdingId)
  const animal = holding && findAnimal(req.session.data, holding, req.params.earTag)
  if (animal && animal.amended) {
    req.session.data['v4-as-banner'] = `Details for ${animal['ear-tag-number']} updated`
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

  // The answer is posted as "as-value" so it never overwrites other session data
  const value = String(req.body['as-value'] || '').trim()
  delete data['as-value']
  if (!value && !field.optional) {
    return res.render(`${VIEWS}/change`, changeLocals(holding, animal, fieldName, {
      value,
      errors: { 'as-value': field.error }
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
  ;['v4-as-amendments', 'v4-as-removed', 'v4-as-search-path', 'v4-as-banner', 'as-value'].forEach(key => delete data[key])
  res.redirect(`${BASE}/search`)
})

module.exports = router
