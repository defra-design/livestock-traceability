// What keepers have sent for a holding: births, movements and deaths. Used by
// the v4 back office Activity history page and the details each date links to.
//
// Made from the linked v4 events, plus anything still in progress. Animals of
// the same type sent on the same day are one submission.

const { animals } = require('./table-data/versions/v4/livestock.json')
const { events } = require('./table-data/versions/v4/events-linked.json')
const { users: keepers } = require('./table-data/versions/v4/users.json')
const { getInProgress } = require('./back-office-v4-in-progress.js')

const TYPES = {
  birth: 'Cattle birth registration',
  death: 'Cattle death report',
  off: 'Cattle off-movement',
  on: 'Cattle on-movement'
}

const animalByTag = new Map(animals.map(animal => [animal.earTagNumber, animal]))
const sortable = date => date.split('-').reverse().join('')

// Each animal sent for the holding: what, when it was sent, and when it happened
function entriesFor(holding) {
  const entries = []
  const add = (kind, sent, animal, happened, hasRecord = true) => entries.push({
    kind,
    sent,
    animal: { earTagNumber: animal.earTagNumber, dateOfBirth: animal.dateOfBirth, sex: animal.sex, breed: animal.breed, happened, hasRecord }
  })

  for (const { event_type: type, event_date: date, animal_id: tag, details } of events) {
    const animal = animalByTag.get(tag)
    if (type === 'birth' && details.holding_cph === holding.cph) add('birth', details.registration.registered_date, animal)
    if (type === 'death' && details.holding_cph === holding.cph) add('death', date, animal, date)
    if (type === 'movement' && details.from_cph === holding.cph) add('off', date, animal, date)
    if (type === 'movement' && details.to_cph === holding.cph) add('on', date, animal, date)
  }

  const { births, movements, deaths } = getInProgress(holding)
  births.forEach(birth => add('birth', birth.dateRegistered, birth, undefined, false))
  movements.forEach(({ animal, type, date, dateReported }) => add(type.toLowerCase(), dateReported, animal, date))
  deaths.forEach(({ animal, dateOfDeath, dateReported }) => add('death', dateReported, animal, dateOfDeath))
  return entries
}

// Newest first
function getActivity(holding) {
  // The owner, and anyone else who keeps animals there or acts for them
  const people = keepers
    .filter(keeper => keeper.holdings.some(({ holdingId }) => holdingId === holding.id))
    .sort((a, b) => Number(b.name === holding.owner.name) - Number(a.name === holding.owner.name))
    .map(({ name }) => name)

  const submissions = new Map()
  for (const { kind, sent, animal } of entriesFor(holding)) {
    const id = `${kind}-${sent}`
    if (!submissions.has(id)) {
      submissions.set(id, {
        id,
        kind,
        type: TYPES[kind],
        date: sent,
        // Always the same person for a submission
        reporter: people[Number(sent.slice(0, 2)) % people.length],
        animals: []
      })
    }
    submissions.get(id).animals.push(animal)
  }
  return [...submissions.values()].sort((a, b) =>
    sortable(b.date).localeCompare(sortable(a.date)) || a.type.localeCompare(b.type))
}

module.exports = { getActivity }
