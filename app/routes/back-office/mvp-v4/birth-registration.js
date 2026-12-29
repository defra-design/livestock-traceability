const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

const BASE = '/livestock-back-office/mvp/v4/birth-registration'

// First screen of each flow. Linked from the v4 homepage:
// Multi-page = default keeper view, Single-page = back office view.
const VIEW_STARTS = {
  'default-keeper-view': `${BASE}/default-keeper-view/holding-search`,
  'enhanced-keeper-view': `${BASE}/enhanced-keeper-view/holding-search`,
  'back-office-view': `${BASE}/back-office-view/holding-search`,
  'amend-application': `${BASE}/amend-application/holding-search`
}

// Calf details used by the keeper view flows, cleared so each new
// registration starts empty
const CALF_FIELDS = [
  'date-of-receipt-type', 'date-of-receipt', 'ear-tag-number', 'dob', 'dob-day', 'dob-month', 'dob-year', 'sex',
  'breed', 'dam-type', 'genetic-dam-number', 'surrogate-dam-number',
  'sire-number', 'sire-name', 'surrogate-genetic-dam-number', 'current-calf', 'calf-valid', 'change', 'calves', 'add-another',
  'bo-search', 'bo-search-path', 'bo-holding-id', 'bo-person-id', 'bo-other-name', 'bo-other-email', 'bo-started',
  'v4-am-search-path', 'search-type', 'am-ear-tag', 'am-amend-ear-tag'
]

// Start a new registration: clear any previous one, then go to the
// flow's first screen
router.get(`${BASE}/new/:view`, (req, res) => {
  const start = VIEW_STARTS[req.params.view]
  if (!start) {
    return res.redirect('/livestock-back-office/mvp/v4/')
  }
  const data = req.session.data
  CALF_FIELDS.forEach(f => delete data[f])
  res.redirect(start)
})

module.exports = router
