const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

const BASE = '/livestock-back-office/mvp/v3/birth-registration'

// Where each option on the start page goes
const VIEW_STARTS = {
  'default-keeper-view': `${BASE}/default-keeper-view/holding-search`,
  'enhanced-keeper-view': `${BASE}/enhanced-keeper-view/holding-search`,
  'back-office-view': `${BASE}/back-office-view/holding-search`
}

// Calf details used by the keeper view flows, cleared so each new
// registration starts empty
const CALF_FIELDS = [
  'ear-tag-number', 'dob', 'dob-day', 'dob-month', 'dob-year', 'sex',
  'breed', 'dam-type', 'genetic-dam-number', 'surrogate-dam-number',
  'sire-number', 'sire-name', 'surrogate-genetic-dam-number', 'current-calf', 'change', 'calves', 'add-another',
  'bo-search', 'bo-holding-id', 'bo-person-id', 'bo-started'
]

router.post(`${BASE}/start`, (req, res) => {
  const data = req.session.data
  const view = data['birth-registration-view']

  if (!VIEW_STARTS[view]) {
    return res.render('livestock-back-office/mvp/v3/birth-registration/start', {
      errors: { 'birth-registration-view': 'Select which view you want to use' }
    })
  }

  CALF_FIELDS.forEach(f => delete data[f])
  res.redirect(VIEW_STARTS[view])
})

module.exports = router
