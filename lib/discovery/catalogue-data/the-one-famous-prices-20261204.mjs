// One exact branch: keep the original cohort and all other The One studios
// unchanged. The owner page and the public FitSys menu serve different roles.
const id = 'sofia-the-one-famous'
const originalWebsite = 'https://www.wearetheone.bg/'
const website = 'https://www.wearetheone.bg/studio.php?id=10'
const bookingUrl = 'https://studiotheone.customer.fitsys.co/reservations/start?site=5'
const checkedOn = '2026-12-04'
const address = 'София, ул. Цар Калоян 6'
const reviewedPin = { latitude: 42.695756, longitude: 23.322756 }
const checkBy = '2027-02-03'
const experience = 'Цената зависи от избрания бръснар и неговия опит.'
const juniorNote = entry => `Сайтът обявява Junior тарифа от ${entry} €, но при проверката тази опция не беше налична за онлайн избор.`
const previous = [
  ['Подстригване за мъже'], ['Подравняване и оформяне на брада'],
  ['Подстригване · Senan', 25], ['Коса и брада · Senan', 35],
  ['VIP комбо · коса, брада, вежди и маска · Senan', 45], ['Оформяне на брада · Senan', 20],
  ['VIP ROOM комбо · Senan', 80], ['VIP СПА комбо · Senan', 60], ['Оформяне на вежди · Senan', 10],
]

function priorBranch(row) {
  const point = row.coordinates, verification = row.verification
  return row.id === id && row.name === 'The One Famous' && row.website === originalWebsite &&
    row.cityCode === '68134' && row.neighborhood === 'Център' && row.address === address &&
    row.locationKind === 'premises' && row.category === 'barber' && row.phone === '+359883442333' &&
    row.booking?.kind === 'phone' && row.booking.phone === row.phone &&
    verification?.status === 'approved' && verification.checkedOn === '2026-11-05' &&
    verification.validUntil === '2027-02-03' && verification.contact === website &&
    verification.booking?.url === website &&
    point?.method === 'verified_official_address' && point.addressId === '43853' &&
    point.sourceAddress === address && point.sourceWebsite === originalWebsite &&
    point.latitude === 42.6957562279491 && point.longitude === 23.32275578809672 &&
    row.services?.length === previous.length && previous.every(([name, amount], index) => {
      const service = row.services[index], price = service.price
      return service.name === name && service.category === 'barber' && service.appointmentModel === 'appointment' &&
        (amount === undefined ? !price : price?.amount === amount && price.kind === 'fixed' &&
          price.currency === 'EUR' && price.sourceUrl === bookingUrl &&
          price.checkedOn === '2026-11-10' && price.validUntil === '2027-02-08')
    })
}

// Use only the exact, selectable options for this service in the branch's
// booking menu. The owner's separate "from" figures are not range bounds.
function service(name, amount, { maximum, durationMin, description } = {}) {
  const kind = maximum === undefined ? 'fixed' : 'range'
  return {
    name, category: 'barber', ...(description ? { description } : {}),
    price: { amount, currency: 'EUR', kind, ...(kind === 'range' ? { maximum } : {}),
      sourceUrl: bookingUrl, checkedOn, validUntil: checkBy },
    appointmentModel: 'appointment',
    ...(durationMin ? { durationMin, durationSourceUrl: bookingUrl, durationCheckedOn: checkedOn } : {}),
  }
}

const menu = [
  service('Подстригване', 20, { maximum: 25, durationMin: 30, description: `${experience} ${juniorNote(10)}` }),
  service('Коса и брада', 30, { maximum: 35, description: `${experience} Продължителност: 45–60 мин. ${juniorNote(15)}` }),
  service('Оформяне на брада', 15, { maximum: 20, durationMin: 30, description: `${experience} ${juniorNote(8)}` }),
  service('Оформяне на вежди', 10),
  service('VIP комбо · коса, брада, вежди и маска', 45, { durationMin: 60 }),
  service('VIP СПА комбо', 60, { durationMin: 90 }),
  service('VIP ROOM комбо', 80, { durationMin: 90 }),
]

export function applyTheOneFamousPriceReviewDec04(rows) {
  return rows.map(row => priorBranch(row) ? {
    ...row, website, phone: null,
    coordinates: { ...row.coordinates, ...reviewedPin, sourceWebsite: website },
    services: menu,
    booking: { kind: 'form', url: bookingUrl },
    // Same-host operator evidence links to the exact external booking form.
    verification: { ...row.verification, checkedOn },
  } : row)
}

const receipt = {
  id, website, checkedOn, bookingEntry: bookingUrl, bookingReview: 'provider_booking_reviewed',
  reviewedUrls: [website, bookingUrl],
  inventoryIdentity: '2ac5a0c29a237c8a230af0cc6f23581afe4a4532b62a2b453cfb8d6596585991',
  notes: 'The official address and booking CTA match FitSys site=5. Read the men’s menu of both Barber and all three TOP Barber listings, with zero services selected. Barber haircut/standard combo/beard: EUR 20/30/15; TOP: EUR 25/35/20. Brows and three distinct VIP services have one amount each in the live menu. No Junior appears in the selector; advertised Junior rates are qualified in details rather than used as the range floor. No appointment slot, personal data or booking submission was used.',
}

export function applyTheOneFamousPriceReceiptDec04(review) {
  return review.id === id ? receipt : review
}
