const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

const BASE = '/mvp-front-office/v7-alt/report-movement'
const VIEWS = 'mvp-front-office/v7-alt/report-movement'

// Follows the same pattern as cattle birth and death: one animal at a time,
// a check page per animal, then a list of animals with "Add more animals".
// The movement type is asked once and applies to every animal in the report.

// Details of the animal currently being entered or edited. Saved animals are
// copied into data['movements'] from these fields on the check page.
const ANIMAL_FIELDS = [
  'movement-ear-tag-number',
  'movement-date', 'movement-date-day', 'movement-date-month', 'movement-date-year'
]

function getMovements(data) {
  return Array.isArray(data['movements']) ? data['movements'] : []
}

function clearCurrentAnimal(data) {
  ANIMAL_FIELDS.forEach(f => delete data[f])
  delete data['current-movement']
  delete data['change']
}

function isAnimalComplete(animal) {
  return Boolean(animal['movement-ear-tag-number'] &&
    animal['movement-date-day'] && animal['movement-date-month'] && animal['movement-date-year'])
}

// Ear tags may be typed with spaces or in lower case
function normaliseTag(earTag) {
  return String(earTag || '').replace(/\s/g, '').toLowerCase()
}

// Returns an error message if the tag is already used by another animal in this report
function duplicateTagError(data) {
  const currentIndex = data['current-movement'] === undefined ? -1 : Number(data['current-movement'])
  const tag = normaliseTag(data['movement-ear-tag-number'])
  const isDuplicate = getMovements(data).some((animal, i) =>
    i !== currentIndex && normaliseTag(animal['movement-ear-tag-number']) === tag)
  if (isDuplicate) {
    return 'This animal ear tag number has already been added to this report'
  }
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// Date pickers give a single d/m/yyyy value - split it into -day/-month/-year fields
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

function renderDetails(res, errors) {
  res.render(`${VIEWS}/animal-details`, { errors, maxDate: todayForDatePicker() })
}

router.get(`${BASE}/start`, (req, res) => {
  const data = req.session.data
  clearCurrentAnimal(data)
  delete data['movements']
  delete data['movement-type']
  delete data['add-more-movements']
  res.redirect(`${BASE}/movement-type`)
})

router.post(`${BASE}/movement-type`, (req, res) => {
  const data = req.session.data

  if (!data['movement-type']) {
    return res.render(`${VIEWS}/movement-type`, {
      errors: { 'movement-type': 'Select if this is an on or off movement' }
    })
  }

  // Changed from the list of animals, or animals have already been added
  if (data['change'] === 'true' || getMovements(data).length > 0) {
    delete data['change']
    return res.redirect(`${BASE}/add-more-animals`)
  }

  res.redirect(`${BASE}/animal-details`)
})

router.get(`${BASE}/animal-details`, (req, res) => {
  if (!req.session.data['movement-type']) {
    return res.redirect(`${BASE}/movement-type`)
  }
  renderDetails(res)
})

router.post(`${BASE}/animal-details`, (req, res) => {
  const data = req.session.data
  const errors = {}

  splitDatePickerValue(data, 'movement-date')

  if (!data['movement-ear-tag-number']) {
    errors['movement-ear-tag-number'] = data['movement-type'] === 'off'
      ? 'Enter all or part of the animal ear tag number and select it from the list'
      : 'Enter the animal ear tag number'
  } else if (duplicateTagError(data)) {
    errors['movement-ear-tag-number'] = duplicateTagError(data)
  }

  const dateComplete = data['movement-date-day'] && data['movement-date-month'] && data['movement-date-year']
  if (!dateComplete) {
    errors['movement-date'] = 'Enter the movement date'
  } else {
    const movementDate = realDate(data['movement-date-day'], data['movement-date-month'], data['movement-date-year'])
    if (!movementDate) {
      errors['movement-date'] = 'Movement date must be a real date, for example 27/3/2026'
    } else if (isInFuture(movementDate)) {
      errors['movement-date'] = 'Movement date must be today or in the past'
    }
  }

  if (Object.keys(errors).length > 0) {
    return renderDetails(res, errors)
  }

  res.redirect(`${BASE}/check-animal-details`)
})

router.get(`${BASE}/check-animal-details`, (req, res) => {
  const data = req.session.data
  // Nothing loaded, for example after pressing Back from the list of animals
  if (!data['movement-ear-tag-number']) {
    return res.redirect(`${BASE}/add-more-animals`)
  }

  // For off movements, play back the herd record so the keeper can confirm
  // it's the right animal
  const herdAnimal = data['movement-type'] === 'off'
    ? data.livestockSameHerd.animals.find((a) => normaliseTag(a.earTagNumber) === normaliseTag(data['movement-ear-tag-number']))
    : null

  res.render(`${VIEWS}/check-animal-details`, { herdAnimal })
})

router.post(`${BASE}/check-animal-details`, (req, res) => {
  const data = req.session.data
  if (data['movement-ear-tag-number']) {
    const animal = {}
    ANIMAL_FIELDS.forEach(f => {
      if (data[f] !== undefined) animal[f] = data[f]
    })
    const movements = getMovements(data)
    if (data['current-movement'] !== undefined && movements[data['current-movement']]) {
      movements[data['current-movement']] = animal
    } else {
      movements.push(animal)
    }
    data['movements'] = movements
  }
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/add-more-animals`)
})

// Load a saved animal into the current fields so it can be checked and changed
router.get(`${BASE}/animal/:index`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const animal = getMovements(data)[index]
  if (!animal) {
    return res.redirect(`${BASE}/add-more-animals`)
  }
  clearCurrentAnimal(data)
  Object.assign(data, animal)
  data['current-movement'] = index
  res.redirect(`${BASE}/check-animal-details`)
})

// Removes the animal being checked (if it was already saved) and returns to the list
router.get(`${BASE}/remove-animal`, (req, res) => {
  const data = req.session.data
  if (data['current-movement'] !== undefined) {
    const index = Number(data['current-movement'])
    data['movements'] = getMovements(data).filter((_, i) => i !== index)
  }
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/add-more-animals`)
})

router.get(`${BASE}/add-more-animals`, (req, res) => {
  if (!req.session.data['movement-type']) {
    return res.redirect(`${BASE}/movement-type`)
  }
  res.render(`${VIEWS}/add-more-animals`)
})

router.post(`${BASE}/add-more-animals`, (req, res) => {
  const data = req.session.data
  const answer = data['add-more-movements']
  const errors = {}
  let incompleteHref

  if (!answer) {
    errors['add-more-movements'] = 'Select yes to add more animals, or no to continue'
  } else if (answer === 'no') {
    const movements = getMovements(data)
    if (movements.length === 0) {
      errors['incomplete'] = 'Add at least one animal before continuing'
    } else if (!movements.every(isAnimalComplete)) {
      errors['incomplete'] = 'Complete all required animal details before continuing'
      incompleteHref = `${BASE}/animal/${movements.findIndex(animal => !isAnimalComplete(animal))}`
    }
  }

  if (Object.keys(errors).length > 0) {
    return res.render(`${VIEWS}/add-more-animals`, { errors, incompleteHref })
  }

  delete data['add-more-movements']

  if (answer === 'yes') {
    clearCurrentAnimal(data)
    return res.redirect(`${BASE}/animal-details`)
  }

  res.redirect(`${BASE}/submit`)
})

router.get(`${BASE}/submit`, (req, res) => {
  if (getMovements(req.session.data).length === 0) {
    return res.redirect(`${BASE}/add-more-animals`)
  }
  res.render(`${VIEWS}/submit`)
})

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  // Already sent, for example after pressing Back from the confirmation page
  if (getMovements(data).length === 0) {
    return res.redirect(`${BASE}/add-more-animals`)
  }
  data['movement-reported-count'] = getMovements(data).length
  delete data['movements']
  delete data['movement-type']
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/confirmation`)
})

router.post(`${BASE}/confirmation`, (req, res) => {
  res.redirect('/mvp-front-office/v7-alt/my-holdings/report-cattle-movement')
})

module.exports = router
