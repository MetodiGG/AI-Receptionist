import { createHash } from 'node:crypto'

// Exact, individually reviewed Sofia entries only. Never promote a URL or
// infer a range from detection in the audit report. See the dated source log.
const checkedOn = '2026-12-04'
const mobileSite = 'https://www.mobileluxurybg.com/'
const mobilePrice = mobileSite + 'uslugi-otvatre-i-otvan.html'
const mobileForm = mobileSite + 'rezervatsia.html?usluga=full'
const flowSite = 'https://flowhavenpilates.com/'
const flowForm = 'https://book.flowhavenpilates.com/calendar/public'
const mariaSite = 'https://www.pilatesmaria.com/'
const mariaEntry = 'https://pilatesmaria.com/book-now'
const mariaServices = 'https://pilatesmaria.com/реформър-студио'
const mariaForm = 'https://book.pilatesmaria.com/calendar/public'
const p54Site = 'https://pilates54.bg/'
const p54Current = 'https://www.pilates54.bg/'
const p54Start = 'https://book.pilates54.bg/'
const p54Form = p54Start + 'calendar/public'
const motorSite = 'https://www.motorista.bg/'
const motorForm = motorSite + 'avtomivka'
const motorPrice = motorForm + '/leki-avtomobili'
const abiSite = 'https://abibeauty.bg/'
const abiContacts = abiSite + 'kontakti/'
const abiPrice = abiSite + 'tseni/'
const abiHair = abiSite + 'frizorski-uslugi/'
const abiBooking = 'https://reservation.abibeauty.bg/appointment'
const luxSite = 'https://www.mbal-sofia.com/'
const luxPrice = luxSite + 'services/1'
const luxBoard = luxSite + 'uploads/ckeditor/pictures/1014/content_%D0%90%D0%92%D0%A2%D0%9E%D0%9C%D0%98%D0%92%D0%9A%D0%90_26.png'
const jpSite = 'https://jpstudio.bg/'
const jpForm = 'https://book.jpstudio.bg/?from=top_nav'
const noaSite = 'https://noabeautylounge.com/'
const noaPrice = noaSite + 'ceni/'
const noaForm = 'https://book.noabeautylounge.com/reservations/start?site=3'
const topalSite = 'https://topalcenter.com/'
const topalPrice = topalSite + 'prices/'
const topalForm = 'https://book.topalcenter.com/reservations/start?site=1'
const bicSite = 'https://autobic.bg/'
const bicForm = bicSite + 'zapazi-chas'
const bicPrice = bicSite + 'uslugi'
const kometaSite = 'https://autocenter-sofia.bg/'

const abiFacts = {
  website: abiSite, bookingEntry: abiBooking, bookingReview: 'provider_booking_reviewed',
  reviewedUrls: [abiSite, abiContacts, abiBooking, abiPrice, abiHair],
  price: { name: 'Дамско подстригване със сешоар', amount: 23.01, maximum: 28.12, sourceUrl: abiPrice,
    description: 'Цената зависи от дължината на косата. Ако подстригването не е налично в онлайн формата, запиши час по телефона на салона.' },
  notes: 'The official tariff publishes both endpoints of the women’s haircut with blow-dry; length affects price. The tariff and contacts explicitly name both reviewed addresses. The owner hair page links the general booking flow and provides a phone alternative. No haircut was listed in the live entry during the check; do not promise it can be booked online. No slot was selected.',
}

const changes = new Map([
  ['sofia-mobile-luxury-carwash', {
    before: 'f071dc550fd58018e3efa9937925affc72d16a81079fd7368609a787e7dd99e2',
    website: mobileSite, bookingEntry: mobileForm, bookingReview: 'owned_booking_reviewed', useForm: true,
    officialEntry: { url: mobilePrice, excerpt: 'Отвътре + отвън — запази час за мобилно почистване.' },
    reviewedUrls: [mobileSite, mobilePrice, mobileForm],
    notes: 'The official exact service entry opens the business’s hosted reservation form with the full inside-and-out service selected at €40. December’s visible price is not the expired November promotion. Read-only check; no date, customer details or reservation sent.',
  }],
  ['sofia-flowhaven-pilates', {
    before: 'fa9777a4b1bd47f4f27dc20d2837dcb957b2a73c6aece243b0f71712a1c0d93f',
    website: flowSite, bookingEntry: flowForm, bookingReview: 'provider_booking_reviewed', useForm: true,
    officialEntry: { url: flowSite, excerpt: 'Запазете своя час за реформър пилатес в Овча купел.' },
    reviewedUrls: [flowSite, flowForm],
    price: { name: 'Пилатес на реформър · 1 посещение', amount: 17, sourceUrl: flowSite },
    notes: 'The official site identifies the studio at Пиер дьо Ронсар 12 and links to this rendered FitSys calendar. The regular one-group-visit tariff is €17. First-visit, private, and package tariffs are distinct offers, not range endpoints. No spot was selected.',
  }],
  ['sofia-pilates-maria-reduta', {
    before: '240b8b4d5f694b5116ec09f3d3f9c9ac2a1ee800713c88dc9c011d89e954d23c',
    website: mariaSite, bookingEntry: mariaForm, bookingReview: 'provider_booking_reviewed', useForm: true,
    officialEntry: { url: mariaEntry, excerpt: 'Запиши се онлайн за терапевтична гимнастика реформър.' },
    reviewedUrls: [mariaSite, mariaEntry, mariaServices, mariaForm],
    pricingDecision: 'not_publicly_listed',
    priceSearch: { outcome: 'not_published', bookingUrl: mariaForm, serviceUrls: [mariaEntry, mariaServices],
      notes: 'No in-person class price is shown on the public studio, branch booking page or rendered group-class calendar. The shop’s online video prices are different services and were excluded.' },
    notes: 'The first-party booking page names the studio at ул. Георги Пеячевич 11 and links the rendered public FitSys calendar. Group reformer classes are visible there; no slot or customer details were selected.',
  }],
  ['sofia-pilates54-mladost1-block54a', {
    before: '0cbc6d084a812d92862e5cfaad7932c23ebb4825e9d3708e17a202be030f9508',
    website: p54Site, bookingEntry: p54Form, bookingReview: 'provider_booking_reviewed', useForm: true,
    officialEntry: { url: p54Current, excerpt: 'Онлайн записване за групови тренировки в Младост 1, блок 54А.' },
    reviewedUrls: [p54Site, p54Current, p54Start, p54Form],
    price: { name: 'Групова тренировка по пилатес реформър · единично посещение', amount: 18, sourceUrl: p54Current,
      unit: 'единична групова тренировка',
      description: 'За едно групово посещение. Отмяна или промяна без загуба на посещението до 12 часа преди тренировката.' },
    notes: 'The live official website at the same Mladost 1, block 54A location publishes €18 for a single group class and a 12-hour change/cancel rule. The former /pricing page redirects to a 404 in the browser; its cached €20 is superseded. The owner links FitSys, whose visible Calendar link opens this public class schedule. Package per-class prices are not bounds. No class selection or booking.',
  }],
  ['sofia-motorista-carwash', {
    before: 'aa5209b0880b475ee79f7ce20ed114e713853ff571f606236d8e1926dad506dd',
    website: motorSite, bookingEntry: motorForm, bookingReview: 'owned_booking_reviewed',
    reviewedUrls: [motorSite, motorForm, motorPrice],
    price: { name: 'Пране на целия салон · лек автомобил', amount: 200, maximum: 340, sourceUrl: motorPrice,
      description: 'За седан или хечбек.' },
    notes: 'The first-party light-car menu explicitly says €200 to €340 for the whole interior wash of a sedan or hatchback. This is not a routine maintained-car wash or an SUV tariff. The official wash page contains the appointment-request form at the same ул. Доктор Атанас Москов 7 venue.',
  }],
  ['sofia-abi-beauty-lozenets', { ...abiFacts, before: 'b47429d29491afbac35e1870a09db8ed2e6831530158a15d8298facdc5b08533' }],
  ['sofia-abi-beauty-druzhba-1', { ...abiFacts, before: 'dc6edc44729af0bfa66952e2303725c98f7702e9a913815a95ff9a891f6d6e36' }],
  ['sofia-lux-mbal-sveta-sofia-carwash', {
    before: 'eac0abbe57c2c99796b3fb5aa035ec444216ee8f69b596c95c8d1221a86f66a6',
    website: luxSite, bookingEntry: 'phone', bookingReview: 'phone_booking_reviewed',
    reviewedUrls: [luxSite, luxPrice, luxBoard],
    price: { name: 'Полиране на фарове', amount: 35, maximum: 40, sourceUrl: luxPrice,
      description: 'Ценоразписът посочва две цени. Коя важи за автомобила се уточнява при записване.' },
    notes: 'The original tariff image linked from the hospital’s own wash page visibly lists headlight polishing as €35/40 in one row. The site gives neither a decision rule nor an online form for this wash. Keep its explicit telephone appointment action, not the hospital’s unrelated medical appointment links.',
  }],
  ['sofia-jp-studio-reformer', {
    before: '3a15782bb7a048b4bec1a5b0f1695d003aed28436db0c59eb2477748866fbf15',
    website: jpSite, bookingEntry: jpForm, bookingReview: 'owned_booking_reviewed', useForm: true,
    officialEntry: { url: jpSite, excerpt: 'Резервирайте вашият час за Reformer Pilates сега' },
    reviewedUrls: [jpSite, jpForm, jpSite + 'terms'],
    prices: [
      { name: 'Групова тренировка по пилатес реформър · само за жени', amount: 12, sourceUrl: jpForm },
      { name: 'Индивидуална тренировка по пилатес реформър · само за жени', amount: 30, sourceUrl: jpForm },
      ...[ ['4 групови', 45], ['8 групови', 80], ['12 групови', 120], ['8 индивидуални', 190], ['12 индивидуални', 280] ]
        .map(([pack, amount]) => ({ name: `Пилатес реформър · карта ${pack} тренировки · жени`, amount, sourceUrl: jpSite })),
    ],
    unconfirmed: ['Дуо тренировка по пилатес реформър · само за жени',
      'Пилатес реформър · карта 4 индивидуални тренировки · жени',
      ...[4, 8, 12].map(size => `Пилатес реформър · карта ${size} дуо тренировки · жени`)],
    notes: 'The official address and rendered weekly booking calendar identify the same Studentski Grad studio. Regular group €12 and individual €30 appear in the calendar. The official site separately publishes the five current whole-package totals and durations. The conditional Happy Group €8 and per-session promotions are not standard rate bounds. Withhold the five old duo/individual package offers not found in the current official menu without deleting their source history. No class selection or booking.',
  }],
  ['sofia-noa-beauty-dragan-tsankov', {
    before: 'f966aa020ecf7f35d3e78b8194c5304b612b1d342dc605b97c27a9acd1ff0827',
    website: noaSite, bookingEntry: noaForm, bookingReview: 'provider_booking_reviewed', useForm: true,
    officialEntry: { url: noaSite + 'manicure/', excerpt: 'Запазете час за маникюр в NOĀ Beauty Lounge.' },
    reviewedUrls: [noaSite, noaSite + 'manicure/', noaPrice, 'https://book.noabeautylounge.com/reservations/create', noaForm],
    prices: [
      { name: 'Класически маникюр без лак · Наталия или Елена', amount: 27, sourceUrl: noaForm },
      { name: 'Класически маникюр с лак · Наталия или Елена', amount: 30, sourceUrl: noaForm },
      { name: 'Маникюр с гел и гел лак · къси нокти · Наталия или Елена', amount: 40, sourceUrl: noaForm,
        description: 'При сваляне на покритие от друг салон се доплащат 5 €.' },
    ],
    notes: 'Opened the owner-linked FitSys location selector for Драган Цанков 23, chose NOĀ Manicure (not NOĀ Body/Cosmetics), and opened its Manicure menu. The €27/30/40 rates match the owner tariff for the same two specialists. Short gel includes a separately disclosed €5 surcharge for removing another salon’s coating. No service or slot was selected.',
  }],
  ['sofia-topal-center', {
    before: 'ff48001c0b27cafea94d189d86fd7ccbf736ea845953e22d5bcae1be1f302e73',
    website: topalSite, bookingEntry: topalForm, bookingReview: 'provider_booking_reviewed', useForm: true,
    officialEntry: { url: topalSite + 'kontakti/', excerpt: 'Запишете час онлайн за посещение в TOPAL Center.' },
    reviewedUrls: [topalSite, topalSite + 'kontakti/', topalPrice, topalForm],
    prices: [
      { name: 'Преглед и консултация', amount: 30, sourceUrl: topalForm },
      { name: 'Мануална терапия', amount: 50, sourceUrl: topalForm },
      { name: 'Комплексна мануална терапия', amount: 80, sourceUrl: topalForm },
      { name: 'Физиотерапия и рехабилитация', amount: 55, sourceUrl: topalForm },
    ],
    notes: 'Owner contact page points to FitSys and identifies ул. Синанишко езеро 11. The specialized menu shows €30 consultation, €50 manual therapy, €80 comprehensive manual treatment and €55 physiotherapy. They are distinct services, not range endpoints. Other existing unchanged rates are not newly dated. No service or appointment slot was selected.',
  }],
  ['sofia-autobic-asen-yordanov-6b', {
    before: '353e803051e3fb5ba426deb4110918a796ca0aaea74f34fabd2a8c573dda408d',
    website: bicSite, bookingEntry: bicForm, bookingReview: 'owned_booking_reviewed', useForm: true,
    officialEntry: { url: bicSite, excerpt: 'Онлайн резервации за смяна на гуми — Асен Йорданов 6б.' },
    reviewedUrls: [bicSite, bicForm, bicPrice],
    price: { name: 'Смяна и баланс на гуми', displayName: 'Смяна и баланс · за една гума',
      amount: 10, maximum: 23, sourceUrl: bicPrice, unit: 'гума',
      description: 'Цената зависи от размера, до 22 цола.' },
    notes: 'The owner explicitly links the booking form from branch 6б, unlike branch №11 which works without booked time. The owner tariff says every price is for one tyre; use the complete service column, €10 for up to 15″ to €23 for 21–22″, not the separate balance-only column. The date form was opened without selecting anything.',
  }],
  ['sofia-kometa-autocenter', {
    before: 'a2390eb2296f20a8d34b9378ade0101002db6eb776df41d8df8ec5183156b4e0',
    website: kometaSite, bookingEntry: kometaSite, bookingReview: 'owned_booking_reviewed', useForm: true,
    officialEntry: { url: kometaSite, excerpt: 'Запазете час онлайн за автосервиз или смяна на гуми.' },
    reviewedUrls: [kometaSite],
    pricingDecision: 'not_publicly_listed',
    priceSearch: { outcome: 'not_published', bookingUrl: kometaSite, serviceUrls: [kometaSite],
      notes: 'The live single page exposes service and reservation sections together. Visible dated offers ended on 1 September 2026; no current regular service tariff was listed in the page or request form.' },
    notes: 'Owner page names Самоковско шосе 181 and renders a reservation request form with services, date and time (subject to confirmation), including repair and tyre change. The form anchor is on the same official page; no separate public form route. No service, date or time was selected.',
  }],
])

function priorFacts(row) {
  const sortObject = (_key, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value
  return createHash('sha256').update(JSON.stringify([
    row.id, row.name, row.cityCode, row.category, row.address, row.locationKind, row.website,
    row.phone, row.booking, row.verification, row.services,
  ], sortObject)).digest('hex')
}

export function applyVerifiedBookingAndRangesDec04(rows) {
  return rows.map(row => {
    const change = changes.get(row.id)
    if (!change || change.before !== priorFacts(row)) return row
    const prices = change.prices ?? (change.price ? [change.price] : [])
    return {
      ...row,
      ...(change.useForm ? { booking: { kind: 'form', url: change.bookingEntry },
        verification: { ...row.verification, checkedOn, booking: change.officialEntry } } : {}),
      ...(prices.length ? { services: row.services.filter(service => !change.unconfirmed?.includes(service.name)).map(service => {
        const p = prices.find(price => price.name === service.name)
        if (!p) return service
        const { maximum: _unusedMaximum, ...previousPrice } = service.price ?? { currency: 'EUR' }
        return { ...service, ...(p.displayName ? { name: p.displayName } : {}), ...(p.description ? { description: p.description } : {}),
          price: { ...previousPrice, amount: p.amount, kind: p.maximum === undefined ? 'fixed' : 'range',
            ...(p.maximum === undefined ? {} : { maximum: p.maximum }), ...(p.unit ? { unit: p.unit } : {}),
            sourceUrl: p.sourceUrl, checkedOn } }
      }) } : {}),
    }
  })
}

// Pins refer to the normalised service inventory checked by the existing build
// gate. Deliberately static: a later price/address/URL edit must be re-reviewed.
const reviewedIdentities = {
  'sofia-mobile-luxury-carwash': 'b649c760ba117277a527f4efc28095ecaef7afac108d8688e09f8cb3291633ea',
  'sofia-flowhaven-pilates': '50fe1fee9cea4074c3b391e62c468a3c9e81f13a7ae91e2681282b313ce9941e',
  'sofia-pilates-maria-reduta': 'b3a9b66eea0000057ec61dfa8cc478f7e61cf8614fdb53d29e1fe336e23203b0',
  'sofia-pilates54-mladost1-block54a': 'b051a2053aef06611d752f7f925c56133188e40ed66aeb1d25925e6082965718',
  'sofia-motorista-carwash': '3b5ebc13741e260e851c0a4cecd1223c27f306966888504546533a7e1905d831',
  'sofia-abi-beauty-lozenets': 'c7f33c8355b3974c5ee27462796ac8b0a73ab271ca3005c3688ff3fa63103444',
  'sofia-abi-beauty-druzhba-1': 'fa45929a87a5fdd1f120d9b8960d479be3d244897391ea0ef861057aefcef46e',
  'sofia-lux-mbal-sveta-sofia-carwash': 'f0184f7b91811072186f0cef49d17752e20a9da6604020fde330a02df351785f',
  'sofia-jp-studio-reformer': 'fcd4bd8893ce954159e4b9fbc4592754d3c980593ba3b5b7c4d06b2ff60242ab',
  'sofia-noa-beauty-dragan-tsankov': 'cf83e8063feaa44360cf1f3e03542a53f58633c9056059b5f4afb895a1888eff',
  'sofia-topal-center': 'e4921996e6a4a516b82a1dd07c4442010468d3f7bea13e3a1c33d6efc5bf20fe',
  'sofia-autobic-asen-yordanov-6b': '14709abddd46152f61827948182ea4d575d158d4d710763d180d92469bf6b712',
  'sofia-kometa-autocenter': '66db1558bf4870cbbfd5434cc70f2b14c675b866a9ad663f1dfc0d6987c05c0e',
}

export function applyVerifiedBookingAndRangeReceiptsDec04(reviews) {
  const replacements = new Map([...changes].map(([id, change]) => [id, {
    id, website: change.website, checkedOn, bookingEntry: change.bookingEntry, bookingReview: change.bookingReview,
    reviewedUrls: change.reviewedUrls, inventoryIdentity: reviewedIdentities[id], notes: change.notes,
    ...(change.pricingDecision ? { pricingDecision: change.pricingDecision, priceSearch: change.priceSearch } : {}),
  }]))
  const ids = new Set(reviews.map(review => review.id))
  return [...reviews.map(review => replacements.get(review.id) ?? review),
    ...[...replacements.values()].filter(review => !ids.has(review.id))]
}
