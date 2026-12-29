const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Documentation and guidance: a docs portal for back office staff helping
// keepers over the phone. A fixed, scrolling sidebar lists every page; each
// page shows the components staff will see in a journey, with guidance on
// what they mean and what to say to the caller.
const BASE = '/livestock-back-office/mvp/v4/documentation'
const VIEWS = 'livestock-back-office/mvp/v4/documentation/pages'

// The first page of the portal, at BASE. It introduces every section, so it is
// not in one itself or in the sidebar.
const LANDING = { path: '', template: 'landing', title: 'Documentation and guidance', section: 'Documentation and guidance' }

// Sidebar sections and their pages, in reading order. Each page has a
// template at documentation/pages/<path>.html. A section with a path is a
// journey: its pages live under that path, its first page (no slug) is the
// journey overview and the rest are numbered steps.
//
// The on and off movement journeys have the same screens, so they share the
// templates in documentation/pages/report-a-cattle-movement (templatePath).
// Their direction, 'on' or 'off', is passed to the page for the wording.
//
// The keeper-facing screens, in the order the keeper sees them, from the
// holding overview in mvp-front-office/v8 (report-on-movement and
// report-off-movement)
function movementSection(direction) {
  const title = `Report a cattle ${direction}-movement`
  return {
    title,
    path: `report-a-cattle-${direction}-movement`,
    templatePath: 'report-a-cattle-movement',
    direction,
    pages: [
      { slug: '', title, navTitle: 'Overview' },
      { slug: 'holding-overview', title: 'Holding overview' },
      { slug: 'movement-details', title: 'Movement details' },
      { slug: 'check-details', title: 'Check details' },
      { slug: 'movement-summary', title: `${direction === 'on' ? 'On' : 'Off'}-movement summary` },
      { slug: 'remove-an-animal', title: 'Remove an animal' },
      { slug: 'submit', title: 'Submit the movement report' },
      { slug: 'confirmation', title: 'Confirmation' }
    ]
  }
}

const SECTIONS = [
  {
    title: 'Getting started',
    pages: [
      { slug: 'introduction', title: 'Getting started', navTitle: 'Introduction' },
      { slug: 'taking-a-call', title: 'Taking a call' },
      { slug: 'confirming-identity', title: 'Confirming who is calling' },
      // Authentication: how keepers get the accounts they need before they
      // can see their holding (views/user-registration)
      { slug: 'accounts-and-signing-in', title: 'Accounts and signing in' },
      { slug: 'create-a-gov-uk-one-login', title: 'Create a GOV.UK One Login' },
      { slug: 'register-for-a-defra-account', title: 'Register for a Defra account' },
      { slug: 'signing-in', title: 'Signing in' },
      { slug: 'problems-signing-in', title: 'Problems signing in' }
    ]
  },
  {
    title: 'Register a cattle birth',
    path: 'register-a-cattle-birth',
    // The keeper-facing screens, in the order the keeper sees them, from
    // the holding overview in mvp-front-office/v8
    pages: [
      { slug: '', title: 'Register a cattle birth', navTitle: 'Overview' },
      { slug: 'holding-overview', title: 'Holding overview' },
      { slug: 'calf-details', title: 'Calf details' },
      { slug: 'dam-details', title: 'Dam details' },
      { slug: 'genetic-dam', title: 'Genetic dam details' },
      { slug: 'surrogate-dam', title: 'Genetic and surrogate dam details' },
      { slug: 'sire-details', title: 'Sire details' },
      { slug: 'check-calf-details', title: 'Check calf details' },
      { slug: 'registration-summary', title: 'Registration summary' },
      { slug: 'remove-a-calf', title: 'Remove a calf' },
      { slug: 'submit', title: 'Submit the registration' },
      { slug: 'confirmation', title: 'Confirmation' }
    ]
  },
  movementSection('on'),
  movementSection('off'),
  {
    title: 'Report a cattle death',
    path: 'report-a-cattle-death',
    // The keeper-facing screens, in the order the keeper sees them, from
    // mvp-front-office/v8/report-death
    pages: [
      { slug: '', title: 'Report a cattle death', navTitle: 'Overview' },
      { slug: 'holding-overview', title: 'Holding overview' },
      { slug: 'is-registered', title: 'Is the animal registered?' },
      { slug: 'registered-animal', title: 'Animal details: registered' },
      { slug: 'unregistered-animal', title: 'Animal details: not registered' },
      { slug: 'check-animal-details', title: 'Check animal details' },
      { slug: 'death-summary', title: 'Cattle death summary' },
      { slug: 'remove-an-animal', title: 'Remove an animal' },
      { slug: 'submit', title: 'Send the report' },
      { slug: 'confirmation', title: 'Confirmation' }
    ]
  },
  // Hidden for now – not deleted. Their templates are still in
  // documentation/pages. Move a section out of this comment to show it again.
  /*
  {
    title: 'Finding a record',
    pages: [
      { slug: 'search-by-cph', title: 'Search by CPH number' },
      { slug: 'search-results', title: 'Search results' }
    ]
  },
  {
    title: 'Draft applications',
    pages: [
      { slug: 'animals-in-draft', title: 'Animals in draft' },
      { slug: 'statuses', title: 'Statuses' },
      { slug: 'draft-expiry', title: 'Draft expiry' }
    ]
  },
  {
    title: 'Changing details',
    pages: [
      { slug: 'check-calf-details', title: 'Check calf details' },
      { slug: 'changing-an-answer', title: 'Changing an answer' },
      { slug: 'missing-information', title: 'Missing information' }
    ]
  },
  {
    title: 'Actions',
    pages: [
      { slug: 'selecting-animals', title: 'Selecting animals' },
      { slug: 'submitting', title: 'Submitting registrations' },
      { slug: 'deleting', title: 'Deleting registrations' }
    ]
  },
  {
    title: 'Messages',
    pages: [
      { slug: 'error-messages', title: 'Error messages' },
      { slug: 'success-messages', title: 'Success messages' }
    ]
  },
  */
]

// Give every page its path (used in its URL) and template name, and number
// a journey's steps
SECTIONS.forEach(section => {
  const steps = section.path ? section.pages.filter(page => page.slug) : []
  section.pages.forEach(page => {
    page.path = section.path ? [section.path, page.slug].filter(Boolean).join('/') : page.slug
    page.template = section.templatePath ? [section.templatePath, page.slug].filter(Boolean).join('/') : page.path
    if (section.path && page.slug) {
      page.step = steps.indexOf(page) + 1
      page.stepCount = steps.length
    }
  })
})

// Every page in reading order, for the previous and next links
const PAGES = SECTIONS.flatMap(section => section.pages.map(page => ({ ...page, section: section.title })))

function todayForDatePicker() {
  const today = new Date()
  return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`
}

function sameSection(other, page) {
  return other && other.section === page.section ? other : undefined
}

router.get(BASE, (req, res) => {
  res.render(`${VIEWS}/${LANDING.template}`, { docsBase: BASE, sections: SECTIONS, page: LANDING })
})

router.get(`${BASE}/:slug/:child?`, (req, res, next) => {
  const path = req.params.child ? `${req.params.slug}/${req.params.child}` : req.params.slug
  const index = PAGES.findIndex(page => page.path === path)
  if (index === -1) {
    return next()
  }
  const page = PAGES[index]
  const currentSection = SECTIONS.find(section => section.title === page.section)
  res.render(`${VIEWS}/${page.template}`, {
    docsBase: BASE,
    sections: SECTIONS,
    page,
    currentSection,
    direction: currentSection.direction,
    // Today as d/m/yyyy, the latest date the example date pickers allow, as
    // in the keeper service
    maxDob: todayForDatePicker(),
    // Previous and next stay within the section: the first page of a
    // section has no previous link, and the last has no next link
    previous: sameSection(PAGES[index - 1], page),
    next: sameSection(PAGES[index + 1], page)
  })
})

module.exports = router
