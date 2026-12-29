const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Replace a cattle passport that is lost, stolen, destroyed or cannot be
// relied on. The pages and approval are in back-office-v4-passport-approval.js.
//
// Two of the questions decide what is issued: a replacement passport if the
// animal's identity and movement history are both verified, or a notice of
// registration (NOR) if not. The charge and the NOR follow
// https://www.gov.uk/guidance/get-a-cattle-passport
const { VERIFY_QUESTIONS, addPassportService, choice, isVerified } = require('../../../data/back-office-v4-passport-approval.js')
const { NOR_ISSUED, nextPassport } = require('../../../data/back-office-v4-passport.js')

const REASONS = [
  { value: 'lost', text: 'Lost' },
  { value: 'stolen', text: 'Stolen' },
  { value: 'destroyed', text: 'Destroyed' },
  { value: 'unreliable', text: 'Cannot be relied on' }
]

addPassportService(router, {
  base: '/livestock-back-office/mvp/v4/passport-replace',
  views: 'livestock-back-office/mvp/v4/passport-replace',
  sessionKey: 'v4-rp',
  prefix: 'rp-',
  reference: 'RP',
  questions: {
    reason: choice({
      name: 'reason',
      options: REASONS.map(({ value }) => value),
      error: 'Select what has happened to the original passport',
      details: { unreliable: ['reasonNotes', 'reason-notes', 'Enter why it cannot be relied on'] }
    }),
    ...VERIFY_QUESTIONS,
    charge: choice({
      name: 'charge',
      options: ['paid', 'waived'],
      error: 'Select whether the charge is paid or waived',
      details: {
        paid: ['paymentReference', 'payment-reference', 'Enter the payment reference'],
        waived: ['waiverReason', 'waiver-reason', 'Enter why the charge is waived']
      }
    })
  },
  // Only a valid passport for a living animal can be replaced
  blockedBy({ status, administrativeStatus: { passportStatus } }) {
    if (status === 'Deceased') return 'the animal is deceased'
    if (passportStatus !== 'Valid') return `its status is ${passportStatus.toLowerCase()}`
  },
  describe: (request, animal) => ({
    reasons: REASONS,
    reasonText: (REASONS.find(({ value }) => value === request.reason) || {}).text,
    passes: isVerified(request),
    newVersion: animal.administrativeStatus.passportVersion + 1
  }),
  outcome: (request, animal) => (isVerified(request) ? nextPassport(animal) : NOR_ISSUED)
})

module.exports = router
