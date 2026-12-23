const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Home page for a signed in member of back office staff. The user is mock data.
const BASE = '/livestock-back-office/mvp/v4'

// Yesterday, so the page never looks out of date
function lastSignedIn() {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  return `${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at 4:12pm`
}

router.get(BASE, (req, res) => {
  res.render(`${BASE.slice(1)}/index`, {
    user: { name: 'Sarah Thompson', team: 'Livestock support team' },
    lastSignedIn: lastSignedIn()
  })
})

module.exports = router
