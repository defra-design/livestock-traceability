const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Report a cattle death for a keeper: find the holding by CPH or postcode,
// then the keeper's own journey (mvp-front-office/v8/report-death) reworded
// for back office staff.
const BASE = '/livestock-back-office/mvp/v4/report-death'
const START = '/livestock-back-office/mvp/v4/'

const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')

// Used when a page is opened directly without choosing a holding
const DEFAULT_HOLDING_ID = 'holding-001'

function findHolding(id) {
  return holdings.find(holding => holding.id === id)
}

// CPH numbers and postcodes compared without slashes, spaces or case
function normalise(value) {
  return String(value || '').toLowerCase().replace(/[\s/]/g, '')
}

// Matches all or part of the CPH number or postcode, in CPH order (the
// results table starts sorted by CPH number)
function searchHoldings(search) {
  const query = normalise(search)
  if (!query) return []
  return holdings
    .filter(holding =>
      normalise(holding.cph).includes(query) ||
      normalise(holding.address && holding.address.postcode).includes(query))
    .sort((a, b) => String(a.cph).localeCompare(String(b.cph), 'en', { numeric: true }))
}

// Details of the death currently being entered or edited. Saved deaths are
// copied into data['deaths'] from these fields on the check page.
const DEATH_FIELDS = [
  'death-is-registered', 'death-receipt-type', 'death-date-of-receipt', 'death-ear-tag-number',
  'death-date', 'death-date-day', 'death-date-month', 'death-date-year',
  'death-dob', 'death-dob-day', 'death-dob-month', 'death-dob-year',
  'death-sex', 'death-breed'
]

// Only asked for animals that are not registered to the holding
const UNREGISTERED_FIELDS = [
  'death-dob', 'death-dob-day', 'death-dob-month', 'death-dob-year',
  'death-sex', 'death-breed'
]

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// Dummy herd records for the ear tags offered when the animal is registered
// to the holding, so their date of birth, sex and breed can be played back
const REGISTERED_ANIMALS = {
  UK123456301550: { dob: '14/2/2022', sex: 'female', breed: 'Holstein Friesian (HO)' },
  UK123456301551: { dob: '3/6/2021', sex: 'female', breed: 'Aberdeen Angus (AA)' },
  UK123456301552: { dob: '22/9/2023', sex: 'male', breed: 'Limousin (LIM)' },
  UK123456301553: { dob: '8/4/2020', sex: 'female', breed: 'Hereford (HER)' },
  UK123456301554: { dob: '30/11/2024', sex: 'male', breed: 'Charolais (CHA)' }
}

function formatDate(day, month, year) {
  return day && month && year ? `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}` : ''
}

// Date of birth, sex and breed for a death - from the herd record if the
// animal is registered to the holding, otherwise as entered
function animalInfo(death) {
  let dob, sex, breed
  if (death['death-is-registered'] === 'yes') {
    const record = REGISTERED_ANIMALS[death['death-ear-tag-number']]
    if (record) {
      const [day, month, year] = record.dob.split('/')
      dob = formatDate(day, month, year)
      sex = record.sex
      breed = record.breed
    }
  } else {
    dob = formatDate(death['death-dob-day'], death['death-dob-month'], death['death-dob-year'])
    sex = death['death-sex']
    breed = death['death-breed']
  }

  // Breed is saved as "Name (CODE)"
  const [breedName, breedCode] = String(breed || '').split(' (')
  // Date of receipt is optional and not checked for animals that are not
  // registered, so only show a real date
  const receipt = String(death['death-date-of-receipt'] || '').trim().split('/')
  return {
    dateOfReceipt: receipt.length === 3 && realDate(...receipt) ? formatDate(...receipt) : '',
    dateOfDeath: formatDate(death['death-date-day'], death['death-date-month'], death['death-date-year']),
    dateOfBirth: dob,
    sex: sex ? sex.charAt(0).toUpperCase() + sex.slice(1) : '',
    breedName: breed ? breedName : '',
    breedCode: breed ? (breedCode ? breedCode.replace(')', '') : breedName) : ''
  }
}

function getDeaths(data) {
  return Array.isArray(data['deaths']) ? data['deaths'] : []
}

function clearCurrentDeath(data) {
  DEATH_FIELDS.forEach(f => delete data[f])
  delete data['current-death']
  delete data['change']
}

function isDeathComplete(death) {
  const hasDeathDate = death['death-date-day'] && death['death-date-month'] && death['death-date-year']
  if (!death['death-is-registered'] || !death['death-ear-tag-number'] || !hasDeathDate) {
    return false
  }
  if (death['death-is-registered'] === 'no') {
    const hasDob = death['death-dob-day'] && death['death-dob-month'] && death['death-dob-year']
    return Boolean(hasDob && death['death-sex'] && death['death-breed'])
  }
  return true
}

// Returns an error message if the tag is already used by another death in this report
function duplicateTagError(data) {
  const currentIndex = data['current-death'] === undefined ? -1 : Number(data['current-death'])
  const isDuplicate = getDeaths(data).some((death, i) =>
    i !== currentIndex && death['death-ear-tag-number'] === data['death-ear-tag-number'])
  if (isDuplicate) {
    return 'This animal ear tag number has already been added to this report'
  }
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// Date pickers give a single d/m/yyyy value - split it into the
// -day/-month/-year fields the rest of the journey reads
function splitDatePickerValue(data, name) {
  const parts = (data[name] || '').trim().split('/')

  if (parts.length === 3 && parts.every(Boolean)) {
    [data[`${name}-day`], data[`${name}-month`], data[`${name}-year`]] = parts
  } else {
    delete data[`${name}-day`]
    delete data[`${name}-month`]
    delete data[`${name}-year`]
  }
}

// Returns the date, or nothing if the day, month and year are not a real date
function realDate(day, month, year) {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) {
    return
  }
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day)) {
    return date
  }
}

function isInFuture(date) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return date > today
}

// Back from the first question and the details. Never to the holding search
// once there are deaths, as choosing a holding there clears them.
function questionBackHref(data) {
  if (data['change'] === 'true') return `${BASE}/check-animal-details`
  if (getDeaths(data).length) return `${BASE}/add-more-deaths`
  return `${BASE}/holding-search?search=${encodeURIComponent(data['bo-death-search'] || '')}`
}

function detailsBackHref(data) {
  return data['change'] === 'true' ? `${BASE}/check-animal-details` : `${BASE}/is-registered`
}

// Back from the list of deaths: the last one's check page
function listBackHref(data) {
  const count = getDeaths(data).length
  return count ? `${BASE}/death/${count - 1}?from=back` : `${BASE}/is-registered`
}

function renderDetails(res, page, data, errors) {
  const maxDate = todayForDatePicker()
  res.render(`livestock-back-office/mvp/v4/report-death/${page}/animal-details`, {
    errors,
    backHref: detailsBackHref(data),
    maxDate,
    // For the Today option in date of receipt, for example "5 January 2026"
    todayLabel: formatDate(...maxDate.split('/'))
  })
}

function clearReport(data) {
  clearCurrentDeath(data)
  delete data['deaths']
  delete data['add-more-deaths']
  delete data['reported-count']
  delete data['bo-death-receipt']
  delete data['bo-death-started']
}

router.use(BASE, (req, res, next) => {
  // The holding shown in the sidebar and on the confirmation page
  res.locals.keeperHolding = findHolding(req.session.data['bo-death-holding-id']) || findHolding(DEFAULT_HOLDING_ID)

  // Save before redirecting, so the next page never loads with old answers
  const redirect = res.redirect.bind(res)
  res.redirect = (...args) => req.session.save(() => redirect(...args))
  next()
})

// Linked from the services page: clear any previous report
router.get(`${BASE}/start`, (req, res) => {
  const data = req.session.data
  clearReport(data)
  delete data['bo-death-holding-id']
  delete data['bo-death-search']
  res.redirect(`${BASE}/holding-search`)
})

router.get(`${BASE}/holding-search`, (req, res) => {
  const search = String(req.query.search || '').trim()
  req.session.data['bo-death-search'] = search
  res.render('livestock-back-office/mvp/v4/report-death/holding-search', { search, results: searchHoldings(search) })
})

// Holding chosen from the results table: start a new report for it
router.get(`${BASE}/select-holding/:holdingId`, (req, res) => {
  const data = req.session.data
  const holding = findHolding(req.params.holdingId)
  if (!holding) {
    return res.redirect(`${BASE}/holding-search`)
  }
  clearReport(data)
  data['bo-death-holding-id'] = holding.id
  data['bo-death-started'] = new Date().toISOString()
  res.redirect(`${BASE}/is-registered`)
})

router.get(`${BASE}/is-registered`, (req, res) => {
  res.render('livestock-back-office/mvp/v4/report-death/is-registered', { backHref: questionBackHref(req.session.data) })
})

router.post(`${BASE}/is-registered`, (req, res) => {
  const data = req.session.data
  const answer = data['death-is-registered']

  if (!answer) {
    return res.render('livestock-back-office/mvp/v4/report-death/is-registered', {
      backHref: questionBackHref(data),
      errors: { 'death-is-registered': 'Select if the animal is already registered to the holding' }
    })
  }

  if (answer === 'yes') {
    UNREGISTERED_FIELDS.forEach(f => delete data[f])
  } else {
    // Today or custom date is only asked for registered animals
    delete data['death-receipt-type']
  }

  if (data['change'] === 'true') {
    delete data['change']
    // Switching to not registered needs the extra details before checking
    if (answer === 'yes' || isDeathComplete(data)) {
      return res.redirect(`${BASE}/check-animal-details`)
    }
  }

  if (answer === 'yes') {
    return res.redirect(`${BASE}/yes/animal-details`)
  }

  res.redirect(`${BASE}/no/animal-details`)
})

router.get(`${BASE}/yes/animal-details`, (req, res) => {
  renderDetails(res, 'yes', req.session.data)
})

router.post(`${BASE}/yes/animal-details`, (req, res) => {
  const data = req.session.data
  const errors = {}

  splitDatePickerValue(data, 'death-date')

  // Date of receipt is today unless a custom date is given
  if (data['death-receipt-type'] !== 'custom') {
    data['death-receipt-type'] = 'today'
    data['death-date-of-receipt'] = todayForDatePicker()
  } else {
    const receipt = String(data['death-date-of-receipt'] || '').trim()
    const receiptDate = realDate(...receipt.split('/'))
    if (!receipt) {
      errors['death-date-of-receipt'] = 'Enter the date of receipt'
    } else if (!receiptDate) {
      errors['death-date-of-receipt'] = 'Date of receipt must be a real date, for example 27/3/2026'
    } else if (isInFuture(receiptDate)) {
      errors['death-date-of-receipt'] = 'Date of receipt must be today or in the past'
    }
  }

  if (!data['death-ear-tag-number']) {
    errors['death-ear-tag-number'] = 'Enter all or part of the animal ear tag number you are reporting'
  } else if (duplicateTagError(data)) {
    errors['death-ear-tag-number'] = duplicateTagError(data)
  }

  const dateComplete = data['death-date-day'] && data['death-date-month'] && data['death-date-year']
  if (!dateComplete) {
    errors['death-date'] = 'Enter the date the animal died'
  } else {
    const deathDate = realDate(data['death-date-day'], data['death-date-month'], data['death-date-year'])
    if (!deathDate) {
      errors['death-date'] = 'Date of death must be a real date, for example 01/05/2026'
    } else if (isInFuture(deathDate)) {
      errors['death-date'] = 'Date of death needs to be in the past'
    }
  }

  if (Object.keys(errors).length > 0) {
    return renderDetails(res, 'yes', data, errors)
  }

  res.redirect(`${BASE}/check-animal-details`)
})

router.get(`${BASE}/no/animal-details`, (req, res) => {
  renderDetails(res, 'no', req.session.data)
})

router.post(`${BASE}/no/animal-details`, (req, res) => {
  const data = req.session.data
  const errors = {}

  splitDatePickerValue(data, 'death-dob')
  splitDatePickerValue(data, 'death-date')

  if (!data['death-ear-tag-number']) {
    errors['death-ear-tag-number'] = 'Enter the animal ear tag number you are reporting'
  } else if (duplicateTagError(data)) {
    errors['death-ear-tag-number'] = duplicateTagError(data)
  }

  const dobComplete = data['death-dob-day'] && data['death-dob-month'] && data['death-dob-year']
  let dob
  if (!dobComplete) {
    errors['death-dob'] = 'Enter the date the animal was born'
  } else {
    dob = realDate(data['death-dob-day'], data['death-dob-month'], data['death-dob-year'])
    if (!dob) {
      errors['death-dob'] = 'Date of birth must be a real date, for example 01/05/2026'
    } else if (isInFuture(dob)) {
      errors['death-dob'] = 'Date of birth must be in the past'
    }
  }

  const dateComplete = data['death-date-day'] && data['death-date-month'] && data['death-date-year']
  if (!dateComplete) {
    errors['death-date'] = 'Enter the date the animal died'
  } else {
    const deathDate = realDate(data['death-date-day'], data['death-date-month'], data['death-date-year'])
    if (!deathDate) {
      errors['death-date'] = 'Date of death must be a real date, for example 01/05/2026'
    } else if (isInFuture(deathDate)) {
      errors['death-date'] = 'Date of death needs to be in the past'
    } else if (dob && !errors['death-dob'] && deathDate < dob) {
      errors['death-date'] = 'Date of death cannot be before the date of birth'
    }
  }

  if (!data['death-sex']) {
    errors['death-sex'] = 'Select if the animal is male or female'
  }

  if (!data['death-breed']) {
    errors['death-breed'] = 'Enter the animal breed or breed code into the text box and select the correct one from the suggested options'
  }

  if (Object.keys(errors).length > 0) {
    return renderDetails(res, 'no', data, errors)
  }

  res.redirect(`${BASE}/check-animal-details`)
})

router.get(`${BASE}/check-animal-details`, (req, res) => {
  // Nothing loaded, for example after pressing Back from the list of deaths
  if (!req.session.data['death-ear-tag-number']) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  const data = req.session.data
  // Any change has been made, or left with Back
  delete data['change']
  res.render('livestock-back-office/mvp/v4/report-death/check-animal-details', {
    animal: animalInfo(data),
    backHref: req.query.from === 'list'
      ? `${BASE}/add-more-deaths`
      : `${BASE}/${data['death-is-registered'] === 'yes' ? 'yes' : 'no'}/animal-details`
  })
})

router.post(`${BASE}/check-animal-details`, (req, res) => {
  const data = req.session.data
  if (data['death-ear-tag-number']) {
    const death = {}
    DEATH_FIELDS.forEach(f => {
      if (data[f] !== undefined) death[f] = data[f]
    })
    const deaths = getDeaths(data)
    if (data['current-death'] !== undefined && deaths[data['current-death']]) {
      deaths[data['current-death']] = death
    } else {
      deaths.push(death)
    }
    data['deaths'] = deaths
  }
  clearCurrentDeath(data)
  res.redirect(`${BASE}/add-more-deaths`)
})

// Load a saved death into the current death fields so it can be checked and changed
router.get(`${BASE}/death/:index`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const death = getDeaths(data)[index]
  if (!death) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  clearCurrentDeath(data)
  Object.assign(data, death)
  data['current-death'] = index
  // From the list, Back returns to it. From Back on the list, Back carries on.
  res.redirect(`${BASE}/check-animal-details${req.query.from === 'back' ? '' : '?from=list'}`)
})

// Summary table "Remove": load a saved death, then ask to confirm
router.get(`${BASE}/death/:index/remove`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const death = getDeaths(data)[index]
  if (!death) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  clearCurrentDeath(data)
  Object.assign(data, death)
  data['current-death'] = index
  res.redirect(`${BASE}/remove-death`)
})

router.get(`${BASE}/remove-death`, (req, res) => {
  if (req.session.data['current-death'] === undefined) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  res.render('livestock-back-office/mvp/v4/report-death/remove-death')
})

router.post(`${BASE}/remove-death`, (req, res) => {
  const data = req.session.data
  if (data['current-death'] !== undefined) {
    const deaths = getDeaths(data)
    deaths.splice(Number(data['current-death']), 1)
    data['deaths'] = deaths
  }
  clearCurrentDeath(data)
  res.redirect(`${BASE}/add-more-deaths`)
})

// "No" on the remove page - leave the death in the report
router.get(`${BASE}/cancel-remove`, (req, res) => {
  clearCurrentDeath(req.session.data)
  res.redirect(`${BASE}/add-more-deaths`)
})

router.get(`${BASE}/add-more-deaths`, (req, res) => {
  res.render('livestock-back-office/mvp/v4/report-death/add-more-deaths', { backHref: listBackHref(req.session.data), rows: getDeaths(req.session.data).map(animalInfo) })
})

router.post(`${BASE}/add-more-deaths`, (req, res) => {
  const data = req.session.data
  const answer = data['add-more-deaths']
  const errors = {}
  let incompleteHref

  if (!answer) {
    errors['add-more-deaths'] = 'Select yes to report more deaths, or no to continue'
  } else if (answer === 'no') {
    const deaths = getDeaths(data)
    if (deaths.length === 0) {
      errors['incomplete'] = 'Add at least one animal before continuing'
    } else if (!deaths.every(isDeathComplete)) {
      errors['incomplete'] = 'Complete all required animal details before continuing'
      incompleteHref = `${BASE}/death/${deaths.findIndex(death => !isDeathComplete(death))}`
    }
  }

  if (Object.keys(errors).length > 0) {
    return res.render('livestock-back-office/mvp/v4/report-death/add-more-deaths', { backHref: listBackHref(data), errors, incompleteHref, rows: getDeaths(data).map(animalInfo) })
  }

  delete data['add-more-deaths']

  if (answer === 'yes') {
    clearCurrentDeath(data)
    return res.redirect(`${BASE}/is-registered`)
  }

  res.redirect(`${BASE}/submit`)
})

router.get(`${BASE}/submit`, (req, res) => {
  if (getDeaths(req.session.data).length === 0) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  res.render('livestock-back-office/mvp/v4/report-death/submit')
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
  // Worked out by hand: en-GB formatting gives 0:24pm for 12:24pm
  const hour = date.getHours()
  const time = `${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`
  return `${day} at ${time}`
}

// Receipt for the confirmation page. Built before the deaths are cleared.
function buildReceipt(data, holding) {
  const now = new Date()
  const started = data['bo-death-started'] ? new Date(data['bo-death-started']) : now
  return {
    reference: 'DR-' + now.getTime().toString().slice(-8),
    deathCount: getDeaths(data).length,
    startedAt: formatDateTime(started),
    submittedAt: formatDateTime(now),
    submittedBy: SIGNED_IN_STAFF,
    holding: {
      cph: holding.cph,
      holdingName: holding.holdingName,
      businessName: holding.businessName,
      address: holding.address
    }
  }
}

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  // Already sent, for example after pressing Back from the confirmation page
  if (getDeaths(data).length === 0) {
    return res.redirect(`${BASE}/add-more-deaths`)
  }
  data['reported-count'] = getDeaths(data).length
  data['bo-death-receipt'] = buildReceipt(data, res.locals.keeperHolding)
  delete data['deaths']
  clearCurrentDeath(data)
  res.redirect(`${BASE}/confirmation`)
})

router.get(`${BASE}/confirmation`, (req, res) => {
  // Nothing has been sent, for example the page was opened directly
  if (req.session.data['reported-count'] === undefined) {
    return res.redirect(START)
  }
  res.render('livestock-back-office/mvp/v4/report-death/confirmation')
})

router.post(`${BASE}/confirmation`, (req, res) => {
  res.redirect(START)
})

module.exports = router
