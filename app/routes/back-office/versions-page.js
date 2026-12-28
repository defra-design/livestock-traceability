const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// The back office versions page moved to /livestock-back-office, to match its
// prototypes. Keep old links and bookmarks working.
router.get('/back-office', (req, res) => {
  res.redirect('/livestock-back-office')
})

module.exports = router
