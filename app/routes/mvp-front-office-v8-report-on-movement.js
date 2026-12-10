const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// On-movement only version of the v8 report a movement journey, built the same
// way as the off-movement journey. There is no movement type question. Animals
// are entered one at a time, checked, then added to a summary table. Animals
// come from other holdings, so the full ear tag is typed in and looked up in
// the national record (data.livestock) rather than chosen from your herd.
const BASE = '/mvp-front-office/v8/report-on-movement'
const VIEWS = 'mvp-front-office/v8/report-on-movement'

// The animal currently being entered or changed. Saved animals are copied into
// data['on-movement-animals'] from these fields on the check page.
const CURRENT_FIELDS = ['on-movement-ear-tag', 'on-movement-date']

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function getAnimals(data) {
  return Array.isArray(data['on-movement-animals']) ? data['on-movement-animals'] : []
}

function clearCurrentAnimal(data) {
  CURRENT_FIELDS.forEach(f => delete data[f])
  delete data['on-movement-current']
}

// Index of the saved animal being changed, or -1 for a new one
function currentIndex(data) {
  return data['on-movement-current'] === undefined ? -1 : Number(data['on-movement-current'])
}

// Date pickers give a d/m/yyyy value - returns a Date, or null if it isn't one
function parseDatePickerValue(value) {
  const parts = String(value || '').trim().split('/')
  if (parts.length !== 3) return null

  const [day, month, year] = parts.map(Number)
  const date = new Date(year, month - 1, day)

  const isRealDate = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return isRealDate ? date : null
}

function formatDate(value) {
  const date = parseDatePickerValue(value)
  return date ? `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}` : ''
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// Ear tags may be typed with spaces
const normalise = (earTag) => String(earTag || '').replace(/\s/g, '').toLowerCase()

// The national record for an animal on another holding, to play back date of
// birth, sex and breed. Null if we don't hold one for this ear tag.
//
// Any ear tag is accepted, so for one we don't hold, borrow the details of one
// of the national records instead. The same ear tag always gets the same one.
function findHerdAnimal(data, earTag) {
  const animals = data.livestock.animals.filter((a) => a.status === 'Alive')
  const match = animals.find((a) => normalise(a.earTagNumber) === normalise(earTag))
  if (match || !earTag) return match || null

  const hash = [...normalise(earTag)].reduce((total, char) => (total * 31 + char.charCodeAt(0)) % 100000, 0)
  return animals[hash % animals.length]
}

// Saved animals with their herd record and a readable movement date, for the
// summary table
function animalRows(data) {
  return getAnimals(data).map((animal) => ({
    earTag: animal.earTag,
    date: formatDate(animal.date),
    herdAnimal: findHerdAnimal(data, animal.earTag)
  }))
}

router.get(`${BASE}/ear-tag-numbers`, (req, res) => {
  res.render(`${VIEWS}/ear-tag-numbers`, { maxDate: todayForDatePicker() })
})

router.post(`${BASE}/ear-tag-numbers`, (req, res) => {
  const data = req.session.data
  // Stored without spaces and in capitals, for example UK123456123456
  const earTag = String(data['on-movement-ear-tag'] || '').replace(/\s/g, '').toUpperCase()
  const date = String(data['on-movement-date'] || '').trim()
  data['on-movement-ear-tag'] = earTag
  data['on-movement-date'] = date

  const errors = {}

  if (!earTag) {
    errors['on-movement-ear-tag'] = 'Enter the full animal ear tag number'
  } else {
    const index = currentIndex(data)
    const isDuplicate = getAnimals(data).some((animal, i) => i !== index && normalise(animal.earTag) === normalise(earTag))
    if (isDuplicate) {
      errors['on-movement-ear-tag'] = 'This ear tag number has already been added to this movement'
    }
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  if (!date) {
    errors['on-movement-date'] = 'Enter the movement date'
  } else {
    const parsed = parseDatePickerValue(date)
    if (!parsed) {
      errors['on-movement-date'] = 'Movement date must be a real date, for example 27/3/2026'
    } else if (parsed > today) {
      errors['on-movement-date'] = 'Movement date must be today or in the past'
    }
  }

  if (Object.keys(errors).length > 0) {
    return res.render(`${VIEWS}/ear-tag-numbers`, { errors, maxDate: todayForDatePicker() })
  }

  res.redirect(`${BASE}/check-movement-details`)
})

router.get(`${BASE}/check-movement-details`, (req, res) => {
  const data = req.session.data
  // Nothing loaded, for example after pressing Back from the summary table
  if (!data['on-movement-ear-tag']) {
    return res.redirect(getAnimals(data).length ? `${BASE}/movement-summary` : `${BASE}/ear-tag-numbers`)
  }

  res.render(`${VIEWS}/check-movement-details`, {
    herdAnimal: findHerdAnimal(data, data['on-movement-ear-tag']),
    movementDate: formatDate(data['on-movement-date'])
  })
})

router.post(`${BASE}/check-movement-details`, (req, res) => {
  const data = req.session.data
  if (data['on-movement-ear-tag']) {
    const animal = { earTag: data['on-movement-ear-tag'], date: data['on-movement-date'] }
    const animals = getAnimals(data)
    const index = currentIndex(data)
    if (animals[index]) {
      animals[index] = animal
    } else {
      animals.push(animal)
    }
    data['on-movement-animals'] = animals
  }
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/movement-summary`)
})

// Summary table "Change": load a saved animal and show its check page
router.get(`${BASE}/animal/:index/change`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const animal = getAnimals(data)[index]
  if (!animal) {
    return res.redirect(`${BASE}/movement-summary`)
  }
  clearCurrentAnimal(data)
  data['on-movement-ear-tag'] = animal.earTag
  data['on-movement-date'] = animal.date
  data['on-movement-current'] = index
  res.redirect(`${BASE}/check-movement-details`)
})

// Summary table "Remove": load a saved animal, then ask to confirm
router.get(`${BASE}/animal/:index/remove`, (req, res) => {
  const data = req.session.data
  const index = Number(req.params.index)
  const animal = getAnimals(data)[index]
  if (!animal) {
    return res.redirect(`${BASE}/movement-summary`)
  }
  clearCurrentAnimal(data)
  data['on-movement-ear-tag'] = animal.earTag
  data['on-movement-date'] = animal.date
  data['on-movement-current'] = index
  res.redirect(`${BASE}/remove-animal`)
})

router.get(`${BASE}/remove-animal`, (req, res) => {
  if (currentIndex(req.session.data) < 0) {
    return res.redirect(`${BASE}/movement-summary`)
  }
  res.render(`${VIEWS}/remove-animal`)
})

router.post(`${BASE}/remove-animal`, (req, res) => {
  const data = req.session.data
  const index = currentIndex(data)
  if (index >= 0) {
    const animals = getAnimals(data)
    animals.splice(index, 1)
    data['on-movement-animals'] = animals
  }
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/movement-summary`)
})

// "No" on the remove page - leave the animal in the movement
router.get(`${BASE}/cancel-remove`, (req, res) => {
  clearCurrentAnimal(req.session.data)
  res.redirect(`${BASE}/movement-summary`)
})

router.get(`${BASE}/movement-summary`, (req, res) => {
  // Anything half entered is dropped, for example after pressing Back
  clearCurrentAnimal(req.session.data)
  res.render(`${VIEWS}/movement-summary`, { animals: animalRows(req.session.data) })
})

router.post(`${BASE}/movement-summary`, (req, res) => {
  const data = req.session.data
  const addAnother = data['on-movement-add-another']
  const errors = {}

  if (!addAnother) {
    errors['on-movement-add-another'] = 'Select yes to add more animals or no to continue'
  } else if (addAnother === 'no' && getAnimals(data).length === 0) {
    errors['on-movement-add-another'] = 'Add at least one animal before continuing'
  }

  if (Object.keys(errors).length > 0) {
    return res.render(`${VIEWS}/movement-summary`, { errors, animals: animalRows(data) })
  }

  delete data['on-movement-add-another']

  if (addAnother === 'yes') {
    clearCurrentAnimal(data)
    return res.redirect(`${BASE}/ear-tag-numbers`)
  }

  res.redirect(`${BASE}/submit`)
})

router.get(`${BASE}/submit`, (req, res) => {
  if (getAnimals(req.session.data).length === 0) {
    return res.redirect(`${BASE}/movement-summary`)
  }
  res.render(`${VIEWS}/submit`)
})

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  // Already sent, for example after pressing Back from the confirmation page
  if (getAnimals(data).length === 0) {
    return res.redirect(`${BASE}/movement-summary`)
  }
  // Kept for the confirmation title once the movement is cleared
  data['on-movement-reported-count'] = getAnimals(data).length
  delete data['on-movement-animals']
  delete data['on-movement-add-another']
  clearCurrentAnimal(data)
  res.redirect(`${BASE}/confirmation`)
})

router.post(`${BASE}/confirmation`, (req, res) => {
  res.redirect('/mvp-front-office/v8/my-holdings/holding-overview')
})

module.exports = router
