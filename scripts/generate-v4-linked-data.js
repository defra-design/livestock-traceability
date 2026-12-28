// Makes the linked fake data for the v4 back office, so that staff can move
// between animals, holdings and keepers. Run from the project folder with:
//
//   node scripts/generate-v4-linked-data.js
//
// It always makes the same data. It reads the shared fixtures, which it does
// not change, and writes to app/data/table-data/versions/v4:
//
//   livestock.json      animals
//   events-linked.json  their births, movements, deaths and other events
//   users.json          keepers, and the holdings they are linked to
//   holdings.json       only adds an owner to holdings that have none
//
// The checks at the end stop it writing anything if a link is broken.

const fs = require('node:fs')
const path = require('node:path')

const DATA = path.join(__dirname, '../app/data/table-data')
const V4 = path.join(DATA, 'versions/v4')
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const write = (name, data) => fs.writeFileSync(path.join(V4, name), JSON.stringify(data, null, 2) + '\n')

const TARGET_ANIMALS = 220
const LAST_DATE = Date.UTC(2026, 10, 30)
const DAY = 86400000
const MONTH = 30.44 * DAY

// Seeded, so the data is the same every time
let seed = 20261228
function random() {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (min, max) => Math.floor(random() * (max - min + 1)) + min
const pick = list => list[between(0, list.length - 1)]

const fromDmy = value => { const [d, m, y] = value.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const toDmy = time => { const d = new Date(time); return [d.getUTCDate(), d.getUTCMonth() + 1].map(n => String(n).padStart(2, '0')).join('-') + '-' + d.getUTCFullYear() }
const fromIso = value => Date.parse(value + 'T00:00:00Z')

const holdingsFile = read(path.join(V4, 'holdings.json'))
const holdings = holdingsFile.holdings
const byCph = new Map(holdings.map(h => [h.cph, h]))
const byId = new Map(holdings.map(h => [h.id, h]))
const markOf = h => (h.herdAndFlockMarks.find(m => m.species === 'Cattle') || {}).mark
const openOn = (h, time) => time >= fromIso(h.holdingStartDate) && (!h.holdingEndDate || time <= fromIso(h.holdingEndDate))
const farms = holdings.filter(h => h.holdingTypeCode === 'AH')
const activeFarms = farms.filter(h => h.status === 'Active')
const market = holdings.find(h => h.holdingTypeCode === 'MA')
const abattoirs = holdings.filter(h => h.holdingTypeCode === 'SH')
const OAKFIELD = '35/244/0001'

const animals = new Map()
let events = []
let eventNumber = 2000
const HOLDING_KINDS = { AH: 'farm', MA: 'market', SH: 'abattoir' }

/* Animals */

const serials = {}
function newEarTag(mark) {
  let tag
  do {
    serials[mark] = (serials[mark] || 1000) + 1
    // UK, herd mark, check digit 1 to 7, then the animal's number
    tag = `${mark}${((serials[mark] - 1) % 7) + 1}${String(serials[mark]).padStart(5, '0')}`
  } while (animals.has(tag))
  return tag
}

function addAnimal({ earTag, holding, born, sex, breed, dam, surrogate, sire }) {
  const registered = Math.min(born + between(1, 20) * DAY, LAST_DATE)
  const refused = random() < 0.04
  const animal = {
    cph: holding.cph,
    earTagNumber: earTag || newEarTag(markOf(holding)),
    dateOfBirth: toDmy(born),
    dateOfDeath: null,
    sex,
    breed,
    status: 'Alive',
    administrativeStatus: refused
      ? { passportStatus: 'Refused', passportRefusalReason: 'Late', movementStatus: 'Restricted', passportLastIssued: null, passportVersion: null }
      : { passportStatus: 'Valid', movementStatus: 'Unrestricted', passportLastIssued: toDmy(registered), passportVersion: 1 },
    dam: {
      type: surrogate ? 'Surrogate' : 'Genetic',
      surrogateDam: surrogate ? { earTagNumber: surrogate } : null,
      geneticDam: dam ? { earTagNumber: dam } : null
    },
    sire: sire ? { earTagNumber: sire, name: '' } : null,
    dateOfRegistration: toDmy(registered)
  }
  animals.set(animal.earTagNumber, animal)
  addBirth(animal, holding.cph)
  return animal
}

/* Events */

function addEvent(animal, type, time, clock, details, reportedBy = 'keeper', id = `evt_${++eventNumber}`) {
  events.push({ id, animal_id: animal.earTagNumber, event_type: type, event_date: toDmy(time), event_time: clock, reported_by: reportedBy, details })
  return id
}

function addBirth(animal, cph) {
  const year = animal.dateOfBirth.slice(-4)
  const number = String(eventNumber + 1)
  addEvent(animal, 'birth', fromDmy(animal.dateOfBirth), '07:40', {
    holding_cph: cph,
    dam_id: animal.dam.geneticDam ? animal.dam.geneticDam.earTagNumber : null,
    surrogate_dam_id: animal.dam.surrogateDam ? animal.dam.surrogateDam.earTagNumber : null,
    sire_id: animal.sire ? animal.sire.earTagNumber : null,
    registration: { status: 'confirmed', registered_date: animal.dateOfRegistration, batch_id: `batch_${year}_${number}`, defra_reference: `REG-${year}-${number}` }
  })
}

function move(animal, to, time, reason, hour = 9) {
  const from = byCph.get(animal.cph)
  const pair = `evt_${++eventNumber}`
  const clock = (h, m) => `${String(h).padStart(2, '0')}:${m}`
  addEvent(animal, 'movement', time, clock(hour, '10'), { direction: 'off', from_cph: from.cph, off_holding_type: HOLDING_KINDS[from.holdingTypeCode], reason, movement_pair_id: pair }, 'keeper', `${pair}_off`)
  addEvent(animal, 'movement', time, clock(hour + 2, '25'), { direction: 'on', to_cph: to.cph, to_holding_type: HOLDING_KINDS[to.holdingTypeCode], reason, movement_pair_id: pair }, 'keeper', `${pair}_on`)
  animal.cph = to.cph
  return `${pair}_on`
}

function die(animal, time, cause, label, linkedMovement) {
  animal.status = 'Deceased'
  animal.dateOfDeath = toDmy(time)
  animal.administrativeStatus = { passportStatus: 'Returned', movementStatus: 'Unrestricted', passportLastIssued: animal.administrativeStatus.passportLastIssued, passportVersion: animal.administrativeStatus.passportVersion }
  addEvent(animal, 'death', time, '16:10', { cause, cause_label: label, holding_cph: animal.cph, linked_movement_id: linkedMovement || null, disposal_method: null }, cause === 'slaughter' ? 'abattoir' : 'keeper')
}

const eventTime = e => fromDmy(e.event_date) + Number(e.event_time.slice(0, 2)) * 3600000 + Number(e.event_time.slice(3)) * 60000
const placeOf = e => e.details.to_cph || (['birth', 'death'].includes(e.event_type) ? e.details.holding_cph : null)
const eventsOf = tag => events.filter(e => e.animal_id === tag).sort((a, b) => eventTime(a) - eventTime(b))
const placeAt = (tag, time) => eventsOf(tag).filter(e => placeOf(e) && eventTime(e) <= time + DAY).map(placeOf).pop()

/* 1. The 20 animals already in the prototype, with their events */

for (const source of read(path.join(DATA, 'livestock.json')).animals) animals.set(source.earTagNumber, structuredClone(source))
events = read(path.join(V4, 'events-livestock.json')).events
const reference = read(path.join(V4, 'events-livestock.json')).death_cause_reference
const originals = [...animals.keys()]

for (const e of events) {
  // Moved to one holding for slaughter but died at another: use the abattoir
  if (e.event_type === 'death' && e.details.linked_movement_id) {
    const movement = events.find(m => m.id === e.details.linked_movement_id)
    if (movement) movement.details.to_cph = e.details.holding_cph
  }
}
for (const tag of originals) {
  // Recorded at a holding that was closed then, or as born at or moved for good
  // to a market or abattoir: use the holding with the animal's herd mark instead
  const home = holdings.find(h => markOf(h) === tag.slice(0, 8))
  for (const e of eventsOf(tag)) {
    for (const key of ['holding_cph', 'from_cph', 'to_cph']) {
      const wrong = byCph.get(e.details[key])
      const slaughter = e.event_type === 'death' || e.details.reason === 'slaughter'
      if (wrong && home && (!openOn(wrong, fromDmy(e.event_date)) || (!slaughter && wrong.holdingTypeCode !== 'AH'))) {
        eventsOf(tag).forEach(other => ['holding_cph', 'from_cph', 'to_cph'].forEach(k => {
          if (other.details[k] === wrong.cph) other.details[k] = home.cph
        }))
      }
    }
  }
}

/* 2. The Oakfield Farm register, so its holding page and search agree */

const oakfield = byCph.get(OAKFIELD)
for (const source of read(path.join(DATA, 'livestock-oakfield-cattle-register.json')).animals) {
  if (animals.has(source.earTagNumber)) continue
  const animal = { ...structuredClone(source), cph: OAKFIELD, dateOfDeath: null }
  if (animal.administrativeStatus.passportStatus === 'Passport issued') animal.administrativeStatus.passportStatus = 'Valid'
  animals.set(animal.earTagNumber, animal)
  addBirth(animal, OAKFIELD)
}

/* 3. Dams and sires. Any that has no record, or could not be the parent, gets a new one */

const parents = new Map()
for (const calf of [...animals.values()]) {
  const birth = eventsOf(calf.earTagNumber).find(e => e.event_type === 'birth')
  const born = fromDmy(calf.dateOfBirth)
  const place = birth.details.holding_cph
  if (calf.dam.surrogateDam) calf.dam.type = 'Surrogate'

  const link = (role, current, sex, mustBeHere) => {
    const known = animals.get(current)
    const plausible = known && known.sex === sex &&
      born - fromDmy(known.dateOfBirth) >= 15 * MONTH &&
      (!mustBeHere || placeAt(current, born) === place)
    if (plausible) return current
    // A tag with a record that could not be the parent needs a new tag
    const tag = known || !current ? newEarTag(markOf(byCph.get(place)) || markOf(oakfield)) : current
    if (known) animals.set(tag, null)
    if (!parents.has(tag)) parents.set(tag, { sex, breed: calf.breed, calvings: [] })
    parents.get(tag).calvings.push({ born, place: mustBeHere ? place : null })
    return tag
  }

  if (calf.dam.geneticDam) {
    const tag = link('dam', calf.dam.geneticDam.earTagNumber, 'Female', !calf.dam.surrogateDam)
    calf.dam.geneticDam = { earTagNumber: tag }
    birth.details.dam_id = tag
  }
  if (calf.dam.surrogateDam) {
    const tag = link('surrogate', calf.dam.surrogateDam.earTagNumber, 'Female', true)
    calf.dam.surrogateDam = { earTagNumber: tag }
    birth.details.surrogate_dam_id = tag
  }
  if (calf.sire) {
    calf.sire.earTagNumber = link('sire', calf.sire.earTagNumber, 'Male', false)
    birth.details.sire_id = calf.sire.earTagNumber
  }
}
for (const [tag, { sex, breed, calvings }] of parents) {
  calvings.sort((a, b) => a.born - b.born)
  const born = calvings[0].born - Math.round(between(30, 70) * MONTH)
  const first = calvings.find(c => c.place)
  let start = first && byCph.get(first.place)
  if (!start || !openOn(start, born)) start = pick(activeFarms.filter(h => openOn(h, born)))
  animals.delete(tag)
  const parent = addAnimal({ earTag: tag, holding: start, born, sex, breed })
  for (const { born: calved, place } of calvings) {
    const to = place && byCph.get(place)
    if (to && parent.cph !== place) move(parent, to, Math.max(calved - 60 * DAY, fromIso(to.holdingStartDate)), 'purchase')
  }
}

/* 4. More animals, until there are enough: cows, then calves born to them */

const breeds = [...new Map([...animals.values()].map(a => [a.breed.code, a.breed])).values()]
const herds = farms.filter(h => h.cph !== OAKFIELD && markOf(h)).map(holding => {
  const breed = pick(breeds)
  const end = holding.holdingEndDate ? fromIso(holding.holdingEndDate) : LAST_DATE
  const start = Math.max(fromIso(holding.holdingStartDate) + 30 * DAY, end - 9 * 365 * DAY)
  const cows = Array.from({ length: holding.holdingEndDate ? 1 : between(1, 2) }, () =>
    ({ record: addAnimal({ holding, born: start + between(0, 200) * DAY, sex: 'Female', breed }), next: 0 }))
  const bull = random() < 0.4 ? addAnimal({ holding, born: start + between(0, 200) * DAY, sex: 'Male', breed }) : null
  cows.forEach(cow => { cow.next = fromDmy(cow.record.dateOfBirth) + between(26, 32) * MONTH })
  return { holding, breed, cows, bull, end }
})
const calves = []
let idle = 0
for (let i = 0; animals.size < TARGET_ANIMALS && idle < herds.length * 3; i++) {
  const { holding, breed, cows, bull, end } = herds[i % herds.length]
  const cow = cows[Math.floor(i / herds.length) % cows.length]
  if (cow.next > end - 200 * DAY) { idle++; continue }
  idle = 0
  const born = Math.round(cow.next / DAY) * DAY
  const sire = bull && born - fromDmy(bull.dateOfBirth) > 15 * MONTH ? bull.earTagNumber : null
  calves.push(addAnimal({ holding, born, sex: random() < 0.55 ? 'Female' : 'Male', breed, dam: cow.record.earTagNumber, sire }))
  cow.next += between(370, 460) * DAY
}

/* 5. What happened to them: sales, slaughter, other deaths, lost and stolen */

calves.forEach((calf, i) => {
  const born = fromDmy(calf.dateOfBirth)
  const home = byCph.get(calf.cph)
  const at = days => born + days * DAY
  const buyers = time => activeFarms.filter(h => h.cph !== calf.cph && openOn(h, time))
  if (i % 3 === 0 && at(180) < LAST_DATE && openOn(home, at(180))) {
    if (i % 2) {
      move(calf, market, at(180), 'sale at market')
      move(calf, pick(buyers(at(180))), at(180), 'purchase', 14)
    } else {
      move(calf, pick(buyers(at(180))), at(180), 'purchase')
    }
  }
  if (i % 7 === 2 && calf.sex === 'Male' && at(700) < LAST_DATE && openOn(byCph.get(calf.cph), at(700))) {
    const movement = move(calf, pick(abattoirs), at(700), 'slaughter')
    die(calf, at(701), 'slaughter', reference.slaughter.label, movement)
  } else if (i % 17 === 5 && at(300) < LAST_DATE && openOn(byCph.get(calf.cph), at(300))) {
    die(calf, at(300), 'natural', reference.natural.label)
  } else if ((i === 40 || i === 61) && at(400) < LAST_DATE) {
    calf.status = i === 40 ? 'Lost' : 'Stolen'
    addEvent(calf, 'animal_status', at(400), '14:10', { action: `reported_${calf.status.toLowerCase()}`, status: calf.status, reason: i === 40 ? 'Animal could not be located on the holding' : 'Keeper reported suspected theft' })
  }
})
// A holding that closed has no animals: they moved to another before it did
for (const tag of originals) animals.get(tag).cph = placeAt(tag, LAST_DATE)
for (const animal of animals.values()) {
  const holding = byCph.get(animal.cph)
  if (holding.holdingEndDate && animal.status !== 'Deceased') {
    const time = fromIso(holding.holdingEndDate) - 14 * DAY
    move(animal, pick(activeFarms.filter(h => openOn(h, time))), time, 'purchase')
  }
}

/* 6. Each animal's holding is where its last event left it */

events.sort((a, b) => eventTime(a) - eventTime(b))
for (const animal of animals.values()) {
  animal.cph = eventsOf(animal.earTagNumber).filter(placeOf).map(placeOf).pop()
  const holding = byCph.get(animal.cph)
  animal.cphType = holding.holdingType
  animal.cphTypeCode = holding.holdingTypeCode
}

/* 7. Keepers. Two share a name, and some have several holdings */

const users = structuredClone(read(path.join(DATA, 'versions/v2/users.json')).users)
const NEW_KEEPERS = [
  ['Megan', 'Holt', [21]], ['Thomas', 'Ashworth', [22, 26]], ['Priya', 'Nair', [23]],
  ['Gareth', 'Bowen', [24, 31, 37]], ['Fiona', 'Marsh', [25]], ['Isaac', 'Webb', [27]],
  ['Nadia', 'Rahman', [28]], ['Colin', 'Postlethwaite', [29]], ['Ruth', 'Garside', [30]],
  ['Simon', 'Yeo', [32]], ['Lucy', 'Pemberton', [33]], ['James', 'Williams', [34]],
  ['Aled', 'Rees', [35]], ['Judith', 'Kerr', [36]], ['Dominic', 'Shaw', [38]],
  ['Eleanor', 'Vickers', [39]], ['Patrick', 'Doyle', [40]],
  ['Rachel', 'Cooper', [43]], ['Martin', 'Ellis', [44]], ['Joanne', 'Bell', [46]]
]
const holdingId = n => `holding-${String(n).padStart(3, '0')}`
const membership = (holding, role) => ({ holdingId: holding.id, cph: holding.cph, role, speciesManagedByRole: holding.species })
const WORDS = ['bramble', 'thistle', 'meadow', 'harvest', 'barley', 'kestrel', 'willow', 'orchard', 'heather', 'bracken']
NEW_KEEPERS.forEach(([firstName, lastName, numbers], i) => {
  const owned = numbers.map(n => byId.get(holdingId(n)))
  const recorded = owned[0].owner
  const second = users.some(u => u.name === `${firstName} ${lastName}`) ? '2' : ''
  const user = {
    id: `user-${String(users.length + 1).padStart(3, '0')}`,
    firstName,
    lastName,
    name: `${firstName} ${lastName}`,
    email: recorded?.email || `${firstName}.${lastName}${second}@example.com`.toLowerCase(),
    phone: recorded?.mobile || `07700 900${String(201 + i)}`,
    securityWord: WORDS[i % WORDS.length],
    address: owned[0].address,
    holdings: owned.map(h => membership(h, 'owner')),
    dateJoined: toDmy(Date.UTC(2021, 0, 11) + i * 73 * DAY),
    lastActivityDate: toDmy(LAST_DATE - i * 9 * DAY)
  }
  users.push(user)
  owned.filter(h => !h.owner).forEach(h => {
    h.owner = { role: 'owner', firstName, lastName, name: user.name, email: user.email, phone: user.phone, mobile: user.phone, address: user.address }
  })
})
for (const user of users) for (const m of user.holdings) m.cph = byId.get(m.holdingId).cph
// Second holdings of the first 20 keepers, recorded only on the holding until now
for (const [userId, n] of [['user-001', 41], ['user-007', 42], ['user-017', 45]]) {
  users.find(u => u.id === userId).holdings.push(membership(byId.get(holdingId(n)), 'owner'))
}

/* Checks */

const problems = []
const check = (ok, message) => { if (!ok) problems.push(message) }
for (const a of animals.values()) {
  const tag = a.earTagNumber
  const own = eventsOf(tag)
  const born = fromDmy(a.dateOfBirth)
  const birth = own.find(e => e.event_type === 'birth')
  check(/^UK\d{12}$/.test(tag), `${tag} is not an ear tag`)
  check(byCph.has(a.cph), `${tag} has an unknown CPH`)
  check(birth, `${tag} has no birth`)
  check(a.status === 'Deceased' || byCph.get(a.cph).status === 'Active', `${tag} is on a closed holding`)
  check((a.status === 'Deceased') === Boolean(a.dateOfDeath), `${tag} has the wrong date of death`)
  for (const [role, parentTag, sex] of [['genetic dam', a.dam.geneticDam?.earTagNumber, 'Female'], ['surrogate dam', a.dam.surrogateDam?.earTagNumber, 'Female'], ['sire', a.sire?.earTagNumber, 'Male']]) {
    if (!parentTag) continue
    const parent = animals.get(parentTag)
    check(parent, `${tag}: ${role} has no record`)
    if (!parent) continue
    check(parent.sex === sex, `${tag}: ${role} is ${parent.sex}`)
    check(born - fromDmy(parent.dateOfBirth) >= 15 * MONTH - DAY, `${tag}: ${role} was under 15 months old`)
    const carried = role === 'surrogate dam' || (role === 'genetic dam' && !a.dam.surrogateDam)
    if (carried) check(placeAt(parentTag, born) === birth.details.holding_cph, `${tag}: ${role} was not on the holding`)
  }
  check(a.status === 'Deceased' || byCph.get(a.cph).holdingTypeCode === 'AH', `${tag} is alive but not on a farm`)
  check(birth && byCph.get(birth.details.holding_cph).holdingTypeCode === 'AH', `${tag} was not born on a farm`)
  let here = null
  for (const e of own) {
    const time = fromDmy(e.event_date)
    check(time >= born && time <= Date.UTC(2026, 11, 28), `${tag}: ${e.id} is dated before birth or in the future`)
    for (const key of ['holding_cph', 'from_cph', 'to_cph']) {
      if (e.details[key]) check(byCph.has(e.details[key]) && openOn(byCph.get(e.details[key]), time), `${tag}: ${e.id} is at an unknown or closed holding`)
    }
    if (!originals.includes(tag) && e.details.from_cph) check(e.details.from_cph === here, `${tag}: ${e.id} left a holding it was not on`)
    if (e.details.to_cph) check(e.details.to_cph !== here, `${tag}: ${e.id} moved to the holding it was already on`)
    here = placeOf(e) || here
  }
}
check(new Set(events.map(e => e.id)).size === events.length, 'Event IDs are not unique')
check(new Set(users.map(u => u.email)).size === users.length, 'Keeper emails are not unique')
for (const e of events) check(animals.has(e.animal_id), `${e.id} has an unknown animal`)
for (const h of holdings) check(h.owner && users.some(u => u.name === h.owner.name && u.holdings.some(m => m.holdingId === h.id && m.role === 'owner')), `${h.id} has no owner with a keeper record`)

if (problems.length) {
  console.error(`${problems.length} problems, nothing written:\n${problems.slice(0, 40).join('\n')}`)
  process.exit(1)
}

write('livestock.json', { species: 'cattle', recordCount: animals.size, animals: [...animals.values()] })
write('events-linked.json', { recordCount: events.length, events, death_cause_reference: reference })
write('users.json', { recordCount: users.length, users })
write('holdings.json', holdingsFile)
const count = key => [...animals.values()].reduce((all, a) => ({ ...all, [a[key]]: (all[a[key]] || 0) + 1 }), {})
console.log(`${animals.size} animals, ${events.length} events, ${users.length} keepers, ${holdings.length} holdings`)
console.log(count('status'), `on ${Object.keys(count('cph')).length} holdings`)
