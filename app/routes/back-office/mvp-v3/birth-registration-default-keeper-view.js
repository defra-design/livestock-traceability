const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Copy of the front office v7 birth registration flow, from calf-details onwards.
// Fields and validation match the single-page (back office view) form: only
// the ear tag number is required.
const BASE = '/livestock-back-office/mvp/v3/birth-registration/default-keeper-view'
const VIEWS = 'livestock-back-office/mvp/v3/birth-registration/default-keeper-view'
const START = '/livestock-back-office/mvp/v3/'

// Details of the calf currently being entered or edited. Saved calves are
// copied into data['calves'] from these fields on the check page.
const CALF_FIELDS = [
  'date-of-receipt', 'ear-tag-number', 'dob', 'dob-day', 'dob-month', 'dob-year', 'sex',
  'breed', 'dam-type', 'genetic-dam-number', 'surrogate-dam-number',
  'sire-number', 'sire-name'
]

function getCalves(data) {
  return Array.isArray(data['calves']) ? data['calves'] : []
}

function clearCurrentCalf(data) {
  CALF_FIELDS.forEach(f => delete data[f])
  delete data['current-calf']
  delete data['change']
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

function returnToCheck(req, res, normalPath) {
  if (req.session.data['change'] === 'true') {
    delete req.session.data['change']
    return res.redirect(`${BASE}/check-calf-details`)
  }
  res.redirect(normalPath)
}

router.get(`${BASE}/calf-details`, (req, res) => {
  res.render(`${VIEWS}/calf-details`, { maxDob: todayForDatePicker() })
})

router.post(`${BASE}/calf-details`, (req, res) => {
  const data = req.session.data

  // The ear tag number is the only required answer, as on the single page form
  if (!data['ear-tag-number']) {
    return res.render(`${VIEWS}/calf-details`, {
      errors: { 'ear-tag-number': 'Enter all or part of the animal ear tag number you are registering' },
      maxDob: todayForDatePicker()
    })
  }

  // Date picker gives a single d/m/yyyy value - split it into the
  // dob-day/month/year fields the rest of the journey reads
  const dobParts = (data['dob'] || '').trim().split('/')
  if (dobParts.length === 3 && dobParts.every(Boolean)) {
    [data['dob-day'], data['dob-month'], data['dob-year']] = dobParts
  } else {
    delete data['dob-day']
    delete data['dob-month']
    delete data['dob-year']
  }

  returnToCheck(req, res, `${BASE}/dam-details`)
})

router.get(`${BASE}/dam-details`, (req, res) => {
  res.render(`${VIEWS}/dam-details`)
})

router.post(`${BASE}/dam-details`, (req, res) => {
  const data = req.session.data

  // Optional, as on the single page form: with no answer, go on to the sire
  if (data['dam-type'] === 'surrogate') {
    return res.redirect(`${BASE}/surrogate-dam`)
  }
  if (data['dam-type'] === 'genetic') {
    return res.redirect(`${BASE}/genetic-dam`)
  }
  returnToCheck(req, res, `${BASE}/sire-details`)
})

router.get(`${BASE}/surrogate-dam`, (req, res) => {
  res.render(`${VIEWS}/surrogate-dam`)
})

// Dam ear tag numbers are optional, as on the single page form
router.post(`${BASE}/surrogate-dam`, (req, res) => {
  returnToCheck(req, res, `${BASE}/sire-details`)
})

router.get(`${BASE}/genetic-dam`, (req, res) => {
  res.render(`${VIEWS}/genetic-dam`)
})

router.post(`${BASE}/genetic-dam`, (req, res) => {
  returnToCheck(req, res, `${BASE}/sire-details`)
})

router.get(`${BASE}/sire-details`, (req, res) => {
  res.render(`${VIEWS}/sire-details`)
})

router.post(`${BASE}/sire-details`, (req, res) => {
  returnToCheck(req, res, `${BASE}/check-calf-details`)
})

router.get(`${BASE}/check-calf-details`, (req, res) => {
  // Nothing loaded, for example after pressing Back from the tag list
  if (!req.session.data['ear-tag-number']) {
    return res.redirect(`${BASE}/tag-list`)
  }
  res.render(`${VIEWS}/check-calf-details`)
})

router.post(`${BASE}/check-calf-details`, (req, res) => {
  const data = req.session.data
  if (data['ear-tag-number']) {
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
  }
  clearCurrentCalf(data)
  res.redirect(`${BASE}/tag-list`)
})

// Load a saved calf into the current calf fields so it can be checked and changed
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

// Tag list "Change": load a saved calf and show its check page, where each
// section links to its own page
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
  res.redirect(`${BASE}/check-calf-details`)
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

// As on the single page flow: yes adds another animal, anything else goes on
// to submit
router.post(`${BASE}/tag-list`, (req, res) => {
  const data = req.session.data
  const addAnother = data['add-another']
  delete data['add-another']

  if (addAnother === 'yes') {
    clearCurrentCalf(data)
    return res.redirect(`${BASE}/calf-details`)
  }

  res.redirect(`${BASE}/submit`)
})

router.get(`${BASE}/submit`, (req, res) => {
  if (getCalves(req.session.data).length === 0) {
    return res.redirect(`${BASE}/tag-list`)
  }
  res.render(`${VIEWS}/submit`)
})

router.post(`${BASE}/submit`, (req, res) => {
  const data = req.session.data
  // Already sent, for example after pressing Back from the confirmation page
  if (getCalves(data).length === 0) {
    return res.redirect(`${BASE}/tag-list`)
  }
  data['registered-count'] = getCalves(data).length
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

router.post(`${BASE}/confirmation`, (req, res) => {
  res.redirect(START)
})

module.exports = router
