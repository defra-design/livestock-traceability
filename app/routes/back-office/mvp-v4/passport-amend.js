const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Amend an existing passport: find a holding, choose one of its animals, then
//   details     the animal and its passport
//   choose      which information needs to be amended
//   new-details the correct information
//   evidence    whether the evidence supports each change
//   check       check answers, then send for validation
// Nothing is changed on the animal's record: the amendment is kept in the
// session, as one object, until the service is started again.
const BASE = '/livestock-back-office/mvp/v4/passport-amend'
const VIEWS = 'livestock-back-office/mvp/v4/passport-amend'
const PAGE_SIZE = 25

const { animals } = require('../../../data/table-data/versions/v4/livestock.json')
const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')

// What can be amended, in the order shown. `current` is what the passport
// says now. Dates are d/m/yyyy, as the date picker gives them.
const FIELDS = [
  { id: 'ear-tag', text: 'Animal ear tag number', type: 'ear-tag', current: animal => animal.earTagNumber },
  { id: 'dob', text: 'Date of birth', type: 'date', current: animal => animal.dateOfBirth.split('-').map(Number).join('/') },
  { id: 'sex', text: 'Sex', type: 'sex', current: animal => animal.sex },
  { id: 'breed', text: 'Breed', type: 'breed', current: animal => `${animal.breed.name} (${animal.breed.code})` },
  { id: 'genetic-dam', text: 'Genetic dam ear tag number', type: 'ear-tag', current: animal => tagOf(animal.dam && animal.dam.geneticDam) },
  { id: 'surrogate-dam', text: 'Surrogate dam ear tag number', type: 'ear-tag', current: animal => tagOf(animal.dam && animal.dam.surrogateDam) },
  { id: 'sire', text: 'Sire ear tag number', type: 'ear-tag', current: animal => tagOf(animal.sire) }
]

const EVIDENCE = [
  { value: 'passport', text: 'Original cattle passport' },
  { value: 'herd-register', text: 'Herd register or breeding records' },
  { value: 'vet', text: 'Letter from a vet' },
  { value: 'dna', text: 'DNA test results' },
  { value: 'photos', text: 'Photographs of the animal' },
  { value: 'letter', text: 'Letter or email from the keeper' },
  { value: 'other', text: 'Other evidence' }
]

// Mock signed-in back office staff member, as in the other services
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'Livestock support team',
  email: 'sarah.thompson@example.com'
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function tagOf(parent) {
  return (parent && parent.earTagNumber) || ''
}

// CPH numbers and postcodes compared without slashes, spaces or case
const normalise = value => String(value || '').toLowerCase().replace(/[\s/]/g, '')
const normaliseTag = value => String(value || '').toUpperCase().replace(/\s/g, '')
const lowerFirst = text => text[0].toLowerCase() + text.slice(1)

const findHolding = id => holdings.find(holding => holding.id === id)

const animalsOn = holding => animals
  .filter(animal => animal.cph === holding.cph)
  .sort((a, b) => a.earTagNumber.localeCompare(b.earTagNumber))

// d/m/yyyy as a date, or null if it is not a real one
function realDate(value) {
  const match = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return null
  const [day, month, year] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day)
  return date.getDate() === day && date.getMonth() === month - 1 ? date : null
}

// An answer as it is shown on the page
function display(field, value) {
  if (!value) return 'Not supplied'
  if (field.type !== 'date') return value
  const [day, month, year] = value.split('/')
  return `${Number(day)} ${MONTHS[month - 1]} ${year}`
}

// For example "9 December 2026 at 10:46am"
function formatDateTime(date) {
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
  const hour = date.getHours()
  return `${day} at ${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`
}

// The error for a new answer, or nothing if it can be used
function valueError(field, value, animal) {
  const name = lowerFirst(field.text)
  if (!value) return `${['sex', 'breed'].includes(field.type) ? 'Select' : 'Enter'} the correct ${name}`
  if (field.type === 'date') {
    const date = realDate(value)
    if (!date) return `${field.text} must be a real date, for example 27/3/2026`
    if (date > new Date()) return `${field.text} must be today or in the past`
  }
  if (field.type === 'ear-tag' && !/^UK\d{12}$/.test(value)) {
    return `${field.text} must be UK followed by 12 numbers, for example UK123456700001`
  }
  // The animals and the list of breeds use different codes, so compare breed names
  const comparable = text => (field.type === 'breed' ? text.replace(/ \(.*$/, '') : text)
  if (comparable(value) === comparable(field.current(animal))) return `${field.text} must be different from the one on the passport`
  if (field.type === 'ear-tag' && field.id !== 'ear-tag' && value === animal.earTagNumber) {
    return `${field.text} must be different from the animal’s own ear tag number`
  }
}

/* The amendment in progress:
   { earTag, fields: [ids], values: {id: value}, evidence: [values],
     decisions: {id: 'yes' or 'no'}, notes } */

function amendmentFor(data, animal) {
  const amendment = data['v4-pa']
  return amendment && amendment.earTag === animal.earTagNumber ? amendment : null
}

const chosenFields = amendment => FIELDS.filter(field => amendment.fields.includes(field.id))

// The first page that still needs an answer
function nextPage(amendment) {
  if (!amendment) return 'choose'
  if (amendment.fields.some(id => !amendment.values[id])) return 'new-details'
  if (!amendment.evidence.length || amendment.fields.some(id => !amendment.decisions[id])) return 'evidence'
  return 'check'
}

const PAGES = ['choose', 'new-details', 'evidence', 'check']

// Each chosen piece of information, for the pages that list them
const changesFor = (amendment, animal) => chosenFields(amendment).map(field => ({
  id: field.id,
  text: field.text,
  type: field.type,
  current: display(field, field.current(animal)),
  value: amendment.values[field.id],
  updated: display(field, amendment.values[field.id]),
  decision: amendment.decisions[field.id]
}))

// Answers are posted with a "pa-" name. The kit also saves them to the
// session, so they are removed to leave only the amendment.
router.use(BASE, (req, res, next) => {
  Object.keys(req.session.data).filter(key => key.startsWith('pa-')).forEach(key => delete req.session.data[key])
  // Save before redirecting, so the next page never loads with old answers
  const redirect = res.redirect.bind(res)
  res.redirect = (...args) => req.session.save(() => redirect(...args))
  next()
})

const posted = (req, name) => String(req.body[name] || '').trim()
const postedList = (req, name) => [].concat(req.body[name] || []).filter(value => value !== '_unchecked')

router.get(`${BASE}/start`, (req, res) => {
  Object.keys(req.session.data).filter(key => key.startsWith('v4-pa')).forEach(key => delete req.session.data[key])
  res.redirect(`${BASE}/search`)
})

router.get(`${BASE}/search`, (req, res) => {
  const search = String(req.query.search || '').trim()
  const query = normalise(search)
  const results = !query ? [] : holdings
    .filter(({ cph, address }) => normalise(cph).includes(query) || normalise(address.postcode).includes(query))
    .sort((a, b) => a.cph.localeCompare(b.cph, 'en', { numeric: true }))
    .map(holding => ({ ...holding, animalCount: animalsOn(holding).length }))
  // For Back on the list of animals
  req.session.data['v4-pa-search'] = search
  res.render(`${VIEWS}/search`, { search, results })
})

/* Pages for a holding */

router.use(`${BASE}/holding/:holdingId`, (req, res, next) => {
  const holding = findHolding(req.params.holdingId)
  if (!holding) return res.redirect(`${BASE}/search`)
  res.locals.holding = holding
  res.locals.holdingHref = `${BASE}/holding/${holding.id}`
  next()
})

router.get(`${BASE}/holding/:holdingId`, (req, res) => {
  const { holding, holdingHref } = res.locals
  const data = req.session.data
  const search = String(req.query.search || '').trim()
  const sent = data['v4-pa-sent'] || {}
  const all = animalsOn(holding)
  const matches = all.filter(animal => animal.earTagNumber.includes(normaliseTag(search)))

  const pageHref = page => `${holdingHref}?${new URLSearchParams({ ...(search && { search }), page })}`
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), totalPages)
  const from = (page - 1) * PAGE_SIZE

  // For Back on the animal, so it returns to the same results
  data['v4-pa-list'] = req.originalUrl
  res.render(`${VIEWS}/animals`, {
    search,
    holdingTotal: all.length,
    total: matches.length,
    animals: matches.slice(from, from + PAGE_SIZE).map(animal => ({ ...animal, sent: Boolean(sent[animal.earTagNumber]) })),
    from: from + 1,
    to: Math.min(from + PAGE_SIZE, matches.length),
    pagination: totalPages > 1 ? {
      previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
      next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
      items: Array.from({ length: totalPages }, (_, i) => ({ number: i + 1, current: i + 1 === page, href: pageHref(i + 1) }))
    } : null,
    backHref: `${BASE}/search?search=${encodeURIComponent(data['v4-pa-search'] || '')}`
  })
})

/* Pages for an animal */

router.use(`${BASE}/holding/:holdingId/animal/:earTag`, (req, res, next) => {
  const { holding, holdingHref } = res.locals
  const animal = animalsOn(holding).find(({ earTagNumber }) => earTagNumber === req.params.earTag)
  if (!animal) return res.redirect(holdingHref)
  res.locals.animal = animal
  res.locals.animalHref = `${holdingHref}/animal/${animal.earTagNumber}`
  res.locals.amendment = amendmentFor(req.session.data, animal)
  res.locals.receipt = (req.session.data['v4-pa-sent'] || {})[animal.earTagNumber]
  // Only a valid passport can be amended, and only one amendment at a time
  res.locals.canAmend = animal.administrativeStatus.passportStatus === 'Valid' && !res.locals.receipt
  next()
})

const ANIMAL = `${BASE}/holding/:holdingId/animal/:earTag`

router.get(ANIMAL, (req, res) => {
  const { animal, holdingHref } = res.locals
  const list = req.session.data['v4-pa-list'] || ''
  res.render(`${VIEWS}/details`, {
    rows: FIELDS
      .filter(field => field.id !== 'surrogate-dam' || field.current(animal))
      .map(field => ({ key: field.text, value: display(field, field.current(animal)) })),
    backHref: list.split('?')[0] === holdingHref ? list : holdingHref
  })
})

router.get(`${ANIMAL}/confirmation`, (req, res) => {
  if (!res.locals.receipt) return res.redirect(res.locals.animalHref)
  res.render(`${VIEWS}/confirmation`)
})

// The question pages open only once the ones before them are answered
PAGES.forEach((page, index) => {
  router.all(`${ANIMAL}/${page}`, (req, res, next) => {
    const { animalHref, amendment, canAmend } = res.locals
    if (!canAmend) return res.redirect(animalHref)
    if (index > PAGES.indexOf(nextPage(amendment))) return res.redirect(`${animalHref}/${nextPage(amendment)}`)
    // From a Change link on the check page, Back returns there
    res.locals.backHref = req.query.from === 'check'
      ? `${animalHref}/check`
      : animalHref + (index ? `/${PAGES[index - 1]}` : '')
    res.locals.formHref = `${animalHref}/${page}${req.query.from === 'check' ? '?from=check' : ''}`
    next()
  })
})

function renderChoose(res, selected, errors) {
  const { animal } = res.locals
  res.render(`${VIEWS}/choose`, {
    errors,
    options: FIELDS.map(field => ({
      value: field.id,
      text: field.text,
      hint: display(field, field.current(animal)),
      checked: selected.includes(field.id)
    }))
  })
}

router.get(`${ANIMAL}/choose`, (req, res) => {
  renderChoose(res, res.locals.amendment ? res.locals.amendment.fields : [])
})

router.post(`${ANIMAL}/choose`, (req, res) => {
  const { animal, animalHref } = res.locals
  const chosen = postedList(req, 'pa-fields')
  const fields = FIELDS.map(field => field.id).filter(id => chosen.includes(id))
  if (!fields.length) {
    return renderChoose(res, [], { 'pa-fields': 'Select the information that needs to be amended' })
  }
  // Keep the answers for anything still chosen
  const previous = res.locals.amendment || { values: {}, evidence: [], decisions: {}, notes: '' }
  const keep = answers => Object.fromEntries(Object.entries(answers).filter(([id]) => fields.includes(id)))
  const amendment = { ...previous, earTag: animal.earTagNumber, fields, values: keep(previous.values), decisions: keep(previous.decisions) }
  req.session.data['v4-pa'] = amendment
  res.redirect(`${animalHref}/${nextPage(amendment)}`)
})

router.get(`${ANIMAL}/new-details`, (req, res) => {
  res.render(`${VIEWS}/new-details`, { changes: changesFor(res.locals.amendment, res.locals.animal), maxDate: maxDate() })
})

function maxDate() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

router.post(`${ANIMAL}/new-details`, (req, res) => {
  const { amendment, animal, animalHref } = res.locals
  const values = {}
  const errors = {}
  chosenFields(amendment).forEach(field => {
    const value = posted(req, `pa-${field.id}`)
    values[field.id] = field.type === 'ear-tag' ? normaliseTag(value) : value
    // 05/03/2026 and 5/3/2026 are the same date
    if (field.type === 'date' && realDate(value)) values[field.id] = value.split('/').map(Number).join('/')
    const error = valueError(field, values[field.id], animal)
    if (error) errors[`pa-${field.id}`] = error
  })
  if (Object.keys(errors).length) {
    const changes = changesFor({ ...amendment, values }, animal)
    return res.render(`${VIEWS}/new-details`, { changes, errors, maxDate: maxDate() })
  }
  // The evidence has to be assessed again for an answer that is now different
  amendment.fields
    .filter(id => values[id] !== amendment.values[id])
    .forEach(id => delete amendment.decisions[id])
  amendment.values = values
  res.redirect(`${animalHref}/${nextPage(amendment)}`)
})

function renderEvidence(res, answers, errors) {
  res.render(`${VIEWS}/evidence`, {
    errors,
    notes: answers.notes,
    changes: changesFor(answers, res.locals.animal),
    options: EVIDENCE.map(option => ({ ...option, checked: answers.evidence.includes(option.value) }))
  })
}

router.get(`${ANIMAL}/evidence`, (req, res) => renderEvidence(res, res.locals.amendment))

router.post(`${ANIMAL}/evidence`, (req, res) => {
  const { amendment, animalHref } = res.locals
  const chosen = postedList(req, 'pa-evidence')
  const answers = {
    evidence: EVIDENCE.map(option => option.value).filter(value => chosen.includes(value)),
    decisions: {},
    notes: posted(req, 'pa-notes')
  }
  const errors = {}
  if (!answers.evidence.length) errors['pa-evidence'] = 'Select the evidence you have assessed'
  chosenFields(amendment).forEach(field => {
    const decision = posted(req, `pa-decision-${field.id}`)
    if (['yes', 'no'].includes(decision)) answers.decisions[field.id] = decision
    else errors[`pa-decision-${field.id}`] = `Select yes if the evidence supports the change to ${lowerFirst(field.text)}`
  })
  if (Object.values(answers.decisions).includes('no') && !answers.notes) {
    errors['pa-notes'] = 'Enter why the evidence does not support the change'
  }
  if (Object.keys(errors).length) return renderEvidence(res, { ...amendment, ...answers }, errors)
  Object.assign(amendment, answers)
  res.redirect(`${animalHref}/check`)
})

const evidenceText = amendment => EVIDENCE.filter(option => amendment.evidence.includes(option.value)).map(option => option.text)

router.get(`${ANIMAL}/check`, (req, res) => {
  const { amendment, animal } = res.locals
  const changes = changesFor(amendment, animal)
  res.render(`${VIEWS}/check`, {
    changes,
    supportedCount: changes.filter(change => change.decision === 'yes').length,
    evidence: evidenceText(amendment)
  })
})

// Send for validation. Only the changes the evidence supports go forward.
router.post(`${ANIMAL}/check`, (req, res) => {
  const { amendment, animal, animalHref } = res.locals
  const data = req.session.data
  const changes = changesFor(amendment, animal)
  const supported = changes.filter(change => change.decision === 'yes')
  if (!supported.length) return res.redirect(`${animalHref}/check`)
  const now = new Date()
  data['v4-pa-sent'] = {
    ...data['v4-pa-sent'],
    [animal.earTagNumber]: {
      reference: 'PA-' + now.getTime().toString().slice(-8),
      sentAt: formatDateTime(now),
      sentBy: SIGNED_IN_STAFF,
      changes: supported,
      notSent: changes.filter(change => change.decision === 'no'),
      evidence: evidenceText(amendment)
    }
  }
  delete data['v4-pa']
  res.redirect(`${animalHref}/confirmation`)
})

module.exports = router
