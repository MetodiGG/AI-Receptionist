import { createHash } from 'node:crypto'

// Exact object/service reviews, not results from an automatic web scan.
// Each change is bound to the current branch, booking and service facts.
const checkedOn = '2026-12-04'
const crystal = 'https://escapeway.bg/rooms/crystal-skull/book'
const balkan = 'https://balkanbarber.com/services-for-man/'
const balkanForm = 'https://book.balkanbarber.com/reservations/start?site=1'
const barberians = 'https://barberians.bg/pricing/'
const barberiansForm = 'https://barberians.setmore.com/bg'
const bulgarian = 'https://bulgarianmale.com/czeni/'
const bulgarianForm = 'https://book.bulgarianmale.com/reservations/start?site=1'
const house = 'https://houseofpilates.bg/prices'
const houseForm = 'https://book.houseofpilates.bg/calendar/public'
const vibe = 'https://reformer-vibe.com/pricing'
const vibeForm = 'https://reformer-vibe.com/booking'
const a3Form = 'https://barbershop-a3.bg/booking/'
const dance = 'https://veronique-bg.com/grafik-i-ceni'
const kosara = 'https://kosara.style/podstrigvane-sofia'
const kosaraForm = 'https://kosara.style/zapazi-chas'
const tierNote = 'Цената зависи от избрания бръснар: Ива или Йордан. Включен ДДС. Допълнителният масаж се заплаща отделно.'
const balkanRanges = [
  ['Мъжко подстригване', 40, 55],
  ['Освежаване на подстригване · редовни клиенти', 30, 45],
  ['Подстригване и оформяне на брада', 50, 65],
  ['Balkan Ritual', 75, 85],
  ['Оформяне на брада', 30, 45],
]
const amount = (name, value, sourceUrl, extra = {}) => ({ name, amount: value, sourceUrl, ...extra })
const verified = new Map([
  ['sofia-escapeway-crystal-skull', {
    before: 'cd658e3790936916d2816b3f1cb2d23c66eb8fe562ebde441e2e12cafbc66ec7',
    website: 'https://escapeway.bg/', form: crystal,
    excerpt: 'Онлайн резервация за стая „Кристалният череп“, ул. „Княз Борис I“ 104.',
    reviewedUrls: ['https://escapeway.bg/', crystal],
    prices: [amount('Ескейп стая Кристалният череп', 68, crystal, { maximum: 128, unit: 'общо за групата',
      description: 'Обща цена за група от 2 до 8 играчи с ДДС. Точната цена зависи от броя играчи.' })],
    notes: 'The exact first-party Crystal Skull room form shows public date/time and participant controls. Current totals for 2–8 players are EUR 68/78/88/98/108/118/128, VAT included. The address and room are distinct from the Black Pearl venue. No time, participant count or reservation was submitted.',
  }],
  ['sofia-balkan-barber-prespa', {
    before: '7151a03f0c7e258582b30e8d4ad4123c5d16971c226f50e982adc71cf5ef221b',
    website: 'https://balkanbarber.com/', form: balkanForm, provider: true,
    excerpt: 'FitSys за Balkan Barber, ул. „Преспа“ 7: изберете услуга.',
    reviewedUrls: ['https://balkanbarber.com/', balkan, balkanForm],
    remove: balkanRanges.map(([name]) => name + ' · Ива'),
    prices: [
      ...balkanRanges.map(([name, low, high]) => amount(name + ' · Йордан', low, balkan, {
        displayName: name, maximum: high, description: tierNote + (name.includes('редовни клиенти') ? ' Само за редовни клиенти.'
          : name === 'Balkan Ritual' ? ' Ритуал с грижа за косата и тялото.' : ''),
      })),
      amount('Бръснене · Йордан', 45, balkan),
      amount('Масаж на глава и лице', 30, balkan, { description: 'Допълнение към бръснарска услуга, при Ваня или Ива. Включен ДДС.' }),
    ],
    notes: 'Paired the same five named services from the owner menu, with the same listed duration and distinct staff prices. The exact owner FitSys entry opens its service picker. Classic shave remains fixed and the head/face massage is disclosed as an add-on. No reservation was made.',
  }],
  ['sofia-barberians', {
    before: 'b5a7dc815d0fa4bd8650deeab5a1bda9cd7c60a87c634cc1544db06edd50b626',
    website: 'https://barberians.bg/', form: barberiansForm, provider: true,
    evidence: 'https://barberians.bg/contacts/',
    excerpt: 'Публично записване за Barberians на ул. „Рикардо Ваккарини“ 1.',
    reviewedUrls: ['https://barberians.bg/', 'https://barberians.bg/contacts/', barberians, barberiansForm],
    remove: ['Мъжко подстригване'],
    prices: [
      ...[['Оформяне на брада', 10], ['Подстригване', 18], ['Детско подстригване · до 10 години', 10],
        ['Подстригване с един номер', 13], ['Подстригване и брада', 23], ['Баща и син · дете до 10 години', 23],
        ['Бръснене на глава с бръснач', 15], ['Класическо бръснене', 15]]
        .map(([name, value]) => amount(name, value, barberiansForm)),
      amount('Подстригване за възрастни · 60+', 10, barberians),
    ],
    notes: 'Owner contact page points to the exact public Setmore roster. Eight regular service amounts agree; owner tariff separately lists the existing senior service. Do not copy the toner offer, whose website and scheduling prices differ. The former unpriced haircut duplicated the confirmed priced listing.',
  }],
  ['sofia-bulgarian-male-cherkovna', {
    before: '743373a6fea110defb4e07c00d9dac964f9844bf016e91531dfbb69b84560b95',
    website: 'https://bulgarianmale.com/', form: bulgarianForm, provider: true,
    excerpt: 'FitSys онлайн записване за BULGARIAN MALE, ул. „Черковна“ 3А.',
    reviewedUrls: ['https://bulgarianmale.com/', 'https://bulgarianmale.com/kontakti/', bulgarian, bulgarianForm],
    prices: [['Мъжко подстригване, измиване и стилизиране', 28], ['Подстригване и оформяне на брада с топла кърпа', 38],
      ['Мъжко подстригване и класическо бръснене', 45]].map(([name, value]) => amount(name, value, bulgarian)),
    notes: 'Owner contact page links to this specific FitSys site; the customer sees the public service picker. The three headline fixed rates are independently corroborated by the owner menu; no observed staff range. No staff, time or customer details selected.',
  }],
  ['sofia-house-of-pilates-van-gogh1', {
    before: '45fc4e29e725cf874c3e5f7c3b8ebd4f6d6fe30e9fc40cfa92530b2901332273',
    website: 'https://houseofpilates.bg/', form: houseForm, provider: true,
    excerpt: 'Календар за групови тренировки на House of Pilates, ул. „Винсент Ван Гог“ 1.',
    reviewedUrls: ['https://houseofpilates.bg/', 'https://houseofpilates.bg/contacts', house, houseForm],
    prices: [amount('Пилатес реформър · групова тренировка', 20.45, house, {
      description: 'За едно групово посещение без пакет. Може да се изисква предплащане. Отказ или промяна до 12 часа преди началото.',
    })],
    notes: 'The owner contact page names the studio and points to FitSys. The Calendar link opens the exact studio public group schedule without a login gate; use this instead of the login landing page. EUR 20.45 is a single group class; personal and package tariffs are distinct. No spot was selected.',
  }],
  ['sofia-reformer-vibe', {
    before: 'e19ee212f9a0343fe0f4230d89747f6171a62514eeaeace002222ac573219817',
    website: 'https://reformer-vibe.com/', form: vibeForm,
    excerpt: 'Запазване на час онлайн в Reformer Vibe, ул. „Княгиня Клементина“ 38.',
    reviewedUrls: ['https://reformer-vibe.com/', 'https://reformer-vibe.com/contact', vibe, vibeForm],
    remove: ['Индивидуално занятие на реформър'],
    prices: [
      ...[['групова тренировка', 19], ['индивидуална тренировка', 29], ['дуетна тренировка за двама', 45]]
        .map(([name, value]) => amount('Пилатес реформър · ' + name, value, vibe)),
      ...[[4, 'групови', 69], [8, 'групови', 121], [12, 'групови', 167], [4, 'индивидуални', 91], [8, 'индивидуални', 175], [12, 'индивидуални', 235]]
        .map(([count, group, value]) => amount(`Пилатес реформър · карта ${count} ${group} тренировки`, value, vibe)),
    ],
    notes: 'The first-party booking flow exposes date, trainer and time at the single named studio. Prices are public owner EUR amounts for the corresponding single visits and unsubsidized packages. Per-session equivalents, introductory visit conditions and annual promotions are not used as range bounds. No time was selected.',
  }],
  ['sofia-a3-maria-luiza', {
    before: '9a8050f04e13c4e29be1d1f55d7e9ac6dd09ac2b504bd52840cc19839ac7d146',
    website: 'https://barbershop-a3.bg/', form: a3Form,
    excerpt: 'Формуляр за Барбершоп A3, бул. „Княгиня Мария Луиза“ 28.',
    reviewedUrls: ['https://barbershop-a3.bg/', a3Form],
    prices: [amount('Мъжко подстригване', 30, a3Form), amount('Детско подстригване', 20, a3Form)],
    notes: 'The booking page explicitly targets Maria Luiza 28 and shows the public first service-selection step, including the two existing BGN prices. Keep the listed tariff currency as its source gives it. Do not apply this link to Skobelev, whose contact appears separately. No appointment made.',
  }],
  ['sofia-veronique-dance-20ti-april13', {
    before: 'e6d4c6e4fa046ddc56d69e63a21ec5a8b9f5ac5c0a4e94d0d2540e7fb7a36e77',
    website: 'https://veronique-bg.com/',
    reviewedUrls: ['https://veronique-bg.com/', dance],
    prices: [amount('Класически балет за тийнейджъри и възрастни · основи, техника и палци', 13, dance)],
    notes: 'The Sofia timetable at 20-ti April 13 lists EUR 13 for a single regular 60-minute adult/teenage ballet class. The listed monthly tiers and first trial are different. Both numbers are published by the school; the class has a dedicated number. The current general business phone is unchanged, with no switch to a form.',
  }],
  ['sofia-kosara-style-knyaz-boris132', {
    before: '3dd111458ca2638701165fa76aecdd4ddddd7fce62113a28306c82ae3cfd630e',
    website: 'https://kosara.style/', form: kosaraForm,
    excerpt: 'Фризьорски услуги, избор на ден и час за Kosara Style, ул. „Княз Борис I“ 132.',
    reviewedUrls: ['https://kosara.style/', kosara, kosaraForm, kosaraForm + '?cat=color'],
    prices: [['Дамско', 20], ['Мъжко', 20], ['Детско', 15]].map(([name, value]) => amount(name + ' подстригване', value, kosara)),
    notes: 'The owner links the first-party appointment wizard for Княз Борис I 132. It shows a service, day/time and customer-data flow. The haircut page confirms the three advertised 30-minute rates; loyalty discounts are not standard prices. The separate manicure/pedicure owner telephone is not promoted as a bookable haircut service.',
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

export function applyBookingAndRanges189Wave01(rows) {
  return rows.map(row => {
    const change = verified.get(row.id)
    if (!change || change.before !== priorFacts(row)) return row
    const prices = new Map(change.prices.map(price => [price.name, price]))
    return {
      ...row,
      ...(change.form ? {
        booking: { kind: 'form', url: change.form },
        verification: { ...row.verification, checkedOn, booking: { url: change.evidence ?? change.form, excerpt: change.excerpt } },
      } : {}),
      services: row.services.filter(service => !change.remove?.includes(service.name)).map(service => {
        const next = prices.get(service.name)
        if (!next) return service
        const { maximum: _unusedMaximum, ...previousPrice } = service.price ?? { currency: 'EUR' }
        return { ...service, ...(next.displayName ? { name: next.displayName } : {}),
          ...(next.description ? { description: next.description } : {}),
          price: { ...previousPrice, kind: next.maximum === undefined ? 'fixed' : 'range', amount: next.amount,
            ...(next.maximum === undefined ? {} : { maximum: next.maximum }),
            ...(next.unit ? { unit: next.unit } : {}), sourceUrl: next.sourceUrl, checkedOn } }
      }),
    }
  })
}

// Hashes of the exact resulting normalized inventories; declared separately
// so a later catalogue edit cannot make a former receipt apply to new facts.
const reviewedIdentities = {
  'sofia-escapeway-crystal-skull': '77e3d93dadf37129a5abd50073ee06a7e18e129db26cae2af5954510cc673cdb',
  'sofia-balkan-barber-prespa': '5aa9c2e025ec8c62ec4c4c29da2938ac3b534000461988debd64ec46b88778f5',
  'sofia-barberians': '8403081502645cdc85a992210d04f2ad27d8d7c7f1b613d871ab126bf4b44c4b',
  'sofia-bulgarian-male-cherkovna': '772b32197160f727ef57b462a73f2704dc4637e9992203c509016d9e8c2ed133',
  'sofia-house-of-pilates-van-gogh1': 'c58cc70e3d962e0b2c5edd8d356d4c7c172da68d2b37742bd2bfe267f2dffac6',
  'sofia-reformer-vibe': 'e374a963e3b85ddfbc1e49078011ca4c188c604ab8c96321a649696426278cbe',
  'sofia-a3-maria-luiza': 'd3d22e386e0b5134a085bf10531cab986156fd1f814f9eb98df51f063f663245',
  'sofia-veronique-dance-20ti-april13': '434d494c38210574f8f985b7e7ba704848ee0c8efeafcd4bed0906cc721c8422',
  'sofia-kosara-style-knyaz-boris132': '77fd118be8ba6bf1696abaa63a1038a0e4d3f9c59225a48e20afbd55f05dcff3',
}

export function applyBookingAndRanges189Wave01Receipts(reviews) {
  const replacements = new Map([...verified].map(([id, change]) => [id, {
    id, website: change.website, checkedOn, bookingEntry: change.form ?? 'phone',
    bookingReview: change.form ? (change.provider ? 'provider_booking_reviewed' : 'owned_booking_reviewed') : 'phone_booking_reviewed',
    reviewedUrls: change.reviewedUrls, inventoryIdentity: reviewedIdentities[id], notes: change.notes,
  }]))
  const ids = new Set(reviews.map(review => review.id))
  return [...reviews.map(review => replacements.get(review.id) ?? review),
    ...[...replacements.values()].filter(review => !ids.has(review.id))]
}
