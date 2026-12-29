// What keepers have sent in the last day for a holding, still waiting to be
// checked. Used by the v4 back office holding overview and In progress page.
//
// Made from the linked v4 data, so animals leaving or reported dead are on the
// holding's register, and animals arriving are on another one. Always the same
// for a holding, except that the dates follow today's date.

const { animals } = require('./table-data/versions/v4/livestock.json')
const { holdings } = require('./table-data/versions/v4/holdings.json')

const BIRTHS = [2, 0, 1, 3]

function daysAgo(days) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return [date.getDate(), date.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('-') + '-' + date.getFullYear()
}

function getInProgress(holding) {
  const index = holdings.findIndex(({ id }) => id === holding.id)
  if (holding.status !== 'Active' || holding.holdingTypeCode !== 'AH') {
    return { births: [], movements: [], deaths: [], total: 0 }
  }

  const alive = animals.filter(animal => animal.status === 'Alive')
  const here = alive.filter(animal => animal.cph === holding.cph)
  const elsewhere = alive.filter(animal => animal.cph !== holding.cph)
  const mark = holding.herdAndFlockMarks.find(({ species }) => species === 'Cattle')?.mark

  const births = Array.from({ length: mark && here.length ? BIRTHS[index % BIRTHS.length] : 0 }, (_, i) => ({
    earTagNumber: `${mark}${(i % 7) + 1}${String(9001 + i).padStart(5, '0')}`,
    dateOfBirth: daysAgo(4 + ((index + i * 5) % 16)),
    sex: (index + i) % 2 ? 'Female' : 'Male',
    breed: here[0].breed,
    dateRegistered: daysAgo(1)
  }))

  const movements = []
  if (index % 2 && here.length > 1) {
    movements.push({ animal: here[here.length - 1], type: 'Off', date: daysAgo(2 + (index % 2)), dateReported: daysAgo(1) })
  }
  if (index % 3 === 1) {
    movements.push({ animal: elsewhere[(index * 17) % elsewhere.length], type: 'On', date: daysAgo(2), dateReported: daysAgo(1) })
  }

  const deaths = index % 5 === 2 && here.length > 2
    ? [{ animal: here[here.length - 2], dateOfDeath: daysAgo(3), dateReported: daysAgo(1) }]
    : []

  return { births, movements, deaths, total: births.length + movements.length + deaths.length }
}

module.exports = { getInProgress }
