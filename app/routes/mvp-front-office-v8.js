const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

function getSelectedHolding(req) {
  const holdingsData = req.session.data.holdingsSingleCph
  const holdingId = req.session.data['holding-id'] || 'holding-001'
  return holdingsData.holdings.find((h) => h.id === holdingId) || holdingsData.holdings[0]
}

// Dummy data for now - a real animal error record data source will
// replace this once the JSON is built.
function getErrorRecords() {
  return [
    {
      id: '0987-9875',
      earTagNumber: 'UK324537467886',
      date: '11-08-2025',
      dateOfBirth: '09-07-2025',
      dateOfRegistration: '10-08-2025',
      category: 'Late registration',
      reason: 'Date of birth is over the 27-day deadline to report a calf birth.',
      evidenceHtml: `
        <p class="govuk-body">A Notice of Registration will be sent to your email address. You will need to go through the BCMS appeals process to get this amended to a passport.</p>
        <p class="govuk-body">A Notice of Registration means that the animal cannot:</p>
        <ul class="govuk-list govuk-list--bullet">
          <li>move off your holding alive unless you have a movement licence</li>
          <li>enter the food chain</li>
        </ul>
        <p class="govuk-body govuk-!-margin-bottom-0">You can continue to register the birth of any calves this animal produces in the usual way.</p>
      `,
      status: 'Passport refused'
    },
    {
      id: '6780-5907',
      hidden: true,
      earTagNumber: 'UK324537467887',
      date: '12-08-2025',
      dateOfBirth: '29-07-2025',
      dateOfRegistration: '10-08-2025',
      category: 'Dam calved again too soon',
      reason: 'The genetic dam appears to have given birth in the past 240 days.',
      evidence: 'You may need to provide a DNA test confirming the calf and dam to confirm parentage. Please provide the information within 27 days of the animal’s date of birth.',
      status: 'In review'
    },
    {
      id: '2987-1984',
      earTagNumber: 'UK324537467888',
      date: '13-08-2025',
      dateOfBirth: '29-07-2025',
      dateOfRegistration: '10-08-2025',
      category: 'Dam is too young',
      reason: 'Genetic/surrogate dam appears to be 12-15 months old at the time of calving.',
      evidenceHtml: `
        <p class="govuk-body">You will need to provide the dam’s calving history to prove the ages of the dam and calf by email.</p>
        <p class="govuk-body">If the dam is no longer on your holding, contact BCMS and we can help to resolve the issue.</p>
        <h3 class="govuk-heading-s">Notice of Registration</h3>
        <p class="govuk-body">A Notice of Registration will also be issued.</p>
        <p class="govuk-body">A Notice of Registration means that the animal cannot:</p>
        <ul class="govuk-list govuk-list--bullet">
          <li>move off your holding alive unless you have a movement licence</li>
          <li>enter the food chain</li>
        </ul>
        <p class="govuk-body">You can continue to register the birth of any calves this animal produces in the usual way.</p>
        <p class="govuk-body govuk-!-margin-bottom-0">If you can provide the information needed, this may be amended to a passport.</p>
      `,
      status: 'Action needed'
    },
    {
      id: '3104-2276',
      earTagNumber: 'UK324537467889',
      date: '14-08-2025',
      dateOfBirth: '30-07-2025',
      dateOfRegistration: '11-08-2025',
      category: 'Excessive calving',
      reason: 'Dam has registered three or more calves in the past 240 days',
      evidenceHtml: `
        <p class="govuk-body">The dam you have registered appears to have registered more than three calves in the past 240 days.</p>
        <p class="govuk-body">You can contact BCMS via telephone or email to discuss next steps and resolve the issue.</p>
        <h3 class="govuk-heading-s">Notice of Registration</h3>
        <p class="govuk-body">A Notice of Registration will also be issued.</p>
        <p class="govuk-body">A Notice of Registration means that the animal cannot:</p>
        <ul class="govuk-list govuk-list--bullet">
          <li>move off your holding alive unless you have a licence</li>
          <li>enter the food chain</li>
        </ul>
        <p class="govuk-body">You can continue to register the birth of any calves this animal produces in the usual way.</p>
        <p class="govuk-body govuk-!-margin-bottom-0">If you can provide the information needed, this may be amended to a passport.</p>
      `,
      status: 'Action needed'
    }
  ]
}

const birthRegistrations = require('../data/table-data/birth-registrations.json')

const registrationStatusClasses = {
  'Pending validation': 'govuk-tag--yellow',
  Approved: 'govuk-tag--green'
}

function getBirthRegistration(reference) {
  const registration = birthRegistrations.find((r) => r.reference === reference)

  if (!registration) {
    return null
  }

  const isPending = registration.status === 'Pending validation'
  const errorCount = registration.animals.reduce((total, animal) => total + animal.errors, 0)

  return {
    ...registration,
    total: registration.animals.length,
    errorCount: isPending ? null : errorCount,
    statusClass: registrationStatusClasses[registration.status],
    isPending
  }
}

function getBirthSubmissions() {
  const registrations = birthRegistrations.map((r) => {
    const registration = getBirthRegistration(r.reference)

    return {
      reference: registration.reference,
      date: registration.dateRegistered,
      total: registration.total,
      errorCount: registration.errorCount,
      status: registration.status,
      statusClass: registration.statusClass,
      href: `/mvp-front-office/v8/register-animal/submission-detail/${registration.reference}`
    }
  })

  return [
    // Dummy draft - drafts are not yet part of the registrations data source.
    {
      reference: '9872-9873',
      date: '05-05-2026',
      total: 2,
      errorCount: null,
      status: 'Draft',
      statusClass: 'govuk-tag--blue',
      href: '/mvp-front-office/v8/register-animal/submission-detail-draft'
    },
    ...registrations
  ]
}

function getMovementSubmissions() {
  return [
    {
      reference: '4HNB-8WKT',
      date: '05-05-2026',
      total: 2,
      errorCount: null,
      status: 'Draft',
      statusClass: 'govuk-tag--blue',
      movementType: 'On-movement',
      href: '#'
    },
    {
      reference: 'P9RE-3MXC',
      date: '08-05-2026',
      total: 4,
      errorCount: null,
      status: 'Pending validation',
      statusClass: 'govuk-tag--yellow',
      movementType: 'Off-movement',
      href: '#'
    },
    {
      reference: 'V2TL-6DQH',
      date: '01-05-2026',
      total: 12,
      errorCount: 1,
      status: 'Approved',
      statusClass: 'govuk-tag--green',
      movementType: 'On-movement',
      href: '#'
    }
  ]
}

function getDeathSubmissions() {
  return [
    {
      reference: 'X7GF-4NRA',
      date: '05-05-2026',
      total: 2,
      errorCount: null,
      status: 'Draft',
      statusClass: 'govuk-tag--blue',
      href: '#'
    },
    {
      reference: 'C3YW-8PJM',
      date: '08-05-2026',
      total: 2,
      errorCount: null,
      status: 'Pending validation',
      statusClass: 'govuk-tag--yellow',
      href: '#'
    },
    {
      reference: 'K5DV-2HLS',
      date: '01-05-2026',
      total: 12,
      errorCount: 1,
      status: 'Approved',
      statusClass: 'govuk-tag--green',
      href: '#'
    }
  ]
}

function parseDDMMYYYY(dateString) {
  const [day, month, year] = dateString.split('-')
  return new Date(`${year}-${month}-${day}`).getTime()
}

function paginateSubmissions(submissions, req, basePath, pageParam = 'page') {
  const pageSize = 25
  const totalPages = Math.max(1, Math.ceil(submissions.length / pageSize))
  const requestedPage = parseInt(req.query[pageParam], 10) || 1
  const page = Math.min(Math.max(requestedPage, 1), totalPages)

  const pagedSubmissions = submissions.slice((page - 1) * pageSize, page * pageSize)

  const pageHref = (pageNumber) => {
    const params = new URLSearchParams()
    params.set(pageParam, pageNumber)
    return `${basePath}?${params.toString()}`
  }

  const pagination = totalPages > 1 ? {
    previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
    next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
    items: Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => ({
      number: pageNumber,
      current: pageNumber === page,
      href: pageHref(pageNumber)
    }))
  } : null

  const showingFrom = submissions.length === 0 ? 0 : (page - 1) * pageSize + 1
  const showingTo = Math.min(page * pageSize, submissions.length)

  return { pagedSubmissions, pagination, showingFrom, showingTo, totalSubmissions: submissions.length }
}

router.get('/mvp-front-office/v8/my-holdings/register-cattle-birth', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v8/my-holdings/register-cattle-birth'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getBirthSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v8/my-holdings/register-cattle-birth', {
    holding,
    draftSubmissions,
    totalDrafts: draftSubmissions.length,
    sentSubmissions: sent.pagedSubmissions,
    sentPagination: sent.pagination,
    sentShowingFrom: sent.showingFrom,
    sentShowingTo: sent.showingTo,
    totalSent: sent.totalSubmissions
  })
})

router.get('/mvp-front-office/errors-empty-states/my-holdings/register-cattle-birth', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/errors-empty-states/my-holdings/register-cattle-birth'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getBirthSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/errors-empty-states/my-holdings/register-cattle-birth', {
    holding,
    draftSubmissions,
    totalDrafts: draftSubmissions.length,
    sentSubmissions: sent.pagedSubmissions,
    sentPagination: sent.pagination,
    sentShowingFrom: sent.showingFrom,
    sentShowingTo: sent.showingTo,
    totalSent: sent.totalSubmissions
  })
})

router.get('/mvp-front-office/v8/my-holdings/register-cattle-birth/remove-draft', (req, res) => {
  const submission = getBirthSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v8/my-holdings/register-cattle-birth')
  }

  res.render('mvp-front-office/v8/my-holdings/remove-draft-registration', { submission })
})

router.get('/mvp-front-office/v8/register-animal/submission-detail/:reference', (req, res) => {
  const registration = getBirthRegistration(req.params.reference)

  if (!registration) {
    return res.redirect('/mvp-front-office/v8/my-holdings/holding-overview')
  }

  // Link ear tags to existing animals; unknown ones get a dead link
  const knownTags = [...req.session.data.livestockSameHerd.animals, ...req.session.data.pendingValidation.animals]
    .map((a) => a.earTagNumber.toLowerCase())
  registration.animals = registration.animals.map((animal) => ({
    ...animal,
    href: knownTags.includes(animal.earTagNumber.toLowerCase())
      ? `/mvp-front-office/v8/my-holdings/cattle/${animal.earTagNumber}`
      : '#'
  }))

  res.render('mvp-front-office/v8/register-animal/submission-detail', { registration })
})

// Movement and death report details, linked from the activity history page
const movementReports = require('../data/table-data/movement-reports.json')
const deathReports = require('../data/table-data/death-reports.json')

function getReportDetail(req, reports, reference) {
  const report = reports.find((r) => r.reference === reference)

  if (!report) {
    return null
  }

  const isPending = report.status === 'Pending validation'
  const knownTags = [...req.session.data.livestockSameHerd.animals, ...req.session.data.pendingValidation.animals]
    .map((a) => a.earTagNumber.toLowerCase())

  return {
    ...report,
    total: report.animals.length,
    errorCount: isPending ? null : report.animals.reduce((total, animal) => total + animal.errors, 0),
    isPending,
    animals: report.animals.map((animal) => ({
      ...animal,
      href: knownTags.includes(animal.earTagNumber.toLowerCase())
        ? `/mvp-front-office/v8/my-holdings/cattle/${animal.earTagNumber}`
        : '#'
    }))
  }
}

router.get('/mvp-front-office/v8/report-movement/submission-detail/:reference', (req, res) => {
  const report = getReportDetail(req, movementReports, req.params.reference)

  if (!report) {
    return res.redirect('/mvp-front-office/v8/my-holdings/activity-history')
  }

  res.render('mvp-front-office/v8/report-movement/submission-detail', { report })
})

router.get('/mvp-front-office/v8/report-death/submission-detail/:reference', (req, res) => {
  const report = getReportDetail(req, deathReports, req.params.reference)

  if (!report) {
    return res.redirect('/mvp-front-office/v8/my-holdings/activity-history')
  }

  res.render('mvp-front-office/v8/report-death/submission-detail', { report })
})

// Removing a draft birth, movement or death report returns to its own list
;['register-cattle-birth', 'report-cattle-movement', 'report-cattle-death'].forEach((page) => {
  router.post(`/mvp-front-office/v8/my-holdings/${page}/remove-draft`, (req, res) => {
    const removedDraftReferences = req.session.data.removedDraftReferences || []
    removedDraftReferences.push(req.body['draft-reference'])
    req.session.data.removedDraftReferences = removedDraftReferences

    res.redirect(`/mvp-front-office/v8/my-holdings/${page}`)
  })
})

router.get('/mvp-front-office/v8/my-holdings/report-cattle-movement', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v8/my-holdings/report-cattle-movement'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getMovementSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v8/my-holdings/report-cattle-movement', {
    holding,
    draftSubmissions,
    totalDrafts: draftSubmissions.length,
    sentSubmissions: sent.pagedSubmissions,
    sentPagination: sent.pagination,
    sentShowingFrom: sent.showingFrom,
    sentShowingTo: sent.showingTo,
    totalSent: sent.totalSubmissions
  })
})

router.get('/mvp-front-office/v8/my-holdings/report-cattle-movement/remove-draft', (req, res) => {
  const submission = getMovementSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v8/my-holdings/report-cattle-movement')
  }

  res.render('mvp-front-office/v8/my-holdings/remove-draft-registration', {
    submission,
    totalLabel: 'Total movements',
    basePath: '/mvp-front-office/v8/my-holdings/report-cattle-movement'
  })
})

router.get('/mvp-front-office/v8/my-holdings/report-cattle-death', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v8/my-holdings/report-cattle-death'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getDeathSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v8/my-holdings/report-cattle-death', {
    holding,
    draftSubmissions,
    totalDrafts: draftSubmissions.length,
    sentSubmissions: sent.pagedSubmissions,
    sentPagination: sent.pagination,
    sentShowingFrom: sent.showingFrom,
    sentShowingTo: sent.showingTo,
    totalSent: sent.totalSubmissions
  })
})

router.get('/mvp-front-office/v8/my-holdings/report-cattle-death/remove-draft', (req, res) => {
  const submission = getDeathSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v8/my-holdings/report-cattle-death')
  }

  res.render('mvp-front-office/v8/my-holdings/remove-draft-registration', {
    submission,
    totalLabel: 'Total deaths',
    basePath: '/mvp-front-office/v8/my-holdings/report-cattle-death'
  })
})

router.post('/mvp-front-office/v8/auth/one-login-email', (req, res) => {
  res.redirect('/mvp-front-office/v8/auth/one-login-password')
})

router.post('/mvp-front-office/v8/auth/one-login-password', (req, res) => {
  res.redirect('/mvp-front-office/v8/auth/check-your-phone')
})

router.post('/mvp-front-office/v8/auth/check-your-phone', (req, res) => {
  res.redirect('/mvp-front-office/v8/my-holdings/holding-overview')
})

router.get('/mvp-front-office/v8/my-holdings/holding-details', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/holding-details', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/holding-details-v2', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/holding-details-v2', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/holding-overview', (req, res) => {
  const holding = getSelectedHolding(req)
  const cattleData = req.session.data.livestockSameHerd

  const cattle = cattleData.animals.filter(
    (animal) => animal.status !== 'Deceased' && animal.status !== 'Sold'
  )

  // The totals match the lists each card links to
  const errorRecordsCount = getErrorRecords().filter((record) => !record.hidden).length

  // The rows on the in progress page are written in its template: 3 births,
  // 2 movements and 1 death. Update this if they change.
  const inProgressCount = 6

  res.render('mvp-front-office/v8/my-holdings/holding-overview', {
    holding,
    cattleCount: cattle.length,
    inProgressCount,
    errorRecordsCount
  })
})

router.get('/mvp-front-office/v8/my-holdings', (req, res) => {
  const holdingsData = req.session.data.holdingsSingleCph
  const search = String(req.query.search || '').trim().toLowerCase()

  const holdings = holdingsData.holdings.filter((holding) => {
    if (!search) return true

    const searchableValues = [
      holding.cph,
      holding.holdingName,
      holding.businessName,
      holding.address?.addressLine1,
      holding.address?.addressLine2,
      holding.address?.town,
      holding.address?.county,
      holding.address?.postcode,
      holding.status,
      holding.holdingType,
      ...(holding.species || [])
    ]

    return searchableValues.some((value) =>
      String(value || '').toLowerCase().includes(search)
    )
  }).slice(0, 2)

  res.render('mvp-front-office/v8/my-holdings', { holdings, search })
})

router.get('/mvp-front-office/v8/my-holdings/cattle-on-holding', (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase()
  const cattleData = req.session.data.livestockSameHerd
  const holding = getSelectedHolding(req)

  const cattle = cattleData.animals
    .filter((animal) => animal.status !== 'Deceased' && animal.status !== 'Sold')
    .filter((animal) => {
      if (!search) return true
      if (search === 'male' || search === 'female') {
        return String(animal.sex || '').toLowerCase() === search
      }
      const searchableValues = [
        animal.earTagNumber,
        animal.breed?.name,
        animal.breed?.code
      ]
      return searchableValues.some((value) =>
        String(value || '').toLowerCase().includes(search)
      )
    })

  const pageSize = 25
  const totalPages = Math.max(1, Math.ceil(cattle.length / pageSize))
  const requestedPage = parseInt(req.query.page, 10) || 1
  const page = Math.min(Math.max(requestedPage, 1), totalPages)

  const pagedCattle = cattle.slice((page - 1) * pageSize, page * pageSize)

  const pageHref = (pageNumber) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    params.set('page', pageNumber)
    return `/mvp-front-office/v8/my-holdings/cattle-on-holding?${params.toString()}`
  }

  const pagination = totalPages > 1 ? {
    previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
    next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
    items: Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => ({
      number: pageNumber,
      current: pageNumber === page,
      href: pageHref(pageNumber)
    }))
  } : null

  const showingFrom = cattle.length === 0 ? 0 : (page - 1) * pageSize + 1
  const showingTo = Math.min(page * pageSize, cattle.length)

  res.render('mvp-front-office/v8/my-holdings/cattle-on-holding', {
    cattle: pagedCattle,
    search,
    holding,
    pagination,
    showingFrom,
    showingTo,
    totalCattle: cattle.length
  })
})

router.get('/mvp-front-office/v8/my-holdings/download-cattle-list', (req, res) => {
  const holding = getSelectedHolding(req)
  const exported = req.query.exported === 'true'

  res.render('mvp-front-office/v8/my-holdings/download-cattle-list', { holding, exported })
})

router.post('/mvp-front-office/v8/my-holdings/download-cattle-list', (req, res) => {
  res.redirect('/mvp-front-office/v8/my-holdings/download-cattle-list?exported=true')
})

router.get('/mvp-front-office/v8/my-holdings/cattle-error-records', (req, res) => {
  const holding = getSelectedHolding(req)

  const errorRecords = getErrorRecords().filter((record) => !record.hidden).map((record) => ({
    ...record,
    referenceNumber: record.id
  }))

  const toDate = (value) => {
    const [day, month, year] = value.split('-')
    return new Date(`${year}-${month}-${day}`)
  }

  const sort = ['oldest', 'newest', 'earTag'].includes(req.query.sort) ? req.query.sort : 'oldest'

  const sortedErrors = [...errorRecords].sort((a, b) => {
    if (sort === 'newest') return toDate(b.dateOfBirth) - toDate(a.dateOfBirth)
    if (sort === 'earTag') return a.earTagNumber.localeCompare(b.earTagNumber)
    return toDate(a.dateOfBirth) - toDate(b.dateOfBirth)
  })

  const pageSize = 25
  const totalPages = Math.max(1, Math.ceil(sortedErrors.length / pageSize))
  const requestedPage = parseInt(req.query.page, 10) || 1
  const page = Math.min(Math.max(requestedPage, 1), totalPages)

  const pagedErrors = sortedErrors.slice((page - 1) * pageSize, page * pageSize)

  const pageHref = (pageNumber) => {
    const params = new URLSearchParams()
    params.set('sort', sort)
    params.set('page', pageNumber)
    return `/mvp-front-office/v8/my-holdings/cattle-error-records?${params.toString()}`
  }

  const pagination = totalPages > 1 ? {
    previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
    next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
    items: Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => ({
      number: pageNumber,
      current: pageNumber === page,
      href: pageHref(pageNumber)
    }))
  } : null

  const showingFrom = sortedErrors.length === 0 ? 0 : (page - 1) * pageSize + 1
  const showingTo = Math.min(page * pageSize, sortedErrors.length)

  res.render('mvp-front-office/v8/my-holdings/cattle-error-records', {
    errors: pagedErrors,
    sort,
    pagination,
    showingFrom,
    showingTo,
    totalErrors: sortedErrors.length,
    holding
  })
})

router.get('/mvp-front-office/v8/my-holdings/cattle-error-record-detail/:id', (req, res) => {
  const holding = getSelectedHolding(req)

  const record = getErrorRecords().find(
    (r) => r.id.toLowerCase() === req.params.id.toLowerCase()
  )

  if (!record) {
    return res.status(404).send('Animal error record not found')
  }

  res.render('mvp-front-office/v8/my-holdings/cattle-error-record-detail', { record, holding })
})

router.get('/mvp-front-office/v8/my-holdings/activity-history', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/activity-history', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/activity-history-2', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/activity-history-2', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/activity-history-3', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/activity-history-3', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/activity-history-4', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/activity-history-4', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/messages', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v8/my-holdings/messages', { holding })
})

router.get('/mvp-front-office/v8/my-holdings/manage-delegates', (req, res) => {
  const holding = getSelectedHolding(req)

  const delegates = [...req.session.data.delegatesSingleCph.delegates]
    .sort((a, b) => new Date(b.dateAdded) - new Date(a.dateAdded))

  res.render('mvp-front-office/v8/my-holdings/manage-delegates', { holding, delegates })
})

router.get('/mvp-front-office/v8/my-holdings/cattle/:earTagNumber', (req, res) => {
  const cattleData = req.session.data.livestockSameHerd
  const holding = getSelectedHolding(req)

  // Animals pending validation aren't in the herd data yet, so look there too
  const animal = [...cattleData.animals, ...req.session.data.pendingValidation.animals].find(
    (a) => a.earTagNumber.toLowerCase() === req.params.earTagNumber.toLowerCase()
  )

  if (!animal) {
    return res.status(404).send('Animal not found')
  }

  const offspring = cattleData.animals.filter(
    (a) => a.dam?.geneticDam?.earTagNumber === animal.earTagNumber
  )

  res.render('mvp-front-office/v8/my-holdings/cattle-details', { animal, offspring, holding })
})

router.get('/mvp-front-office/v8/my-holdings/cattle/:earTagNumber/calving-history', (req, res) => {
  const cattleData = req.session.data.livestockSameHerd
  const holding = getSelectedHolding(req)

  // Animals pending validation aren't in the herd data yet, so look there too
  const animal = [...cattleData.animals, ...req.session.data.pendingValidation.animals].find(
    (a) => a.earTagNumber.toLowerCase() === req.params.earTagNumber.toLowerCase()
  )

  if (!animal) {
    return res.status(404).send('Animal not found')
  }

  // Newest calf first - dates are stored as DD-MM-YYYY
  const sortableDate = (date) => date.split('-').reverse().join('')
  const offspring = cattleData.animals
    .filter((a) => a.dam?.geneticDam?.earTagNumber === animal.earTagNumber)
    .sort((a, b) => sortableDate(b.dateOfBirth).localeCompare(sortableDate(a.dateOfBirth)))

  // Calving interval - days since the dam's previous calf (the next row,
  // as the list is newest first). The oldest calf has no interval.
  const toDate = (date) => {
    const [day, month, year] = date.split('-').map(Number)
    return Date.UTC(year, month - 1, day)
  }
  const msPerDay = 24 * 60 * 60 * 1000

  offspring.forEach((calf, index) => {
    const previousCalf = offspring[index + 1]

    calf.calvingIntervalDays = previousCalf
      ? Math.round((toDate(calf.dateOfBirth) - toDate(previousCalf.dateOfBirth)) / msPerDay)
      : null
  })

  res.render('mvp-front-office/v8/my-holdings/calving-history', { animal, offspring, holding })
})

// Dummy movement history. The herd data only holds birth and on holding
// dates, so the movement history page builds a fuller, made-up history of
// trips to markets, shows and away grazing between them. It's seeded from the
// ear tag so each animal always gets the same history.
const MOVEMENT_MARKETS = [
  { cph: '12/400/8001', holdingName: 'Marches Livestock Market', holdingType: 'Market place', holdingTypeCode: 'MA' },
  { cph: '24/510/8017', holdingName: 'Welland Valley Mart', holdingType: 'Market place', holdingTypeCode: 'MA' },
  { cph: '44/330/8102', holdingName: 'Upland Cattle Auction', holdingType: 'Market place', holdingTypeCode: 'MA' }
]
const MOVEMENT_SHOWS = [
  { cph: '53/900/9004', holdingName: 'Northern Counties Showground', holdingType: 'Showground', holdingTypeCode: 'SG' },
  { cph: '31/905/9011', holdingName: 'Vale Agricultural Show', holdingType: 'Showground', holdingTypeCode: 'SG' }
]
const MOVEMENT_REPORT_LINKS = {
  'Born on holding': '/mvp-front-office/v8/register-animal/submission-detail/R4XD-9CFN',
  'On-movement': '/mvp-front-office/v8/report-movement/submission-detail/G3NW-7PXA',
  'Off-movement': '/mvp-front-office/v8/report-movement/submission-detail/T8BM-5KQR',
  'Slaughtered': '/mvp-front-office/v8/report-death/submission-detail/W6CJ-4TZE'
}

function seededRandom(seedText) {
  let seed = [...seedText].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7)
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const ddmmyyyyToDate = (value) => {
  const [day, month, year] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}
const dateToDdmmyyyy = (date) => [
  String(date.getUTCDate()).padStart(2, '0'),
  String(date.getUTCMonth() + 1).padStart(2, '0'),
  date.getUTCFullYear()
].join('-')
const addDays = (date, days) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000)

function buildMovementHistory(animal, holding, birthHolding, farms) {
  const random = seededRandom(animal.earTagNumber)
  const pick = (list) => list[Math.floor(random() * list.length)]
  // Holding type codes match the back office holdings data
  const asFarm = (h) => h.holdingType === 'Temporary CPH'
    ? { cph: h.cph, holdingName: h.holdingName, holdingType: 'Temporary holding', holdingTypeCode: 'TH' }
    : { cph: h.cph, holdingName: h.holdingName, holdingType: 'Agricultural Holding', holdingTypeCode: 'AH' }
  const otherFarms = farms.filter((h) => h.cph !== holding.cph && h.cph !== birthHolding.cph)

  const today = new Date()
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  const born = ddmmyyyyToDate(animal.dateOfBirth)
  const arrived = ddmmyyyyToDate(animal.onHoldingDate)

  // Each transfer is an off-movement from one holding and an on-movement to
  // the next, on the same day
  const transfers = []
  const transfer = (date, from, to) => transfers.push({ date, from, to })

  // Born somewhere else - goes via a market or another farm before arriving
  if (animal.onHoldingDate !== animal.dateOfBirth) {
    const days = Math.round((arrived - born) / 86400000)
    if (days > 120) {
      const stopOver = random() < 0.5 ? pick(MOVEMENT_MARKETS) : asFarm(pick(otherFarms))
      const stopDate = addDays(born, Math.round(days * (0.3 + random() * 0.3)))
      transfer(stopDate, asFarm(birthHolding), stopOver)
      transfer(stopOver.holdingTypeCode === 'MA' ? stopDate : arrived, stopOver, asFarm(holding))
    } else {
      transfer(arrived, asFarm(birthHolding), asFarm(holding))
    }
  }

  // Trips away from this holding and back again, from about a year old
  const home = asFarm(holding)
  let cursor = addDays(arrived > born ? arrived : born, 300 + Math.floor(random() * 120))
  while (cursor < addDays(todayUtc, -30)) {
    const roll = random()
    if (roll < 0.35) {
      // A show - away for 1 to 3 days
      const show = pick(MOVEMENT_SHOWS)
      const back = addDays(cursor, 1 + Math.floor(random() * 3))
      transfer(cursor, home, show)
      transfer(back, show, home)
      cursor = back
    } else if (roll < 0.7) {
      // Away grazing on another farm for 2 to 6 months
      const farm = asFarm(pick(otherFarms))
      const back = addDays(cursor, 60 + Math.floor(random() * 120))
      if (back >= todayUtc) break
      transfer(cursor, home, farm)
      transfer(back, farm, home)
      cursor = back
    } else {
      // Taken to market but not sold - brought straight back
      const market = pick(MOVEMENT_MARKETS)
      transfer(cursor, home, market)
      transfer(cursor, market, home)
    }
    cursor = addDays(cursor, 150 + Math.floor(random() * 250))
  }

  // Newest first. On the same day the on-movement happened after the off
  // movement, so it goes above it.
  return toHistoryRows(transfersToRows(transfers, born, asFarm(birthHolding)))
}

// Newest first, ready for the movement history table
function toHistoryRows(rows) {
  return rows
    .sort((a, b) => (b.date - a.date) || (b.order - a.order))
    .map((row) => ({
      date: dateToDdmmyyyy(row.date),
      sortDate: dateToDdmmyyyy(row.date).split('-').reverse().join(''),
      type: row.type,
      cph: row.cph,
      holdingName: row.holdingName,
      holdingType: row.holdingType,
      holdingTypeCode: row.holdingTypeCode,
      href: MOVEMENT_REPORT_LINKS[row.type]
    }))
}

// Movements to and from each holding in a list of transfers, plus the birth
function transfersToRows(transfers, born, birthHolding) {
  const rows = []
  transfers.forEach((t, order) => {
    rows.push({ date: t.date, order: order * 2, type: 'Off-movement', ...t.from })
    rows.push({ date: t.date, order: order * 2 + 1, type: 'On-movement', ...t.to })
  })
  rows.push({ date: born, order: -1, type: 'Born on holding', ...birthHolding })
  return rows
}

const MOVEMENT_CALF_COLLECTION = [
  { cph: '27/610/7003', holdingName: 'Severn Calf Collection Centre', holdingType: 'Calf Collection', holdingTypeCode: 'CC' }
]
const MOVEMENT_SLAUGHTERHOUSES = [
  { cph: '18/770/6002', holdingName: 'Border Meats Abattoir', holdingType: 'Slaughterhouse', holdingTypeCode: 'SH' },
  { cph: '63/120/6015', holdingName: 'Valley Fresh Meats', holdingType: 'Slaughterhouse', holdingTypeCode: 'SH' }
]

// Dummy whole-life history for movement-history-v3: born on this holding,
// reared and finished on other farms via markets and shows, then sent to a
// slaughterhouse at around 2 years old. Seeded from the ear tag like the
// main history.
function buildLifetimeHistory(animal, holding, farms) {
  const random = seededRandom(animal.earTagNumber + '-lifetime')
  const pick = (list) => list[Math.floor(random() * list.length)]
  const asFarm = (h) => h.holdingType === 'Temporary CPH'
    ? { cph: h.cph, holdingName: h.holdingName, holdingType: 'Temporary holding', holdingTypeCode: 'TH' }
    : { cph: h.cph, holdingName: h.holdingName, holdingType: 'Agricultural Holding', holdingTypeCode: 'AH' }
  const otherFarms = farms.filter((h) => h.cph !== holding.cph)

  const born = ddmmyyyyToDate(animal.dateOfBirth)
  const birthHolding = asFarm(holding)
  const transfers = []
  const transfer = (date, from, to) => transfers.push({ date, from, to })

  // Sold as a calf at 2 to 4 weeks old through a calf collection centre to a
  // rearing farm
  const calfCentre = pick(MOVEMENT_CALF_COLLECTION)
  const rearingFarm = asFarm(pick(otherFarms))
  let cursor = addDays(born, 14 + Math.floor(random() * 14))
  transfer(cursor, birthHolding, calfCentre)
  cursor = addDays(cursor, 1)
  transfer(cursor, calfCentre, rearingFarm)
  let current = rearingFarm

  // Moves while being reared and finished, until about 20 to 30 months old
  const slaughterAge = 600 + Math.floor(random() * 300)
  const slaughterDate = addDays(born, slaughterAge)
  cursor = addDays(cursor, 120 + Math.floor(random() * 90))
  while (cursor < addDays(slaughterDate, -60)) {
    const roll = random()
    if (roll < 0.45) {
      // Sold at market to another farm, the same day
      const market = pick(MOVEMENT_MARKETS)
      const buyer = asFarm(pick(otherFarms.filter((h) => h.cph !== current.cph)))
      transfer(cursor, current, market)
      transfer(cursor, market, buyer)
      current = buyer
    } else if (roll < 0.7) {
      // Shown for 1 to 3 days, then home again
      const show = pick(MOVEMENT_SHOWS)
      const back = addDays(cursor, 1 + Math.floor(random() * 3))
      transfer(cursor, current, show)
      transfer(back, show, current)
      cursor = back
    } else {
      // Sold privately, straight to another farm
      const buyer = asFarm(pick(otherFarms.filter((h) => h.cph !== current.cph)))
      transfer(cursor, current, buyer)
      current = buyer
    }
    cursor = addDays(cursor, 90 + Math.floor(random() * 120))
  }

  // Sent to a slaughterhouse, sometimes through a market first
  const slaughterhouse = pick(MOVEMENT_SLAUGHTERHOUSES)
  if (random() < 0.4) {
    const market = pick(MOVEMENT_MARKETS)
    transfer(slaughterDate, current, market)
    transfer(slaughterDate, market, slaughterhouse)
  } else {
    transfer(slaughterDate, current, slaughterhouse)
  }

  const rows = transfersToRows(transfers, born, birthHolding)
  rows.push({ date: slaughterDate, order: transfers.length * 2, type: 'Slaughtered', ...slaughterhouse })

  // Age at slaughter, for example "2 years 3 months"
  let months = (slaughterDate.getUTCFullYear() - born.getUTCFullYear()) * 12 + slaughterDate.getUTCMonth() - born.getUTCMonth()
  if (slaughterDate.getUTCDate() < born.getUTCDate()) months--
  const years = Math.floor(months / 12)
  const ageAtSlaughter = [
    years ? `${years} ${years === 1 ? 'year' : 'years'}` : '',
    months % 12 ? `${months % 12} ${months % 12 === 1 ? 'month' : 'months'}` : ''
  ].filter(Boolean).join(' ')

  return {
    history: toHistoryRows(rows),
    slaughterDate: dateToDdmmyyyy(slaughterDate),
    slaughterhouse,
    ageAtSlaughter
  }
}

// movement-history-v2 is a hidden alternative layout (on- and off-movements in
// tabs) and movement-history-v3 shows a whole life ending at a slaughterhouse.
// Nothing links to them - they're reached by URL only.
router.get([
  '/mvp-front-office/v8/my-holdings/cattle/:earTagNumber/movement-history',
  '/mvp-front-office/v8/my-holdings/cattle/:earTagNumber/movement-history-v2',
  '/mvp-front-office/v8/my-holdings/cattle/:earTagNumber/movement-history-v3'
], (req, res) => {
  const view = req.path.match(/movement-history(-v\d)?$/)[0]
  const cattleData = req.session.data.livestockSameHerd
  const holding = getSelectedHolding(req)

  // Animals pending validation aren't in the herd data yet, so look there too
  const animal = [...cattleData.animals, ...req.session.data.pendingValidation.animals].find(
    (a) => a.earTagNumber.toLowerCase() === req.params.earTagNumber.toLowerCase()
  )

  if (!animal) {
    return res.status(404).send('Animal not found')
  }

  const offspring = cattleData.animals.filter(
    (a) => a.dam?.geneticDam?.earTagNumber === animal.earTagNumber
  )

  // Every animal's history starts with its birth. The data only holds the date
  // the animal came on to the holding: if that's the same as its date of birth
  // it was born here, otherwise it was born on its own CPH and moved on later.
  // Newest event first, so the birth is always the bottom row.
  const bornOnHolding = animal.onHoldingDate === animal.dateOfBirth
  const birthHolding = bornOnHolding
    ? holding
    : req.session.data.holdings.holdings.find((h) => h.cph === animal.cph) || { cph: animal.cph, holdingName: '' }
  const movements = [{
    date: animal.dateOfBirth,
    type: 'Born on holding',
    cph: birthHolding.cph,
    holdingName: birthHolding.holdingName
  }]
  // An on-movement here means it moved off its birth holding the same day
  if (!bornOnHolding) {
    movements.unshift(
      { date: animal.onHoldingDate, type: 'On-movement', cph: holding.cph, holdingName: holding.holdingName },
      { date: animal.onHoldingDate, type: 'Off-movement', cph: birthHolding.cph, holdingName: birthHolding.holdingName }
    )
  }
  const onMovements = movements.filter((m) => m.type === 'On-movement')
  const offMovements = movements.filter((m) => m.type === 'Off-movement')

  if (view === 'movement-history-v2') {
    return res.render(`mvp-front-office/v8/my-holdings/${view}`, { animal, offspring, movements, onMovements, offMovements, holding })
  }

  // The main page shows the fuller dummy history and v3 a whole life, 25 rows a page
  const farms = req.session.data.holdings.holdings
  const lifetime = view === 'movement-history-v3' ? buildLifetimeHistory(animal, holding, farms) : null
  const history = lifetime ? lifetime.history : buildMovementHistory(animal, holding, birthHolding, farms)
  const basePath = `/mvp-front-office/v8/my-holdings/cattle/${animal.earTagNumber}/${view}`
  const pageSize = 25
  const totalPages = Math.max(1, Math.ceil(history.length / pageSize))
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), totalPages)
  const pageHref = (pageNumber) => `${basePath}?page=${pageNumber}`

  const pagination = totalPages > 1 ? {
    previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
    next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
    items: Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => ({
      number: pageNumber,
      current: pageNumber === page,
      href: pageHref(pageNumber)
    }))
  } : null

  res.render(`mvp-front-office/v8/my-holdings/${view}`, {
    animal,
    offspring,
    holding,
    movements: history.slice((page - 1) * pageSize, page * pageSize),
    pagination,
    showingFrom: history.length === 0 ? 0 : (page - 1) * pageSize + 1,
    showingTo: Math.min(page * pageSize, history.length),
    totalMovements: history.length,
    holdingCount: new Set(history.map((m) => m.cph)).size,
    lifetime
  })
})

router.get('/mvp-front-office/v8/my-holdings/cattle/:earTagNumber/activity-record', (req, res) => {
  const cattleData = req.session.data.livestockSameHerd
  const holding = getSelectedHolding(req)

  const animal = cattleData.animals.find(
    (a) => a.earTagNumber.toLowerCase() === req.params.earTagNumber.toLowerCase()
  )

  if (!animal) {
    return res.status(404).send('Animal not found')
  }

  // Dummy data for now - a real transaction/movement history data source
  // will replace this once the JSON is built.
  const transactions = [
    { date: '14 March 2023', event: 'Ear tag applied', location: holding.holdingName || holding.cph, recordedBy: 'James Williams' },
    { date: '02 June 2023', event: 'TB test - clear', location: holding.holdingName || holding.cph, recordedBy: 'Dr. A. Fenwick' },
    { date: '18 September 2023', event: 'Weighed', location: holding.holdingName || holding.cph, recordedBy: 'Sheila Jones' },
    { date: '05 January 2024', event: 'Moved off holding (show)', location: 'Cumbria County Show', recordedBy: 'James Williams' },
    { date: '09 January 2024', event: 'Moved on to holding', location: holding.holdingName || holding.cph, recordedBy: 'James Williams' },
    { date: '22 April 2024', event: 'TB test - clear', location: holding.holdingName || holding.cph, recordedBy: 'Dr. A. Fenwick' }
  ]

  res.render('mvp-front-office/v8/my-holdings/cattle-activity-record', { animal, holding, transactions })
})

router.get('/mvp-front-office/v8/my-holdings/in-progress', (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase()
  const cattleData = req.session.data.pendingValidation
  const holding = getSelectedHolding(req)

  const cattle = cattleData.animals.filter((animal) => {
    if (!search) return true
    if (search === 'male' || search === 'female') {
      return String(animal.sex || '').toLowerCase() === search
    }
    const searchableValues = [
      animal.earTagNumber,
      animal.breed?.name,
      animal.breed?.code
    ]
    return searchableValues.some((value) =>
      String(value || '').toLowerCase().includes(search)
    )
  })

  const pageSize = 25
  const totalPages = Math.max(1, Math.ceil(cattle.length / pageSize))
  const requestedPage = parseInt(req.query.page, 10) || 1
  const page = Math.min(Math.max(requestedPage, 1), totalPages)

  const pagedCattle = cattle.slice((page - 1) * pageSize, page * pageSize)

  const pageHref = (pageNumber) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    params.set('page', pageNumber)
    return `/mvp-front-office/v8/my-holdings/in-progress?${params.toString()}`
  }

  const pagination = totalPages > 1 ? {
    previous: page > 1 ? { href: pageHref(page - 1) } : undefined,
    next: page < totalPages ? { href: pageHref(page + 1) } : undefined,
    items: Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => ({
      number: pageNumber,
      current: pageNumber === page,
      href: pageHref(pageNumber)
    }))
  } : null

  const showingFrom = cattle.length === 0 ? 0 : (page - 1) * pageSize + 1
  const showingTo = Math.min(page * pageSize, cattle.length)

  res.render('mvp-front-office/v8/my-holdings/in-progress', {
    cattle: pagedCattle,
    search,
    holding,
    pagination,
    showingFrom,
    showingTo,
    totalCattle: cattle.length
  })
})

module.exports = router
