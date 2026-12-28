const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Report a cattle on movement and Report a cattle off movement for a keeper.
// Both journeys share these routes and the templates in report-movement: find
// the holding, enter one animal at a time, check it, preview them all, then
// send. Based on the keeper's own journeys (mvp-front-office/v8/report-on-movement
// and report-off-movement), with the back office birth and death conventions.
const V4 = '/livestock-back-office/mvp/v4'
const START = `${V4}/`
const VIEWS = 'livestock-back-office/mvp/v4/report-movement'

const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')

// Used when a page is opened directly without choosing a holding
const DEFAULT_HOLDING_ID = 'holding-001'

// Mock signed-in back office staff member, as in the birth flow
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'Livestock support team',
  email: 'sarah.thompson@example.com'
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const pad = value => String(value).padStart(2, '0')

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

// Date pickers give a d/m/yyyy value. Returns a Date, or null if it isn't a real one.
function parseDate(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!match) return null
  const [day, month, year] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

function isInFuture(date) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return date > today
}

// For example "5 January 1978"
function formatDate(date) {
  return date ? `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}` : ''
}

// For example "9 December 2026 at 10:46am"
function formatDateTime(date) {
  const hour = date.getHours()
  return `${formatDate(date)} at ${hour % 12 || 12}:${pad(date.getMinutes())}${hour < 12 ? 'am' : 'pm'}`
}

// Today as d/m/yyyy, the format the date picker uses for data-max-date
function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

// UK tags are UK and 12 numbers. Tags from other countries vary in length.
function isFullEarTag(value) {
  return /^UK\d{12}$/.test(value) || /^(?!UK)[A-Z]{2}\d{8,12}$/.test(value)
}

// Results per page, as in the other v4 results tables
const PAGE_SIZE = 25

function paginate(items, requestedPage, pageHref) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const page = Math.min(Math.max(parseInt(requestedPage, 10) || 1, 1), totalPages)
  return {
    pageItems: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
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

// Off movements: the animal is on the holding, so it is chosen from the herd
function herdAnimals(data) {
  return data.livestockSameHerd.animals.filter(animal => animal.status === 'Alive')
}

function findOffAnimal(data, earTag) {
  return herdAnimals(data).find(animal => animal.earTagNumber === earTag) || null
}

// On movements: the animal comes from another holding, so its full ear tag is
// typed and looked up in the national record. Any full ear tag is accepted:
// for one we don't hold, borrow a national record's details, always the same
// one for the same ear tag.
function findOnAnimal(data, earTag) {
  const animals = data.livestock.animals.filter(animal => animal.status === 'Alive')
  const match = animals.find(animal => animal.earTagNumber === earTag)
  if (match || !earTag) return match || null
  const hash = [...earTag].reduce((total, char) => (total * 31 + char.charCodeAt(0)) % 100000, 0)
  return animals[hash % animals.length]
}

const MOVEMENTS = [
  {
    direction: 'on',
    findAnimal: findOnAnimal,
    referencePrefix: 'ON',
    tagError: 'Enter the full animal ear tag number, for example UK123456123456'
  },
  {
    direction: 'off',
    findAnimal: findOffAnimal,
    referencePrefix: 'OFF',
    tagError: 'Enter all or part of the animal ear tag number and select it from the list'
  }
]

// Everything the form posts. Read from the request then taken out of the
// session, so the two journeys never fill in each other's answers.
const FORM_FIELDS = ['movement-receipt-type', 'movement-receipt-date', 'movement-date', 'movement-ear-tag', 'movement-add-another']

MOVEMENTS.forEach(({ direction, findAnimal, referencePrefix, tagError }) => {
  const base = `${V4}/report-${direction}-movement`
  const sessionKey = `bo-${direction}-movement`

  // The report is kept under one session key:
  //   holdingId, startedAt, search
  //   animals: those added to the report
  //   current: { index, animal }, the animal on the check page. index is its
  //     place in animals, or -1 if it has not been added yet
  //   receipt: shown on the confirmation page
  function getReport(req) {
    const data = req.session.data
    if (!data[sessionKey] || !Array.isArray(data[sessionKey].animals)) {
      data[sessionKey] = { animals: [] }
    }
    return data[sessionKey]
  }

  // An animal's answers as they are played back, with its details from the record
  function animalInfo(req, animal) {
    const date = parseDate(animal.date)
    return {
      earTag: animal.earTag,
      receiptDate: formatDate(parseDate(animal.receiptDate)),
      movementDate: formatDate(date),
      // yyyymmdd, so the column sorts in date order
      movementDateSort: date ? `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` : '0',
      record: findAnimal(req.session.data, animal.earTag)
    }
  }

  function detailsLocals(req, extra) {
    const report = getReport(req)
    // Opened from a Change link on the check page
    const isChange = req.query.from === 'check' && Boolean(report.current)
    let backHref = `${base}/holding-search${report.search ? `?search=${encodeURIComponent(report.search)}` : ''}`
    if (isChange) {
      backHref = `${base}/check-movement-details`
    } else if (report.animals.length) {
      // Never to the holding search once there are animals, as choosing a
      // holding there starts a new report
      backHref = `${base}/movement-preview`
    }
    return {
      answers: report.current ? report.current.animal : {},
      herd: direction === 'off' ? herdAnimals(req.session.data) : [],
      isChange,
      backHref,
      maxDate: todayForDatePicker(),
      todayLabel: formatDate(new Date()),
      ...extra
    }
  }

  function previewLocals(req, extra) {
    const report = getReport(req)
    const rows = report.animals.map((animal, index) => ({ ...animalInfo(req, animal), index }))
    return {
      paging: paginate(rows, req.query.page, number => `${base}/movement-preview?page=${number}`),
      // Back to the last animal added, or to the form if there are none
      backHref: rows.length ? `${base}/animal/${rows.length - 1}` : `${base}/movement-details`,
      ...extra
    }
  }

  router.use(base, (req, res, next) => {
    FORM_FIELDS.forEach(field => delete req.session.data[field])

    res.locals.base = base
    res.locals.direction = direction
    res.locals.serviceCaption = `Report a cattle ${direction} movement`
    // The holding shown in the sidebar
    res.locals.keeperHolding = findHolding(getReport(req).holdingId) || findHolding(DEFAULT_HOLDING_ID)

    // Save before redirecting, so the next page never loads with old answers
    const redirect = res.redirect.bind(res)
    res.redirect = (...args) => req.session.save(() => redirect(...args))
    next()
  })

  // Linked from the services page: clear any previous report
  router.get(`${base}/start`, (req, res) => {
    delete req.session.data[sessionKey]
    res.redirect(`${base}/holding-search`)
  })

  router.get(`${base}/holding-search`, (req, res) => {
    const search = String(req.query.search || '').trim()
    getReport(req).search = search
    res.render(`${VIEWS}/holding-search`, { search, results: searchHoldings(search) })
  })

  // Holding chosen from the results table: start a new report for it
  router.get(`${base}/select-holding/:holdingId`, (req, res) => {
    const holding = findHolding(req.params.holdingId)
    if (!holding) {
      return res.redirect(`${base}/holding-search`)
    }
    req.session.data[sessionKey] = {
      holdingId: holding.id,
      startedAt: new Date().toISOString(),
      search: getReport(req).search,
      animals: []
    }
    res.redirect(`${base}/movement-details`)
  })

  router.get(`${base}/movement-details`, (req, res) => {
    res.render(`${VIEWS}/movement-details`, detailsLocals(req))
  })

  router.post(`${base}/movement-details`, (req, res) => {
    const report = getReport(req)
    const index = report.current ? report.current.index : -1
    const answer = field => String(req.body[field] || '').trim()

    const receiptType = answer('movement-receipt-type') === 'custom' ? 'custom' : 'today'
    const animal = {
      receiptType,
      receiptDate: receiptType === 'today' ? todayForDatePicker() : answer('movement-receipt-date'),
      date: answer('movement-date'),
      // Stored in capitals without spaces, for example UK123456123456
      earTag: answer('movement-ear-tag').toUpperCase().replace(/\s/g, '')
    }

    const errors = {}

    const receiptDate = parseDate(animal.receiptDate)
    if (!animal.receiptDate) {
      errors['movement-receipt-date'] = 'Enter the date of receipt'
    } else if (!receiptDate) {
      errors['movement-receipt-date'] = 'Date of receipt must be a real date, for example 27/3/2026'
    } else if (isInFuture(receiptDate)) {
      errors['movement-receipt-date'] = 'Date of receipt must be today or in the past'
    }

    const movementDate = parseDate(animal.date)
    if (!animal.date) {
      errors['movement-date'] = `Enter the ${direction} movement date`
    } else if (!movementDate) {
      errors['movement-date'] = `${direction === 'on' ? 'On' : 'Off'} movement date must be a real date, for example 27/3/2026`
    } else if (isInFuture(movementDate)) {
      errors['movement-date'] = `${direction === 'on' ? 'On' : 'Off'} movement date must be today or in the past`
    }

    const isKnownTag = direction === 'on' ? isFullEarTag(animal.earTag) : Boolean(findAnimal(req.session.data, animal.earTag))
    if (!isKnownTag) {
      errors['movement-ear-tag'] = tagError
    } else if (report.animals.some((other, i) => i !== index && other.earTag === animal.earTag)) {
      errors['movement-ear-tag'] = 'This animal ear tag number has already been added to this report'
    }

    if (Object.keys(errors).length > 0) {
      return res.render(`${VIEWS}/movement-details`, detailsLocals(req, { answers: animal, errors }))
    }

    report.current = { index, animal }
    res.redirect(`${base}/check-movement-details`)
  })

  router.get(`${base}/check-movement-details`, (req, res) => {
    const { current } = getReport(req)
    // Nothing to check, for example after pressing Back from the preview
    if (!current) {
      return res.redirect(`${base}/movement-preview`)
    }
    res.render(`${VIEWS}/check-movement-details`, {
      animal: animalInfo(req, current.animal),
      backHref: current.index === -1 ? `${base}/movement-details` : `${base}/movement-preview`
    })
  })

  router.post(`${base}/check-movement-details`, (req, res) => {
    const report = getReport(req)
    if (report.current) {
      const { index, animal } = report.current
      if (report.animals[index]) {
        report.animals[index] = animal
      } else {
        report.animals.push(animal)
      }
      delete report.current
    }
    res.redirect(`${base}/movement-preview`)
  })

  // Preview ear tag and Remove links: load an animal, then check or remove it
  function loadAnimal(nextPage) {
    return (req, res) => {
      const report = getReport(req)
      const index = Number(req.params.index)
      const animal = report.animals[index]
      if (!animal) {
        return res.redirect(`${base}/movement-preview`)
      }
      report.current = { index, animal }
      res.redirect(`${base}/${nextPage}`)
    }
  }
  router.get(`${base}/animal/:index`, loadAnimal('check-movement-details'))
  router.get(`${base}/animal/:index/remove`, loadAnimal('remove-animal'))

  router.get(`${base}/remove-animal`, (req, res) => {
    const { current } = getReport(req)
    if (!current || current.index === -1) {
      return res.redirect(`${base}/movement-preview`)
    }
    res.render(`${VIEWS}/remove-animal`, { earTag: current.animal.earTag })
  })

  router.post(`${base}/remove-animal`, (req, res) => {
    const report = getReport(req)
    if (report.current && report.current.index !== -1) {
      report.animals.splice(report.current.index, 1)
    }
    delete report.current
    res.redirect(`${base}/movement-preview`)
  })

  router.get(`${base}/movement-preview`, (req, res) => {
    // Any animal opened but not saved is dropped, for example after pressing Back
    delete getReport(req).current
    res.render(`${VIEWS}/movement-preview`, previewLocals(req))
  })

  router.post(`${base}/movement-preview`, (req, res) => {
    const report = getReport(req)
    const addAnother = req.body['movement-add-another']

    if (addAnother === 'yes') {
      delete report.current
      return res.redirect(`${base}/movement-details`)
    }
    if (addAnother === 'no' && report.animals.length) {
      return res.redirect(`${base}/submit`)
    }
    res.render(`${VIEWS}/movement-preview`, previewLocals(req, {
      addAnother,
      errors: {
        'movement-add-another': addAnother === 'no' ? 'Add at least one animal before continuing' : 'Select yes to add more animals or no to continue'
      }
    }))
  })

  router.get(`${base}/submit`, (req, res) => {
    const { animals } = getReport(req)
    if (!animals.length) {
      return res.redirect(`${base}/movement-preview`)
    }
    res.render(`${VIEWS}/submit`, { animals })
  })

  router.post(`${base}/submit`, (req, res) => {
    const report = getReport(req)
    // Already sent, for example after pressing Back from the confirmation page
    if (!report.animals.length) {
      return res.redirect(`${base}/movement-preview`)
    }
    const now = new Date()
    const { cph, holdingName, businessName, address } = res.locals.keeperHolding
    // Only the receipt is kept once the report is sent
    req.session.data[sessionKey] = {
      animals: [],
      holdingId: report.holdingId,
      receipt: {
        reference: `${referencePrefix}-${now.getTime().toString().slice(-8)}`,
        count: report.animals.length,
        startedAt: formatDateTime(report.startedAt ? new Date(report.startedAt) : now),
        submittedAt: formatDateTime(now),
        submittedBy: SIGNED_IN_STAFF,
        holding: { cph, holdingName, businessName, address }
      }
    }
    res.redirect(`${base}/confirmation`)
  })

  router.get(`${base}/confirmation`, (req, res) => {
    const { receipt } = getReport(req)
    // Nothing has been sent, for example the page was opened directly
    if (!receipt) {
      return res.redirect(START)
    }
    res.render(`${VIEWS}/confirmation`, { receipt })
  })
})

module.exports = router
