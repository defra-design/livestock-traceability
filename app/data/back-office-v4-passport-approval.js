// The replace and cancel passport services. Staff find an animal, answer some
// questions, check them and send them for approval. A team leader, who is
// someone else, approves the request or returns it with a reason.
//
// Requests are kept in the session until the service is started again:
//   <sessionKey>       the one in progress
//   <sessionKey>-sent  those sent for approval, by ear tag. Their status is
//                      "waiting", then "approved".
// Views, in the service's folder: search, holding, animal, one for each
// question, check, approve and confirmation.

const { passportHolding, passportSearch, single } = require('./back-office-v4-service-search.js')
const { SIGNED_IN_STAFF, formatDateTime, issuesFor, recordPassport, withPassport } = require('./back-office-v4-passport.js')
const { animals } = require('./table-data/versions/v4/livestock.json')
const { holdings } = require('./table-data/versions/v4/holdings.json')

// Someone other than the member of staff who made the checks
const APPROVER = {
  name: 'David Clarke',
  role: 'Team leader',
  staffId: 'BO-10088',
  team: 'Livestock support team',
  email: 'david.clarke@example.com'
}

// A question with one answer from "options". Some answers need more:
// "details" gives its name, its input and the error without it.
const choice = ({ name, options, error, details = {} }) => ({
  name,
  read(posted) {
    const value = posted(name)
    const answers = { [name]: options.includes(value) ? value : '' }
    // Only the chosen answer's details are kept
    Object.values(details).forEach(([key]) => { answers[key] = '' })
    const errors = {}
    if (!answers[name]) errors[name] = error
    if (details[value]) {
      const [key, input, missing] = details[value]
      answers[key] = posted(input)
      if (!answers[key]) errors[input] = missing
    }
    return { answers, errors }
  }
})

// Reads a question's answers from a posted form. The names in the form, and in
// the errors for the page, have the prefix.
const readerFor = prefix => (question, req) => {
  const { answers, errors } = question.read(name => single(req.body[prefix + name]))
  const messages = Object.fromEntries(Object.entries(errors).map(([name, message]) => [prefix + name, message]))
  return { answers, errors: Object.keys(messages).length ? messages : undefined }
}

/* Adds the service to the router.
     prefix     of the names answers are posted with, such as "rp-"
     questions  by page, in order. "read" gives the answers and any errors.
     blockedBy  why an animal's passport cannot be dealt with, or nothing
     describe   more for the views, from the request and the animal
     outcome    what changes on the passport once a request is approved
     extend     more for the views, from the session and what they have so far */
function addPassportService(router, { base, views, sessionKey, prefix, reference, questions, blockedBy, describe, outcome, extend }) {
  const animalPath = `${base}/animal/:earTag`
  const sentKey = `${sessionKey}-sent`
  const pages = [...Object.keys(questions), 'check']

  // The first page that still needs an answer
  const nextPage = request => Object.keys(questions).find(page => !String(request[questions[page].name] || '')) || 'check'

  // The kit also saves posted answers to the session, so they are removed to
  // leave only the requests
  router.use(base, (req, res, next) => {
    Object.keys(req.session.data).filter(key => key.startsWith(prefix)).forEach(key => delete req.session.data[key])
    // Save before redirecting, so the next page never loads with old answers
    const redirect = res.redirect.bind(res)
    res.redirect = (...args) => req.session.save(() => redirect(...args))
    next()
  })

  const read = readerFor(prefix)

  router.get(`${base}/start`, (req, res) => {
    Object.keys(req.session.data).filter(key => key.startsWith(sessionKey)).forEach(key => delete req.session.data[key])
    res.redirect(`${base}/search`)
  })

  router.get(`${base}/search`, passportSearch({
    base,
    view: `${views}/search`,
    sessionKey,
    animalHref: animal => `${base}/animal/${animal.earTagNumber}`
  }))

  router.get(`${base}/holding/:holdingId`, passportHolding({ base, view: `${views}/holding`, sessionKey }))

  router.use(animalPath, (req, res, next) => {
    const data = req.session.data
    const found = animals.find(({ earTagNumber }) => earTagNumber === req.params.earTag)
    if (!found) return res.redirect(`${base}/search`)
    const current = withPassport(data, found)
    const sent = (data[sentKey] || {})[found.earTagNumber]
    // A request is about the passport as it was when it was sent
    const animal = sent ? { ...current, administrativeStatus: sent.passport } : current
    const saved = data[sessionKey] && data[sessionKey].earTag === animal.earTagNumber ? data[sessionKey] : { earTag: animal.earTagNumber }
    const request = sent ? sent.request : saved
    Object.assign(res.locals, {
      animal,
      sent,
      request,
      passport: animal.administrativeStatus,
      holding: holdings.find(({ cph }) => cph === animal.cph),
      animalHref: `${base}/animal/${animal.earTagNumber}`,
      issues: issuesFor(animal),
      currentPassport: current.administrativeStatus,
      blocked: sent ? undefined : blockedBy(animal),
      ...describe(request, animal)
    })
    if (extend) Object.assign(res.locals, extend(req.session.data, res.locals))
    next()
  })

  router.get(animalPath, (req, res) => {
    res.render(`${views}/animal`, { backHref: req.session.data[`${sessionKey}-list`] || `${base}/search` })
  })

  router.get(`${animalPath}/confirmation`, (req, res) => {
    if (!res.locals.sent) return res.redirect(res.locals.animalHref)
    res.render(`${views}/confirmation`)
  })

  // Each page opens only once the ones before it are answered
  pages.forEach((page, index) => {
    router.all(`${animalPath}/${page}`, (req, res, next) => {
      const { animalHref, blocked, request, sent } = res.locals
      if (blocked || sent) return res.redirect(animalHref)
      if (index > pages.indexOf(nextPage(request))) return res.redirect(`${animalHref}/${nextPage(request)}`)
      // From a Change link on the preview, Back returns there
      const fromCheck = req.query.from === 'check' && nextPage(request) === 'check'
      res.locals.backHref = fromCheck ? `${animalHref}/check` : animalHref + (index ? `/${pages[index - 1]}` : '')
      res.locals.formHref = `${animalHref}/${page}${fromCheck ? '?from=check' : ''}`
      next()
    })
  })

  Object.entries(questions).forEach(([page, question]) => {
    router.get(`${animalPath}/${page}`, (req, res) => res.render(`${views}/${page}`, { answers: res.locals.request }))

    router.post(`${animalPath}/${page}`, (req, res) => {
      const { animalHref, request } = res.locals
      const { answers, errors } = read(question, req)
      if (errors) return res.render(`${views}/${page}`, { answers, errors })
      const updated = { ...request, ...answers }
      req.session.data[sessionKey] = updated
      const following = req.query.from === 'check' ? nextPage(updated) : pages[pages.indexOf(page) + 1]
      res.redirect(`${animalHref}/${following}`)
    })
  })

  const saveSent = (req, animal, sent) => {
    req.session.data[sentKey] = { ...req.session.data[sentKey], [animal.earTagNumber]: sent }
  }

  router.get(`${animalPath}/check`, (req, res) => res.render(`${views}/check`))

  router.post(`${animalPath}/check`, (req, res) => {
    const { animal, animalHref } = res.locals
    const { returned, ...request } = res.locals.request
    const now = new Date()
    saveSent(req, animal, {
      request,
      passport: animal.administrativeStatus,
      status: 'waiting',
      reference: `${reference}-${now.getTime().toString().slice(-8)}`,
      sentAt: formatDateTime(now),
      sentBy: SIGNED_IN_STAFF
    })
    delete req.session.data[sessionKey]
    res.redirect(`${animalHref}/confirmation`)
  })

  // There is no sign in, so the approval page is shown as the approver
  router.all(`${animalPath}/approve`, (req, res, next) => {
    const { animalHref, sent } = res.locals
    if (!sent || sent.status !== 'waiting') return res.redirect(animalHref)
    res.locals.backHref = animalHref
    res.locals.approver = APPROVER
    next()
  })

  router.get(`${animalPath}/approve`, (req, res) => res.render(`${views}/approve`, { answers: {} }))

  const approval = choice({
    name: 'approve',
    options: ['yes', 'no'],
    error: 'Select yes if you approve this request',
    details: { no: ['returnReason', 'return-reason', 'Enter what needs to be changed'] }
  })

  router.post(`${animalPath}/approve`, (req, res) => {
    const { animal, animalHref, sent } = res.locals
    const data = req.session.data
    const { answers, errors } = read(approval, req)
    if (errors) return res.render(`${views}/approve`, { answers, errors })

    const now = formatDateTime(new Date())
    if (answers.approve === 'yes') {
      saveSent(req, animal, { ...sent, status: 'approved', approvedAt: now, approvedBy: APPROVER })
      recordPassport(data, animal, outcome(sent.request, animal))
      return res.redirect(`${animalHref}/confirmation`)
    }
    // Back to the member of staff, with their answers and the reason
    data[sessionKey] = { ...sent.request, returned: { by: APPROVER.name, at: now, reason: answers.returnReason } }
    const { [animal.earTagNumber]: removed, ...others } = data[sentKey]
    data[sentKey] = others
    res.redirect(animalHref)
  })
}

// The two checks an animal must pass to have a passport. If either fails it
// gets a notice of registration (NOR).
const VERIFY_QUESTIONS = {
  identity: choice({
    name: 'identity',
    options: ['yes', 'no'],
    error: 'Select yes if you have verified the animal’s identity',
    details: { no: ['identityNotes', 'identity-notes', 'Enter what you could not verify'] }
  }),
  movements: choice({
    name: 'movements',
    options: ['yes', 'no'],
    error: 'Select yes if you can trace the full movement history',
    details: { no: ['movementNotes', 'movement-notes', 'Enter what is wrong or missing'] }
  })
}
const isVerified = ({ identity, movements }) => identity === 'yes' && movements === 'yes'

module.exports = { VERIFY_QUESTIONS, addPassportService, choice, isVerified, readerFor }
