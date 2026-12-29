const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Reissue a cattle passport: find the animal, then
//   animal        the animal and its passport
//   reason        why another passport is needed
//   document      which document the keeper has provided
//   match         check the document against the record
//   history       check the animal's history
//   check         preview, then reissue, or finish without reissuing
// Nothing is changed on the animal's record: the reissue is kept in the
// session until the service is started again.
const ROOT = '/livestock-back-office/mvp/v4'
const BASE = `${ROOT}/passport-reissue`
const VIEWS = 'livestock-back-office/mvp/v4/passport-reissue'

const { passportHolding, passportSearch, single } = require('../../../data/back-office-v4-service-search.js')
const { SIGNED_IN_STAFF, formatDateTime, issuesFor, nextPassport, recordPassport, withPassport } = require('../../../data/back-office-v4-passport.js')
const { animals } = require('../../../data/table-data/versions/v4/livestock.json')
const { holdings } = require('../../../data/table-data/versions/v4/holdings.json')
const { events } = require('../../../data/table-data/versions/v4/events-linked.json')

const holdingByCph = new Map(holdings.map(holding => [holding.cph, holding]))

const REASONS = [
  { value: 'damaged', text: 'Damaged or cannot be read' },
  { value: 'lost', text: 'Lost' },
  { value: 'stolen', text: 'Stolen' },
  { value: 'not-received', text: 'Never arrived' },
  { value: 'other', text: 'Another reason' }
]

const DOCUMENTS = [
  { value: 'passport', text: 'Original cattle passport' },
  { value: 'copy', text: 'Copy or photograph of the passport' },
  { value: 'herd-register', text: 'Herd register' },
  { value: 'letter', text: 'Signed letter from the keeper' }
]

const textOf = (options, value) => (options.find(option => option.value === value) || {}).text
const sortable = date => date.split('-').reverse().join('')

// Answers are posted with a "pr-" name. The kit also saves them to the
// session, so they are removed to leave only the reissue.
router.use(BASE, (req, res, next) => {
  Object.keys(req.session.data).filter(key => key.startsWith('pr-')).forEach(key => delete req.session.data[key])
  // Save before redirecting, so the next page never loads with old answers
  const redirect = res.redirect.bind(res)
  res.redirect = (...args) => req.session.save(() => redirect(...args))
  next()
})

const posted = (req, name) => single(req.body[name])

router.get(`${BASE}/start`, (req, res) => {
  Object.keys(req.session.data).filter(key => key.startsWith('v4-pr')).forEach(key => delete req.session.data[key])
  res.redirect(`${BASE}/search`)
})

router.get(`${BASE}/search`, passportSearch({
  base: BASE,
  view: `${VIEWS}/search`,
  sessionKey: 'v4-pr',
  animalHref: animal => `${BASE}/animal/${animal.earTagNumber}`
}))

router.get(`${BASE}/holding/:holdingId`, passportHolding({ base: BASE, view: `${VIEWS}/holding`, sessionKey: 'v4-pr' }))

/* The animal's history */

const PASSPORT_EVENTS = {
  issued: 'Passport issued',
  reissued: 'Passport reissued',
  refused: 'Passport refused',
  correction_requested: 'Passport correction requested',
  replacement_requested: 'Replacement passport requested'
}
const STATUS_EVENTS = { reported_lost: 'Reported lost', reported_stolen: 'Reported stolen', reported_found: 'Reported found' }
const capitalise = text => (text ? text[0].toUpperCase() + text.slice(1).replace(/_/g, ' ') : '')

function describe({ event_type: type, event_date: date, event_time: time, details }) {
  const row = (text, cph, notes) => ({ date, time, text, cph, holding: holdingByCph.get(cph), notes })
  const version = details.passport_version ? `Version ${details.passport_version}` : ''
  switch (type) {
    case 'birth': return row('Born', details.holding_cph)
    case 'movement': return details.direction === 'off'
      ? row('Moved off', details.from_cph, capitalise(details.reason))
      : row('Moved on', details.to_cph, capitalise(details.reason))
    case 'death': return row('Died', details.holding_cph, details.cause_label)
    case 'animal_status': return row(STATUS_EVENTS[details.action], undefined, details.reason)
    case 'passport': return row(PASSPORT_EVENTS[details.action], undefined, [version, details.reason].filter(Boolean).join('. '))
    case 'movement_restriction': return row(`Movement restriction ${details.action}`, undefined, details.reason)
    case 'movement_issue': return row(`Moved ${details.direction}: record missing`, details.holding_cph, details.reason)
    default: return row(capitalise(type))
  }
}

// Newest first
function historyOf(animal) {
  const own = events.filter(event => event.animal_id === animal.earTagNumber)
  const rows = own.map(describe)
  // Most animals have no event for their passport, only the date on the record
  const { passportLastIssued, passportVersion } = animal.administrativeStatus
  const recorded = own.some(({ event_type: type, details }) =>
    type === 'passport' && ['issued', 'reissued'].includes(details.action) && details.passport_version === passportVersion)
  if (passportLastIssued && !recorded) {
    rows.push({ date: passportLastIssued, time: '23:59', text: passportVersion > 1 ? 'Passport reissued' : 'Passport issued', notes: `Version ${passportVersion}` })
  }
  return rows.sort((a, b) => (sortable(b.date) + b.time).localeCompare(sortable(a.date) + a.time))
}

/* Pages for an animal. The reissue in progress:
   { earTag, reason, otherReason, document, documentMatches, documentNotes,
     historyCorrect, historyNotes } */

const ANIMAL = `${BASE}/animal/:earTag`
const PAGES = ['reason', 'document', 'match', 'history', 'check']

// The first page that still needs an answer
function nextPage(reissue) {
  if (!reissue.reason) return 'reason'
  if (!reissue.document) return 'document'
  if (!reissue.documentMatches) return 'match'
  if (!reissue.historyCorrect) return 'history'
  return 'check'
}

const canSend = reissue => reissue.documentMatches === 'yes' && reissue.historyCorrect === 'yes'

router.use(ANIMAL, (req, res, next) => {
  const data = req.session.data
  const found = animals.find(({ earTagNumber }) => earTagNumber === req.params.earTag)
  if (!found) return res.redirect(`${BASE}/search`)
  const animal = withPassport(data, found)
  const { passportStatus } = animal.administrativeStatus
  const saved = data['v4-pr']
  res.locals.animal = animal
  res.locals.passport = animal.administrativeStatus
  res.locals.holding = holdingByCph.get(animal.cph)
  res.locals.animalHref = `${BASE}/animal/${animal.earTagNumber}`
  res.locals.reissue = saved && saved.earTag === animal.earTagNumber ? saved : { earTag: animal.earTagNumber }
  res.locals.receipt = (data['v4-pr-sent'] || {})[animal.earTagNumber]
  // The last request that was turned down. The keeper can ask again, so this
  // does not stop another one.
  res.locals.refusal = (data['v4-pr-refused'] || {})[animal.earTagNumber]
  // Only a valid passport for a living animal can be reissued
  if (animal.status === 'Deceased') res.locals.blocked = 'the animal is deceased'
  else if (passportStatus !== 'Valid') res.locals.blocked = `its status is ${passportStatus.toLowerCase()}`
  next()
})

router.get(ANIMAL, (req, res) => {
  res.render(`${VIEWS}/animal`, { backHref: req.session.data['v4-pr-list'] || `${BASE}/search` })
})

router.get(`${ANIMAL}/confirmation`, (req, res) => {
  if (!res.locals.receipt && !res.locals.refusal) return res.redirect(res.locals.animalHref)
  res.render(`${VIEWS}/confirmation`)
})

// Each page opens only once the ones before it are answered
PAGES.forEach((page, index) => {
  router.all(`${ANIMAL}/${page}`, (req, res, next) => {
    const { animalHref, blocked, receipt, reissue } = res.locals
    if (blocked || receipt) return res.redirect(animalHref)
    if (index > PAGES.indexOf(nextPage(reissue))) return res.redirect(`${animalHref}/${nextPage(reissue)}`)
    // From a Change link on the preview, Back returns there, unless the change
    // has left something to answer again
    const from = req.query.from === 'check' ? '?from=check' : ''
    if (from && nextPage(reissue) === 'check') res.locals.backHref = `${animalHref}/check`
    else res.locals.backHref = animalHref + (index ? `/${PAGES[index - 1]}${from}` : '')
    res.locals.formHref = `${animalHref}/${page}${from}`
    next()
  })
})

// Save a page's answers and go on. Change links go back to the preview, by way
// of anything that has to be answered again.
function save(req, res, page, answers) {
  const reissue = { ...res.locals.reissue, ...answers }
  req.session.data['v4-pr'] = reissue
  const fromCheck = req.query.from === 'check'
  const following = fromCheck ? nextPage(reissue) : PAGES[PAGES.indexOf(page) + 1]
  res.redirect(`${res.locals.animalHref}/${following}${fromCheck && following !== 'check' ? '?from=check' : ''}`)
}

const yesNo = value => (['yes', 'no'].includes(value) ? value : '')

const showReason = (res, answers, errors) => res.render(`${VIEWS}/reason`, { answers, errors, reasons: REASONS })
router.get(`${ANIMAL}/reason`, (req, res) => showReason(res, res.locals.reissue))
router.post(`${ANIMAL}/reason`, (req, res) => {
  const reason = posted(req, 'pr-reason')
  const answers = { reason: textOf(REASONS, reason) ? reason : '', otherReason: reason === 'other' ? posted(req, 'pr-other-reason') : '' }
  const errors = {}
  if (!answers.reason) errors['pr-reason'] = 'Select why another passport is needed'
  if (answers.reason === 'other' && !answers.otherReason) errors['pr-other-reason'] = 'Enter the reason'
  if (Object.keys(errors).length) return showReason(res, answers, errors)
  save(req, res, 'reason', answers)
})

const showDocument = (res, answers, errors) => res.render(`${VIEWS}/document`, { answers, errors, documents: DOCUMENTS })
router.get(`${ANIMAL}/document`, (req, res) => showDocument(res, res.locals.reissue))
router.post(`${ANIMAL}/document`, (req, res) => {
  const document = posted(req, 'pr-document')
  if (!textOf(DOCUMENTS, document)) {
    return showDocument(res, {}, { 'pr-document': 'Select the document the keeper has provided' })
  }
  // A different document has to be checked against the record again
  const changed = document !== res.locals.reissue.document
  save(req, res, 'document', { document, ...(changed && { documentMatches: '', documentNotes: '' }) })
})

const showMatch = (res, answers, errors) => res.render(`${VIEWS}/match`, {
  answers,
  errors,
  document: textOf(DOCUMENTS, res.locals.reissue.document)
})
router.get(`${ANIMAL}/match`, (req, res) => showMatch(res, res.locals.reissue))
router.post(`${ANIMAL}/match`, (req, res) => {
  const documentMatches = yesNo(posted(req, 'pr-matches'))
  const answers = { documentMatches, documentNotes: documentMatches === 'no' ? posted(req, 'pr-document-notes') : '' }
  const errors = {}
  if (!documentMatches) errors['pr-matches'] = 'Select yes if the document matches the record'
  if (documentMatches === 'no' && !answers.documentNotes) errors['pr-document-notes'] = 'Enter what does not match'
  if (Object.keys(errors).length) return showMatch(res, answers, errors)
  save(req, res, 'match', answers)
})

const showHistory = (res, answers, errors) => res.render(`${VIEWS}/history`, {
  answers,
  errors,
  history: historyOf(res.locals.animal),
  issues: issuesFor(res.locals.animal)
})
router.get(`${ANIMAL}/history`, (req, res) => showHistory(res, res.locals.reissue))
router.post(`${ANIMAL}/history`, (req, res) => {
  const historyCorrect = yesNo(posted(req, 'pr-history'))
  const answers = { historyCorrect, historyNotes: historyCorrect === 'no' ? posted(req, 'pr-history-notes') : '' }
  const errors = {}
  if (!historyCorrect) errors['pr-history'] = 'Select yes if the history is complete and correct'
  if (historyCorrect === 'no' && !answers.historyNotes) errors['pr-history-notes'] = 'Enter what is wrong or missing'
  if (Object.keys(errors).length) return showHistory(res, answers, errors)
  save(req, res, 'history', answers)
})

const answersFor = reissue => ({
  reason: reissue.reason === 'other' ? reissue.otherReason : textOf(REASONS, reissue.reason),
  document: textOf(DOCUMENTS, reissue.document)
})

router.get(`${ANIMAL}/check`, (req, res) => {
  const { animal, reissue } = res.locals
  res.render(`${VIEWS}/check`, {
    ...answersFor(reissue),
    canSend: canSend(reissue),
    issues: issuesFor(animal),
    newVersion: animal.administrativeStatus.passportVersion + 1
  })
})

// What was found, when the passport cannot be reissued
const findingsFor = reissue => [
  ...(reissue.documentMatches === 'no' ? [{ text: 'The document does not match the record', notes: reissue.documentNotes }] : []),
  ...(reissue.historyCorrect === 'no' ? [{ text: 'The animal’s history is not complete and correct', notes: reissue.historyNotes }] : [])
]

// Finish: reissue the passport, or turn the request down
router.post(`${ANIMAL}/check`, (req, res) => {
  const { animal, animalHref, holding, reissue } = res.locals
  const data = req.session.data
  const now = new Date()
  const receipt = {
    ...answersFor(reissue),
    reference: 'PR-' + now.getTime().toString().slice(-8),
    sentAt: formatDateTime(now),
    sentBy: SIGNED_IN_STAFF,
    sentTo: holding.owner
  }
  if (canSend(reissue)) {
    const { passportVersion } = animal.administrativeStatus
    data['v4-pr-sent'] = { ...data['v4-pr-sent'], [animal.earTagNumber]: { ...receipt, version: passportVersion + 1, previousVersion: passportVersion } }
    recordPassport(data, animal, nextPassport(animal))
  } else {
    data['v4-pr-refused'] = { ...data['v4-pr-refused'], [animal.earTagNumber]: { ...receipt, findings: findingsFor(reissue) } }
  }
  delete data['v4-pr']
  res.redirect(`${animalHref}/confirmation`)
})

module.exports = router
