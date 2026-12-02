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
      href: `/mvp-front-office/v7-alt/register-animal/submission-detail/${registration.reference}`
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
      href: '/mvp-front-office/v7-alt/register-animal/submission-detail-draft'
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
      movementType: 'On movement',
      href: '#'
    },
    {
      reference: 'P9RE-3MXC',
      date: '08-05-2026',
      total: 4,
      errorCount: null,
      status: 'Pending validation',
      statusClass: 'govuk-tag--yellow',
      movementType: 'Off movement',
      href: '#'
    },
    {
      reference: 'V2TL-6DQH',
      date: '01-05-2026',
      total: 12,
      errorCount: 1,
      status: 'Approved',
      statusClass: 'govuk-tag--green',
      movementType: 'On movement',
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

router.get('/mvp-front-office/v7-alt/my-holdings/register-cattle-birth', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v7-alt/my-holdings/register-cattle-birth'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getBirthSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v7-alt/my-holdings/register-cattle-birth', {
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

router.get('/mvp-front-office/v7-alt/my-holdings/register-cattle-birth/remove-draft', (req, res) => {
  const submission = getBirthSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/register-cattle-birth')
  }

  res.render('mvp-front-office/v7-alt/my-holdings/remove-draft-registration', { submission })
})

router.get('/mvp-front-office/v7-alt/register-animal/submission-detail/:reference', (req, res) => {
  const registration = getBirthRegistration(req.params.reference)

  if (!registration) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/register-cattle-birth')
  }

  // Link ear tags to existing animals; unknown ones get a dead link
  const knownTags = [...req.session.data.livestockSameHerd.animals, ...req.session.data.pendingValidation.animals]
    .map((a) => a.earTagNumber.toLowerCase())
  registration.animals = registration.animals.map((animal) => ({
    ...animal,
    href: knownTags.includes(animal.earTagNumber.toLowerCase())
      ? `/mvp-front-office/v7-alt/my-holdings/cattle/${animal.earTagNumber}`
      : '#'
  }))

  res.render('mvp-front-office/v7-alt/register-animal/submission-detail', { registration })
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
        ? `/mvp-front-office/v7-alt/my-holdings/cattle/${animal.earTagNumber}`
        : '#'
    }))
  }
}

router.get('/mvp-front-office/v7-alt/report-movement/submission-detail/:reference', (req, res) => {
  const report = getReportDetail(req, movementReports, req.params.reference)

  if (!report) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/activity-history')
  }

  res.render('mvp-front-office/v7-alt/report-movement/submission-detail', { report })
})

router.get('/mvp-front-office/v7-alt/report-death/submission-detail/:reference', (req, res) => {
  const report = getReportDetail(req, deathReports, req.params.reference)

  if (!report) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/activity-history')
  }

  res.render('mvp-front-office/v7-alt/report-death/submission-detail', { report })
})

// Removing a draft birth, movement or death report returns to its own list
;['register-cattle-birth', 'report-cattle-movement', 'report-cattle-death'].forEach((page) => {
  router.post(`/mvp-front-office/v7-alt/my-holdings/${page}/remove-draft`, (req, res) => {
    const removedDraftReferences = req.session.data.removedDraftReferences || []
    removedDraftReferences.push(req.body['draft-reference'])
    req.session.data.removedDraftReferences = removedDraftReferences

    res.redirect(`/mvp-front-office/v7-alt/my-holdings/${page}`)
  })
})

router.get('/mvp-front-office/v7-alt/my-holdings/report-cattle-movement', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v7-alt/my-holdings/report-cattle-movement'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getMovementSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v7-alt/my-holdings/report-cattle-movement', {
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

router.get('/mvp-front-office/v7-alt/my-holdings/report-cattle-movement/remove-draft', (req, res) => {
  const submission = getMovementSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/report-cattle-movement')
  }

  res.render('mvp-front-office/v7-alt/my-holdings/remove-draft-registration', {
    submission,
    totalLabel: 'Total movements',
    basePath: '/mvp-front-office/v7-alt/my-holdings/report-cattle-movement'
  })
})

router.get('/mvp-front-office/v7-alt/my-holdings/report-cattle-death', (req, res) => {
  const holding = getSelectedHolding(req)
  const basePath = '/mvp-front-office/v7-alt/my-holdings/report-cattle-death'
  const removedDraftReferences = req.session.data.removedDraftReferences || []
  const allSubmissions = getDeathSubmissions().filter(
    (submission) => !removedDraftReferences.includes(submission.reference)
  )

  const draftSubmissions = allSubmissions.filter((submission) => submission.status === 'Draft')
  const sentSubmissions = allSubmissions
    .filter((submission) => submission.status !== 'Draft')
    .sort((a, b) => parseDDMMYYYY(b.date) - parseDDMMYYYY(a.date))
  const sent = paginateSubmissions(sentSubmissions, req, basePath, 'sentPage')

  res.render('mvp-front-office/v7-alt/my-holdings/report-cattle-death', {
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

router.get('/mvp-front-office/v7-alt/my-holdings/report-cattle-death/remove-draft', (req, res) => {
  const submission = getDeathSubmissions().find(
    (s) => s.status === 'Draft' && s.reference === req.query.reference
  )

  if (!submission) {
    return res.redirect('/mvp-front-office/v7-alt/my-holdings/report-cattle-death')
  }

  res.render('mvp-front-office/v7-alt/my-holdings/remove-draft-registration', {
    submission,
    totalLabel: 'Total deaths',
    basePath: '/mvp-front-office/v7-alt/my-holdings/report-cattle-death'
  })
})

router.post('/mvp-front-office/v7-alt/auth/one-login-email', (req, res) => {
  res.redirect('/mvp-front-office/v7-alt/auth/one-login-password')
})

router.post('/mvp-front-office/v7-alt/auth/one-login-password', (req, res) => {
  res.redirect('/mvp-front-office/v7-alt/auth/check-your-phone')
})

router.post('/mvp-front-office/v7-alt/auth/check-your-phone', (req, res) => {
  res.redirect('/mvp-front-office/v7-alt/my-holdings/holding-overview')
})

router.get('/mvp-front-office/v7-alt/my-holdings/holding-details', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/holding-details', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/holding-details-v2', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/holding-details-v2', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/holding-overview', (req, res) => {
  const holding = getSelectedHolding(req)
  const cattleData = req.session.data.livestockSameHerd

  const cattle = cattleData.animals.filter(
    (animal) => animal.status !== 'Deceased' && animal.status !== 'Sold'
  )

  const errorRecordsCount = 3

  res.render('mvp-front-office/v7-alt/my-holdings/holding-overview', { holding, cattle, errorRecordsCount })
})

router.get('/mvp-front-office/v7-alt/my-holdings', (req, res) => {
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

  res.render('mvp-front-office/v7-alt/my-holdings', { holdings, search })
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle-on-holding', (req, res) => {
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
    return `/mvp-front-office/v7-alt/my-holdings/cattle-on-holding?${params.toString()}`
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

  res.render('mvp-front-office/v7-alt/my-holdings/cattle-on-holding', {
    cattle: pagedCattle,
    search,
    holding,
    pagination,
    showingFrom,
    showingTo,
    totalCattle: cattle.length
  })
})

router.get('/mvp-front-office/v7-alt/my-holdings/download-cattle-list', (req, res) => {
  const holding = getSelectedHolding(req)
  const exported = req.query.exported === 'true'

  res.render('mvp-front-office/v7-alt/my-holdings/download-cattle-list', { holding, exported })
})

router.post('/mvp-front-office/v7-alt/my-holdings/download-cattle-list', (req, res) => {
  res.redirect('/mvp-front-office/v7-alt/my-holdings/download-cattle-list?exported=true')
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle-error-records', (req, res) => {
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
    return `/mvp-front-office/v7-alt/my-holdings/cattle-error-records?${params.toString()}`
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

  res.render('mvp-front-office/v7-alt/my-holdings/cattle-error-records', {
    errors: pagedErrors,
    sort,
    pagination,
    showingFrom,
    showingTo,
    totalErrors: sortedErrors.length,
    holding
  })
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle-error-record-detail/:id', (req, res) => {
  const holding = getSelectedHolding(req)

  const record = getErrorRecords().find(
    (r) => r.id.toLowerCase() === req.params.id.toLowerCase()
  )

  if (!record) {
    return res.status(404).send('Animal error record not found')
  }

  res.render('mvp-front-office/v7-alt/my-holdings/cattle-error-record-detail', { record, holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/activity-history', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/activity-history', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/activity-history-2', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/activity-history-2', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/activity-history-3', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/activity-history-3', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/activity-history-4', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/activity-history-4', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/messages', (req, res) => {
  const holding = getSelectedHolding(req)

  res.render('mvp-front-office/v7-alt/my-holdings/messages', { holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/manage-delegates', (req, res) => {
  const holding = getSelectedHolding(req)

  const delegates = [...req.session.data.delegatesSingleCph.delegates]
    .sort((a, b) => new Date(b.dateAdded) - new Date(a.dateAdded))

  res.render('mvp-front-office/v7-alt/my-holdings/manage-delegates', { holding, delegates })
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle/:earTagNumber', (req, res) => {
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

  res.render('mvp-front-office/v7-alt/my-holdings/cattle-details', { animal, offspring, holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle/:earTagNumber/calving-history', (req, res) => {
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

  res.render('mvp-front-office/v7-alt/my-holdings/calving-history', { animal, offspring, holding })
})

// movement-history-v2 is a hidden alternative layout (on and off movements in
// tabs). Nothing links to it - it's reached by URL only.
router.get([
  '/mvp-front-office/v7-alt/my-holdings/cattle/:earTagNumber/movement-history',
  '/mvp-front-office/v7-alt/my-holdings/cattle/:earTagNumber/movement-history-v2'
], (req, res) => {
  const view = req.path.endsWith('-v2') ? 'movement-history-v2' : 'movement-history'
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
  // An on movement here means it moved off its birth holding the same day
  if (!bornOnHolding) {
    movements.unshift(
      { date: animal.onHoldingDate, type: 'On movement', cph: holding.cph, holdingName: holding.holdingName },
      { date: animal.onHoldingDate, type: 'Off movement', cph: birthHolding.cph, holdingName: birthHolding.holdingName }
    )
  }
  const onMovements = movements.filter((m) => m.type === 'On movement')
  const offMovements = movements.filter((m) => m.type === 'Off movement')

  res.render(`mvp-front-office/v7-alt/my-holdings/${view}`, { animal, offspring, movements, onMovements, offMovements, holding })
})

router.get('/mvp-front-office/v7-alt/my-holdings/cattle/:earTagNumber/activity-record', (req, res) => {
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

  res.render('mvp-front-office/v7-alt/my-holdings/cattle-activity-record', { animal, holding, transactions })
})

router.get('/mvp-front-office/v7-alt/my-holdings/in-progress', (req, res) => {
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
    return `/mvp-front-office/v7-alt/my-holdings/in-progress?${params.toString()}`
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

  res.render('mvp-front-office/v7-alt/my-holdings/in-progress', {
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
