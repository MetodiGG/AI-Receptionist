// December 4 source recheck. Keep the prior cohort, including expired offers,
// intact; this overlay is not a recurring extension of any price deadline.
import gpointFacts from './gpoint-booking-offers-20261204.json' with { type: 'json' }
import gpointReviewedIdentities from './gpoint-reviewed-identities-20261204.json' with { type: 'json' }

const checkedOn = '2026-12-04'
const nextCheck = '2026-12-18'
const maxId = 'sofia-maxplus-triaditsa-courses'
const maxWebsite = 'https://maxplus-bg.com/'
const maxSchedule = maxWebsite + 'grafik-ceni/'
const maxContact = maxWebsite + 'kontakti/'
const maxPhone = '+359893340323'
const maxCourses = new Map([
  ['MS Excel за начинаещи · цял курс от 3 занятия', 90],
  ['MS Excel за напреднали · цял курс от 4 занятия', 120],
  ['AutoCAD 2D · цял курс от 8 занятия', 320],
  ['AutoCAD 3D · цял курс от 8 занятия', 340],
  ['Python · цял курс от 15 занятия', 540],
])
const mobileId = 'sofia-mobile-luxury-carwash'
const mobileWebsite = 'https://www.mobileluxurybg.com/'
const mobileTariff = mobileWebsite + 'uslugi-otvatre-i-otvan.html'
const mobileBookingForm = mobileWebsite + 'rezervatsia.html?usluga=full'
const mobilePhone = '+359899939441'
const mobileServiceName = 'Външно и вътрешно почистване на автомобил'
const mobileConditions = 'Мобилно почистване на един автомобил на адрес в София след записване. Допълнителните услуги се заплащат отделно.'
const gpointDeadline = '2026-12-11'
const [gpointWebsite, gpointBooking] = gpointFacts.sources
const gpointLomId = 'lom-gpoint-slavyanska51'
const gpointConditions = 'Обявена цена при онлайн записване. Провери условията за онлайн плащане преди потвърждение.'
const gpointBranches = new Map(gpointFacts.branches.map(binding => {
  const [slug, women, men] = binding.split(':')
  const id = slug === 'lom-slavyanska51' ? gpointLomId : 'sofia-gpoint-' + slug
  return [id, [Number(women), Number(men)]]
}))
const gpointMenus = gpointFacts.tariffs.map((menus, group) => menus.map(menu => new Map(
  menu.split(',').map(entry => {
    const [zone, amount, minutes] = entry.split(':').map(Number)
    const gender = group === 0 ? 'жени' : 'мъже'
    return [`Лазерна епилация · ${gpointFacts.names[group][zone]} · ${gender}`, { amount, minutes }]
  }),
)))

function refreshMaxPlus(row) {
  if (row.website !== maxWebsite || row.cityCode !== '68134' ||
      row.address !== 'София, ул. Триадица 5А' || row.locationKind !== 'premises' ||
      row.booking?.kind !== 'phone' || row.booking.phone !== maxPhone ||
      row.verification?.booking?.url !== maxSchedule || row.services?.length !== maxCourses.size) return row
  const seen = new Set()
  for (const { name, price } of row.services) {
    if (seen.has(name) || !maxCourses.has(name) || price?.amount !== maxCourses.get(name) ||
        price.currency !== 'EUR' || price.kind !== 'fixed' || price.unit !== 'курс' ||
        price.sourceUrl !== maxSchedule || price.checkedOn !== '2026-11-11' ||
        price.validUntil !== '2026-12-01') return row
    seen.add(name)
  }
  return { ...row, services: row.services.map(service => ({
    ...service, price: { ...service.price, checkedOn, validUntil: nextCheck },
  })) }
}

function refreshMobileLuxury(row) {
  const [expired] = row.services ?? []
  if (row.website !== mobileWebsite || row.cityCode !== '68134' ||
      row.address !== null || row.coordinates !== null || row.locationKind !== 'service_area' ||
      row.booking?.kind !== 'phone' || row.booking.phone !== mobilePhone || row.services?.length !== 1 ||
      expired?.name !== mobileServiceName + ' · зимна оферта' || expired.price?.amount !== 34 ||
      expired.price.currency !== 'EUR' || expired.price.sourceUrl !== mobileWebsite ||
      expired.price.checkedOn !== '2026-11-11' || expired.price.validUntil !== '2026-11-30') return row
  return { ...row, services: [...row.services, {
    name: mobileServiceName, category: 'car_wash', description: mobileConditions, appointmentModel: 'home_visit',
    price: { amount: 40, currency: 'EUR', kind: 'fixed', unit: 'автомобил',
      sourceUrl: mobileTariff, checkedOn, validUntil: nextCheck },
  }] }
}

function refreshGpoint(row, branch) {
  const isLom = row.id === gpointLomId
  if (row.website !== gpointWebsite || row.locationKind !== 'premises' || row.category !== 'beauty' ||
      row.cityCode !== (isLom ? '44238' : '68134') || (isLom && row.address !== 'Лом, ул. Славянска 51') ||
      row.booking?.kind !== 'form' || row.booking.url !== gpointBooking ||
      row.verification?.booking?.url !== gpointBooking || row.verification.status !== 'approved' ||
      (isLom && (row.verification.checkedOn !== '2026-11-22' || row.verification.validUntil !== '2026-11-29'))) return row
  const [women, men] = branch.map((menu, group) => gpointMenus[group][menu])
  const confirmedNames = new Set()
  const services = row.services.map(service => {
    const { name, price } = service
    const live = women.get(name) ?? men.get(name)
    if (!live || service.category !== 'beauty' || service.appointmentModel !== 'appointment' ||
        price?.sourceUrl !== gpointBooking || price.currency !== 'EUR' || price.kind !== 'fixed' ||
        price.amount !== live.amount || price.unit !== 'процедура' ||
        price.checkedOn !== '2026-11-22' || price.validUntil !== '2026-11-29' ||
        (isLom && (service.durationSourceUrl !== gpointBooking || service.durationCheckedOn !== '2026-11-22'))) return service
    confirmedNames.add(name)
    return {
      ...service, description: gpointConditions,
      price: { ...price, amount: live.amount, checkedOn, validUntil: gpointDeadline },
      ...(isLom ? { durationMin: live.minutes, durationCheckedOn: checkedOn } : {}),
    }
  })
  if (confirmedNames.size !== women.size + men.size) return row
  // Only the existing Lom branch approval expired with this menu. Its own
  // exact address was re-read in the booking selector; no new point is assigned.
  return { ...row, services,
    ...(isLom ? { verification: { ...row.verification, checkedOn, validUntil: gpointDeadline } } : {}),
  }
}

export function applyOfferRecheckDec04(rows) {
  return rows.map(row => row.id === maxId ? refreshMaxPlus(row)
    : row.id === mobileId ? refreshMobileLuxury(row)
      : gpointBranches.has(row.id) ? refreshGpoint(row, gpointBranches.get(row.id)) : row)
}

const current = new Map([
  [maxId, {
    reviewedUrls: [maxWebsite, maxSchedule, maxContact],
    notes: 'Owner schedule reconfirmed all five published whole-course totals with in-person groups starting January and February 2027. Course size and the existing phone enrollment channel remain unchanged. Exact Триадица 5А and the existing pin passed the separate location check; no new pin was assigned. Space, payment and actual attendance were not tested. The expiry is a catalogue recheck deadline, not course availability.',
    inventoryIdentity: 'b9a20e6659b8c968da608f2190dd49e5c32a8653351732260315f2be226e06be',
  }],
  [mobileId, {
    reviewedUrls: [mobileWebsite, mobileTariff, mobileBookingForm],
    notes: 'Owner service page and corresponding booking form both list EUR 40 for full exterior and interior cleaning. The EUR 34 winter promotion expired and stays unpublished. This is a mobile business without a public visit address; the existing phone booking and service area are unchanged. No booking was started or sent.',
    inventoryIdentity: 'ae453900bd83233d44f728d2b8bf16f6ff5a7a84b6e1f9acc17b673bf33951a0',
  }],
])

export function applyOfferRecheckReceiptDec04(review) {
  const inventoryIdentity = gpointBranches.has(review.id) && gpointReviewedIdentities[review.id]
  if (inventoryIdentity) return {
    ...review, checkedOn, inventoryIdentity, reviewedUrls: gpointFacts.sources,
    notes: 'The exact branch and both gender menus were read in the operator’s booking flow. Matching current EUR prices refreshed; missing menu items expire without being replaced. The rates are for online booking; the owner also shows preferential online payment terms. Crossed-out and bonus values were not used. No availability, payment or appointment was tested. The date is an internal recheck deadline.',
  }
  const renewal = current.get(review.id)
  return renewal ? { ...review, ...renewal, checkedOn } : review
}
