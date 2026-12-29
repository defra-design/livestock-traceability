const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Home and profile pages for a signed in member of back office staff
const BASE = '/livestock-back-office/mvp/v4'

// Mock data. The same person is shown as "Submitted by" on receipts.
const USER = {
  name: 'Sarah Thompson',
  email: 'sarah.thompson@example.com',
  phone: '07700 900142',
  staffId: 'BO-10427',
  team: 'Livestock support team'
}

// Yesterday, so the page never looks out of date
function lastSignedIn() {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  return `${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} at 4:12pm`
}

router.get(BASE, (req, res) => {
  res.render(`${BASE.slice(1)}/index`, {
    user: USER,
    lastSignedIn: lastSignedIn()
  })
})

router.get(`${BASE}/profile`, (req, res) => {
  res.render(`${BASE.slice(1)}/profile`, { user: USER })
})

module.exports = router
