const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Cancel a cattle passport, so that it does not stay valid when its information
// cannot be relied on.
//   1. Staff view the animal and its passport, and submit a cancellation with
//      a reason. A team leader must approve it. These pages are in
//      back-office-v4-passport-approval.js.
//   2. The passport is then invalid. If the animal needs a new one, staff make
//      a new application, which ends in a passport or a notice of
//      registration (NOR).
const { VERIFY_QUESTIONS, addPassportService, choice, isVerified, readerFor } = require('../../../data/back-office-v4-passport-approval.js')
const { NOR_ISSUED, SIGNED_IN_STAFF, formatDateTime, nextPassport, recordPassport } = require('../../../data/back-office-v4-passport.js')

const BASE = '/livestock-back-office/mvp/v4/passport-cancel'
const VIEWS = 'livestock-back-office/mvp/v4/passport-cancel'
const PREFIX = 'cp-'
const APPLICATIONS = 'v4-cp-applications'

const REASONS = [
  { value: 'identity', text: 'The animal’s identity cannot be confirmed' },
  { value: 'details', text: 'The animal’s details are wrong' },
  { value: 'movements', text: 'The movement history is wrong or incomplete' },
  { value: 'duplicate', text: 'The animal has more than one passport' },
  { value: 'fraud', text: 'The passport may be fraudulent or altered' },
  { value: 'other', text: 'Another reason' }
]
const reasonText = value => (REASONS.find(reason => reason.value === value) || {}).text

addPassportService(router, {
  base: BASE,
  views: VIEWS,
  sessionKey: 'v4-cp',
  prefix: PREFIX,
  reference: 'CP',
  questions: {
    reason: {
      name: 'reason',
      read(posted) {
        const reason = posted('reason')
        const answers = { reason: reasonText(reason) ? reason : '', reasonNotes: posted('reason-notes') }
        const errors = {}
        if (!answers.reason) errors.reason = 'Select why the passport cannot be relied on'
        if (!answers.reasonNotes) errors['reason-notes'] = 'Enter the evidence that it cannot be relied on'
        return { answers, errors }
      }
    }
  },
  blockedBy({ administrativeStatus: { passportStatus } }) {
    if (passportStatus !== 'Valid') return `its status is ${passportStatus.toLowerCase()}`
  },
  describe: request => ({ reasons: REASONS, reasonText: reasonText(request.reason) }),
  outcome: () => ({ passportStatus: 'Cancelled' }),
  // The new application, which the animal and the receipt link to
  extend(data, { animal, animalHref, sent }) {
    const application = (data[APPLICATIONS] || {})[animal.earTagNumber] || {}
    return {
      application,
      applicationHref: `${animalHref}/application`,
      // A deceased animal does not need another passport
      canApply: Boolean(sent) && sent.status === 'approved' && animal.status !== 'Deceased' && application.needed !== 'no' && !application.completed,
      verified: isVerified(application)
    }
  }
})

/* The new application, once the passport is cancelled. "v4-cp-applications" has
   the answers for each animal, by ear tag, and "completed" when it is done. */

const ANIMAL = `${BASE}/animal/:earTag`
const APPLICATION = {
  needed: choice({ name: 'needed', options: ['yes', 'no'], error: 'Select yes if the animal needs a new passport' }),
  ...VERIFY_QUESTIONS
}
const PAGES = [...Object.keys(APPLICATION), 'check']
const nextPage = application => Object.keys(APPLICATION).find(page => !application[page]) || 'check'
const read = readerFor(PREFIX)

function saveApplication(req, res, answers) {
  const application = { ...res.locals.application, ...answers }
  req.session.data[APPLICATIONS] = { ...req.session.data[APPLICATIONS], [res.locals.animal.earTagNumber]: application }
  return application
}

router.get(`${ANIMAL}/application/confirmation`, (req, res) => {
  if (!res.locals.application.completed) return res.redirect(res.locals.animalHref)
  res.render(`${VIEWS}/application-confirmation`)
})

// Each page opens only once the ones before it are answered
PAGES.forEach((page, index) => {
  router.all(`${ANIMAL}/application/${page}`, (req, res, next) => {
    const { animalHref, application, applicationHref, canApply } = res.locals
    if (!canApply) return res.redirect(animalHref)
    if (index > PAGES.indexOf(nextPage(application))) return res.redirect(`${applicationHref}/${nextPage(application)}`)
    const fromCheck = req.query.from === 'check' && nextPage(application) === 'check'
    if (fromCheck) res.locals.backHref = `${applicationHref}/check`
    else res.locals.backHref = index ? `${applicationHref}/${PAGES[index - 1]}` : animalHref
    res.locals.formHref = `${applicationHref}/${page}${fromCheck ? '?from=check' : ''}`
    next()
  })
})

Object.entries(APPLICATION).forEach(([page, question]) => {
  router.get(`${ANIMAL}/application/${page}`, (req, res) => res.render(`${VIEWS}/application-${page}`, { answers: res.locals.application }))

  router.post(`${ANIMAL}/application/${page}`, (req, res) => {
    const { animalHref, applicationHref } = res.locals
    const { answers, errors } = read(question, req)
    if (errors) return res.render(`${VIEWS}/application-${page}`, { answers, errors })
    const application = saveApplication(req, res, answers)
    if (application.needed === 'no') return res.redirect(`${animalHref}/confirmation`)
    const following = req.query.from === 'check' ? nextPage(application) : PAGES[PAGES.indexOf(page) + 1]
    res.redirect(`${applicationHref}/${following}`)
  })
})

router.get(`${ANIMAL}/application/check`, (req, res) => res.render(`${VIEWS}/application-check`))

router.post(`${ANIMAL}/application/check`, (req, res) => {
  const { animal, verified } = res.locals
  const now = new Date()
  recordPassport(req.session.data, animal, verified ? nextPassport(animal) : NOR_ISSUED)
  saveApplication(req, res, {
    completed: { reference: 'NP-' + now.getTime().toString().slice(-8), at: formatDateTime(now), by: SIGNED_IN_STAFF }
  })
  res.redirect(`${res.locals.applicationHref}/confirmation`)
})

module.exports = router
