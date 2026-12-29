// Shared by the v4 reissue and replace passport services

const { events } = require('./table-data/versions/v4/events-linked.json')

// Mock signed-in back office staff member, as in the other services
const SIGNED_IN_STAFF = {
  name: 'Sarah Thompson',
  staffId: 'BO-10427',
  team: 'Livestock support team',
  email: 'sarah.thompson@example.com'
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function formatDateTime(date) {
  const day = `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
  const hour = date.getHours()
  return `${day} at ${hour % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')}${hour < 12 ? 'am' : 'pm'}`
}

// What staff need to look at before they say the history is right
function issuesFor(animal) {
  const { movementStatus, passportVersion } = animal.administrativeStatus
  const missing = events.filter(event =>
    event.animal_id === animal.earTagNumber && event.event_type === 'movement_issue' && event.details.status === 'open')
  return [
    ...missing.map(({ details }) => `The record of the animal moving ${details.direction} ${details.holding_cph} is missing`),
    ...(movementStatus === 'Restricted' ? ['The animal’s movements are restricted'] : []),
    ...(['Lost', 'Stolen'].includes(animal.status) ? [`The animal is reported ${animal.status.toLowerCase()}`] : []),
    ...(passportVersion > 1 ? [`The passport has been reissued before. The current one is version ${passportVersion}`] : [])
  ]
}

module.exports = { SIGNED_IN_STAFF, formatDateTime, issuesFor }
