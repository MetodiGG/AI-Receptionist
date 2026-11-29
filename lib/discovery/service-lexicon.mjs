import { hasTerm, normalizeSearchText } from './categories.mjs'
import { transliterate } from '../business-location.mjs'
import { LABORATORY_BRANDS, LABORATORY_TERMS, laboratorySearchService } from './laboratories.mjs'
import { normalizedSearchKey, searchTextEvidence } from './text-match.mjs'

// Reviewed service vocabulary, not business facts or a new public taxonomy.
// Longer phrases beat broad words (facial cleaning != household cleaning).
// Unsupported specialist domains use the existing Other service category and
// exact text discovery; a hospital/shop is never evidence of that specialty.
const entry = (category, service, aliases) => ({ category, service, aliases: [service, ...aliases] })
export const SERVICE_LEXICON = [
  entry('barber', 'барбершоп', ['барбър', 'бръснар', 'бръснарница', 'barber', 'barbershop']),
  entry('barber', 'оформяне на брада', ['брада', 'beard trim', 'бръснене']),
  entry('hair', 'фризьор', ['фризьор', 'фризьорски салон', 'hairdresser', 'hair salon', 'frizior', 'frizyor']),
  entry('hair', 'подстригване', ['подстриг', 'подстрижа', 'подстриже', 'подстрижка', 'haircut', 'hair cut']),
  entry('hair', 'коса', ['коса', 'hair']),
  entry('hair', 'боядисване на коса', ['боядисване', 'омбре', 'балеаж', 'hair coloring', 'hair colouring']),
  entry('nails', 'маникюр', ['маникюр', 'маникюри', 'manicure', 'nails', 'nail salon', 'manikur', 'manikiur', 'manikyr', 'mannikur']),
  entry('nails', 'педикюр', ['педикюр', 'pedicure']),
  entry('nails', 'гел лак', ['гел лак', 'gel polish']),
  entry('nails', 'ноктопластика', ['ноктопластика', 'изграждане на нокти', 'nail extensions']),
  entry('beauty', 'почистване на лице', ['почистване на лице', 'facial cleansing']),
  entry('beauty', 'оформяне на вежди', ['корекция на вежди', 'почистване на вежди', 'eyebrow shaping', 'brow shaping']),
  entry('beauty', 'оформяне на вежди с конец', ['вежди с конец', 'eyebrow threading', 'brow threading']),
  entry('beauty', 'ламиниране на вежди', ['ламиниране на вежди', 'brow lamination']),
  // A deliberately broad service word can match several real service names.
  // Never substitute lamination or infer which body area the client meant.
  entry('beauty', 'оформяне', ['оформяне']),
  entry('beauty', 'миглопластика', ['миглопластика', 'lash extensions']),
  entry('beauty', 'козметик', ['козметик', 'козметичка', 'beautician']),
  entry('beauty', 'лазерна епилация', ['лазерна епилация', 'лазерно обезкосмяване', 'laser hair removal']),
  entry('beauty', 'епилация', ['епилация', 'waxing']),
  entry('beauty', 'професионален грим', ['гримьор', 'грим', 'makeup']),
  entry('car_wash', 'автомивка', ['автомив', 'car wash', 'измиване на автомобил', 'измиване на кола']),
  entry('detailing', 'автодетайлинг', ['автодетайлинг', 'детайлинг', 'полиране', 'detailing']),
  entry('auto_repair', 'автосервиз', ['автосервиз', 'авторемонт', 'auto repair', 'car repair', 'garage']),
  entry('auto_repair', 'смяна на масло', ['смяна на масло', 'обслужване на масла', 'обслужване на моторно масло', 'oil change']),
  entry('auto_repair', 'смяна на гуми', ['смяна на гуми', 'гуми', 'гумаджия', 'гумаджийница', 'tyre', 'tire', 'tyre change', 'tire change']),
  entry('auto_repair', 'автодиагностика', ['автодиагностика', 'диагностика на', 'car diagnostics']),
  entry('auto_repair', 'годишен технически преглед', ['ГТП', 'технически преглед', 'technical inspection']),
  entry('auto_repair', 'ремонт на климатик на кола', ['климатик на кола', 'автоклиматик', 'car ac repair']),
  entry('auto_repair', 'тенекеджия', ['тенекеджия', 'тенекеджийски', 'bodywork']),
  entry('auto_repair', 'ремонт на спирачки', ['спирачки', 'brake repair']),
  ...['пилатес', 'йога', 'тенис', 'падел', 'футболно игрище', 'танци', 'плуване', 'бокс'].map((service, index) => entry('fitness', service, [['pilates', 'реформър', 'репормер'], ['yoga'], ['tennis'], ['padel'], ['football pitch'], ['dance', 'салса'], ['swimming'], ['boxing']][index])),
  entry('fitness', 'кикбокс', ['kickboxing', 'kick boxing', 'кик бокс']),
  entry('fitness', 'карате', ['karate']),
  entry('fitness', 'кунг фу', ['кунгфу', 'kung fu', 'wushu', 'ушу']),
  entry('fitness', 'ММА', ['mma', 'смесени бойни изкуства']),
  entry('fitness', 'джу джицу', ['джиу джицу', 'джиу-джицу', 'jiu jitsu', 'jiu-jitsu', 'bjj', 'jujutsu']),
  entry('fitness', 'таекуондо', ['таекуон-до', 'таекуон до', 'taekwondo', 'taekwon-do']),
  entry('fitness', 'джудо', ['judo']),
  entry('fitness', 'борба', ['wrestling']),
  entry('fitness', 'айкидо', ['aikido']),
  entry('fitness', 'муай тай', ['muay thai', 'тай бокс']),
  entry('fitness', 'бойни изкуства', ['бойна зала', 'бойни спортове', 'боен спорт', 'martial arts', 'combat sports']),
  entry('fitness', 'скуош', ['squash']),
  entry('fitness', 'персонален треньор', ['персонален треньор', 'личен треньор', 'personal trainer', 'тренировка']),
  entry('fitness', 'спортни занимания', ['спорт', 'фитнес', 'sports', 'fitness']),
  entry('education', 'уроци по английски', ['английски', 'english teacher', 'english lesson', 'english lessons', 'ielts']),
  entry('education', 'уроци по математика', ['математика', 'math tutor', 'mathematics']),
  entry('education', 'уроци по немски', ['немски', 'german lesson', 'german lessons']),
  entry('education', 'уроци по китара', ['китара', 'guitar lesson', 'guitar lessons']),
  entry('education', 'уроци по пиано', ['пиано', 'piano lesson', 'piano lessons']),
  entry('education', 'шофьорски курсове', ['шофьорски курсове', 'driving school']),
  entry('education', 'уроци по рисуване', ['рисуване', 'art lesson', 'art lessons']),
  entry('education', 'подготовка за матура по БЕЛ', ['матура', 'БЕЛ']),
  entry('education', 'уроци', ['урок', 'уроци', 'учител', 'обучение', 'tutor', 'lesson']),
  entry('health', 'физиотерапия', ['физиотерап', 'physiotherapy', 'physiotherapist']),
  entry('health', 'кинезитерапия', ['кинезитерап', 'kinesitherapy', 'kinesiotherapy']),
  entry('health', 'рехабилитация', ['рехабилит', 'rehabilitation']),
  ...['невролог', 'дерматолог', 'зъболекар', 'кардиолог', 'психолог', 'логопед', 'ортопед', 'масаж', 'сауна', 'ароматерапия', 'рефлексотерапия'].map((service, index) => entry('other', service, [['neurologist'], ['dermatologist'], ['dentist', 'стоматолог', 'дентал'], ['cardiologist'], ['psychologist', 'психологическ'], ['speech therapist'], ['orthopedist'], ['massage', 'масажж'], ['sauna'], ['aromatherapy'], ['reflexology']][index])),
  entry('other', 'офталмолог', ['офталмолог', 'очен лекар', 'ophthalmologist']),
  entry('other', 'мамографски преглед', ['мамография', 'mammography']),
  entry('other', 'медицинска лаборатория', [...LABORATORY_TERMS, ...LABORATORY_BRANDS.flatMap(row => row.aliases)]),
  entry('beauty', 'спа процедури за лице', ['спа процедури за лице', 'spa facial']),
  entry('pets', 'груминг', ['груминг', 'грумър', 'подстригване на куче', 'кучешки груминг', 'котешки груминг', 'pet grooming', 'grooming']),
  entry('other', 'ветеринар', ['ветеринар', 'veterinarian', 'veterinary clinic', 'vet clinic', 'ветеринарен кабинет', 'ветеринарен преглед', 'почистване на зъби на куче']),
  entry('other', 'психиатър', ['психиатър', 'psychiatrist', 'psychiatry']),
  entry('other', 'татуировка', ['татуиров', 'tattoo', 'tattoo studio']),
  entry('other', 'хотел за кучета', ['хотел за кучета', 'pet boarding']),
  entry('other', 'треньор за кучета', ['треньор за кучета', 'dog training']),
  entry('home_services', 'почистване на апартамент', ['почистване на апартамент', 'почисти апартамента', 'домашна помощница', 'cleaning', 'почистване']),
  entry('home_services', 'пране на диван', ['пране на диван', 'upholstery cleaning']),
  entry('home_services', 'електротехник', ['електротехник', 'електрическ', 'electrician']),
  entry('home_services', 'водопроводчик', ['водопроводчик', 'водопровод', 'ВиК', 'plumber']),
  entry('home_services', 'за дома', ['за дома', 'home services']),
  entry('home_services', 'монтаж на климатик', ['монтаж на климатик', 'air conditioning installation']),
  entry('home_services', 'преместване на мебели', ['преместване на мебели', 'movers']),
  entry('home_services', 'ремонт на бойлер', ['бойлер', 'water heater']),
  entry('home_services', 'ремонт на апартамент', ['домашен ремонт', 'ремонт на баня', 'home renovation', 'apartment renovation']),
  entry('home_services', 'градинар', ['градинар', 'gardener']),
  entry('home_services', 'ключар', ['ключар', 'locksmith']),
  entry('consulting', 'счетоводител', ['счетовод', 'accountant']),
  entry('consulting', 'адвокат', ['адвокат', 'юридическ', 'правна консултация', 'правни консултации', 'lawyer', 'legal consultation']),
  entry('consulting', 'консултация с архитект', ['архитект', 'architect']),
  entry('consulting', 'консултация', ['консулт', 'consultant', 'consulting']),
  entry('other', 'фотограф', ['фотограф', 'фотосесия', 'фотосесии', 'photographer', 'photography', 'photo session', 'фотостудио', 'photostudio', 'photo studio']),
  entry('other', 'ескейп стая', ['ескейп', 'escape room', 'escape game', 'escape rooms', 'бягство от стая', 'стаи на загадките']),
  entry('other', 'студио под наем', ['студио за снимки', 'студио за фотосесии', 'фотостудио под наем', 'photo studio rental', 'музикално студио', 'зала за събитие']),
]

const martialServices = new Set(['бокс', 'кикбокс', 'карате', 'кунг фу', 'ММА', 'джу джицу', 'таекуондо', 'джудо', 'борба', 'айкидо', 'муай тай', 'бойни изкуства'])
const martialAliases = SERVICE_LEXICON.filter(item => martialServices.has(item.service)).flatMap(item => item.aliases)

export function normalizeDiscoveryLanguage(value) {
  return normalizeSearchText(value)
    .replace(/\b(?:sofiq|sofia)\b/gu, 'софия').replace(/\b(?:mlados|mladost)\b/gu, 'младост')
    .replace(/\bavtoserviz\b/gu, 'автосервиз').replace(/(?:^|\s)(?:utre|utре)(?=\s|$)/gu, ' утре')
    .replace(/маникур/gu, 'маникюр').replace(/репормер/gu, 'реформър')
}
export function identifySearchService(query, category) {
  const text = normalizeDiscoveryLanguage(query)
  const matches = SERVICE_LEXICON.filter(item => item.service !== 'медицинска лаборатория' || laboratorySearchService(text)).flatMap(item => item.aliases.flatMap(alias => {
    const forms = [alias, transliterate(alias)]
    const matched = forms.find(form => text.includes(normalizeSearchText(form)) && hasTerm(text, form))
    const end = matched ? text.indexOf(normalizeSearchText(matched)) + matched.length : -1
    const wholeWord = end >= 0 && !/\p{L}/u.test(text[end] || '')
    return matched ? [{ ...item, matched, score: matched.length + (wholeWord ? 10 : 0) }] : []
  })).sort((a, b) => b.score - a.score)
  const exact = category ? matches.find(item => item.category === category) : matches[0]
  if (exact) return exact
  // Accent/punctuation-insensitive transliteration, then at most one typo in
  // a substantial alias word. This is a finite dictionary lookup, never a
  // model inference or evidence that a business offers the service.
  const words = text.match(/[\p{L}\p{N}]+/gu) || []
  const relaxed = SERVICE_LEXICON.filter(item => (!category || item.category === category) && item.service !== 'медицинска лаборатория')
    .flatMap(item => item.aliases.flatMap(alias => {
      const key = normalizedSearchKey(alias), length = key.split(' ').length
      if (key.length < 4 || length > 5) return []
      for (let index = 0; index + length <= words.length; index++) {
        const matched = words.slice(index, index + length).join(' ')
        const evidence = searchTextEvidence(alias, matched)
        if (evidence && (evidence.tier === 4 || evidence.kind === 'typo' && length === 1)) return [{ ...item, matched, score: evidence.tier * 100 + key.length }]
      }
      return []
    })).sort((a, b) => b.score - a.score)
  return relaxed[0] || null
}

// Canonical spelling + the user's additional service details, not scheduling
// or geographic prose. This keeps e.g. pediatric neurology / curly hair narrow.
export function serviceSearchPhrase(text, match, { city, neighborhood } = {}) {
  let value = normalizeDiscoveryLanguage(text)
  if (match?.service === 'медицинска лаборатория') return laboratorySearchService(value)?.service || match.service
  // A clinician's specialty is enough for discovery. Do not forward a user's
  // symptom narrative, contact details or account data in the provider query.
  if (match && ['невролог', 'дерматолог', 'зъболекар', 'офталмолог', 'кардиолог', 'психолог', 'логопед', 'ортопед'].includes(match.service)) {
    return [/(?:детски|детско|дете|деца)/u.test(value) ? 'детски' : '', match.service, /онлайн|online/u.test(value) ? 'онлайн' : ''].filter(Boolean).join(' ')
  }
  // Canonicalise spelling/translation, never replace a Cyrillic stem inside
  // another word ("консултант" must not become "консултацияант"). Preserve
  // meaningful extra words: IELTS, cat grooming, pediatric, reformer, etc.
  const specificAlias = /реформър|репормер|омбре|балеаж|салса|ielts/iu.test(match?.matched || '')
  if (match && !hasTerm(value, match.service) && !specificAlias) {
    const alias = normalizeSearchText(match.matched).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    value = value.replace(new RegExp(`${alias}(?=$|[^\\p{L}])`, 'u'), match.service)
  }
  for (const place of [neighborhood, city].filter(Boolean)) {
    value = value.replaceAll(normalizeSearchText(place), '').replaceAll(normalizeSearchText(transliterate(place)), '')
  }
  return value
    .replace(/https?:\/\/\S+|\S+@\S+|\+?\d[\d ()-]{7,}\d/giu, '')
    .replace(/(?:до|under|up to)\s*\d+(?:[.,]\d+)?\s*(?:евро|eur|€|лв|bgn)/gu, '')
    .replace(/(?:за\s+)?(?:след|in)\s+\d+\s*(?:седмици|седмица|weeks?)/gu, '')
    .replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\.\d{1,2}(?:\.\d{4})?\b/gu, '')
    .replace(/(?:след|преди|от|до|в|after|before|from|until|at)\s+\d{1,2}(?::\d{2})?\s*(?:ч\.?|am|pm)?/gu, '')
    .replace(/(?:на|до|within)\s*\d+\s*(?:км|km)/gu, '')
    .replace(/днес|утре|вдругиден|вчера|след работа|тази вечер|тази събота|сега|следващия?\s+\p{L}+|today|tomorrow|after work|near me|близо до мен|около мен|наблизо|от мен|из цяла/gu, '')
    .replace(/понеделник|вторник|сряда|четвъртък|петък|събота|неделя|сутрин|вечер|morning|evening/gu, '')
    .replace(/^(?:(?:търся|намери|искам|добър|добра|най-добрия|ми|някой|да|си|се|запиша|a|find|me|good)\s+)+/gu, '')
    .replace(/[,.]+/gu, ' ').replace(/\s+/gu, ' ').trim().replace(/\s+(?:за|в|във|на|v|in|от|всеки)$/u, '').trim().slice(0, 100) || match?.service || null
}

export function serviceHasEvidence(text, service) {
  return createServiceEvidenceMatcher(service)(text)
}

// Request-local matcher: interpret this service once, not once for every
// candidate/service in a large inventory. Never retain user queries in a
// process-global cache or send catalogue/provider payloads to a model.
export function createServiceEvidenceMatcher(service) {
  const match = identifySearchService(service)
  const aliases = match?.service === 'бойни изкуства' ? martialAliases
    : match?.service === 'коса' ? ['коса', 'hair', 'подстриг', 'фризьор', 'причес', 'сешоар', 'боядис'] : match?.aliases || []
  const pattern = aliases.map(normalizedSearchKey).filter(Boolean).map(alias => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const compiled = pattern ? new RegExp(`(?:^| )(?:${pattern})`, 'u') : null
  const required = ['счетовод', 'данъч', 'юридическ', 'адвокат', 'детски', 'детско', 'деца', 'бременни', 'къдрава', 'начинаещи', 'реформър', 'омбре', 'сватба', 'self service', 'пудел', 'котешки']
    .filter(qualifier => hasTerm(service, qualifier))
  if (match?.service.includes('вежди')) required.push(...['конец', 'пинсета', 'кола маска'].filter(qualifier => hasTerm(service, qualifier)))
  if (match?.service === 'оформяне') required.push(...normalizeSearchText(service).split(' ').filter(word => !['оформяне', 'на', 'за', 'с', 'и'].includes(word)))
  // Autocomplete may already have the normalized key of this exact service
  // text. Other callers continue to pass only the original public evidence.
  return (text, textKey) => matchesServiceEvidence(text, service, match, compiled, required, typeof textKey === 'string' ? textKey : undefined)
}

function matchesServiceEvidence(text, service, match, compiled, required, textKey) {
  if (!service) return false
  if (!match) {
    const found = searchTextEvidence(text, service, { fuzzy: false })
    return Boolean(found && (found.kind !== 'prefix' || normalizedSearchKey(service).length >= 6))
  }
  // "Боксови плитки" are a hairstyle, not boxing availability. Shared roots
  // across industries do not turn a cosmetic service into a combat sport.
  if (martialServices.has(match.service) && /плитк|braid/iu.test(text)) return false
  // Human haircuts and car detailing have homonyms in pet care/dentistry.
  // The actual published text/category must support the requested domain;
  // matching "подстригване" or "полиране" alone is not enough to cross it.
  if (['фризьор', 'подстригване', 'коса', 'боядисване на коса'].includes(match.service) && /(?:^|[^\p{L}])(?:куче\p{L}*|кучеш\p{L}*|котк\p{L}*|котеш\p{L}*|гризач\p{L}*|грум\p{L}*|pets?|groom\p{L}*|dogs?|cats?)(?:$|[^\p{L}])/iu.test(text)) return false
  if (match.service === 'автодетайлинг' && !/(?:^|[^\p{L}])(?:детайлинг|detailing|авто\p{L}*|кола|коли|фар\p{L}*|джант\p{L}*|купа|лак\p{L}*|боя\p{L}*|интериор\p{L}*|car|vehicle)(?:$|[^\p{L}])/iu.test(text)) return false
  // A generic martial-arts request can match a published boxing/karate/etc.
  // service, but never ordinary gym admission, yoga or a generic sports hall.
  if (!compiled?.test(textKey ?? normalizedSearchKey(text)) && !hasTerm(text, match.service)) return false
  // Explicit profession, body area, child/pregnancy or technique qualifiers
  // are prepared once per request and still require published evidence.
  return required.every(qualifier => hasTerm(text, qualifier))
}

export function isGenericSearchService(service, category) {
  const generic = {
    barber: ['барбершоп', 'барбър', 'бръснар', 'barber', 'barbershop'],
    hair: ['фризьор', 'hair', 'hairdresser', 'hair salon'],
    nails: ['nails', 'nail salon'], beauty: ['красота', 'козметик', 'beauty'],
    auto_repair: ['автосервиз', 'auto repair'], car_wash: ['автомивка', 'car wash'],
    fitness: ['спорт', 'спортни занимания', 'спортни занимания и тренировки', 'sports'],
    education: ['уроци', 'lessons'], home_services: ['за дома', 'home services'],
    consulting: ['консултации', 'consulting'], health: ['терапии', 'therapies'],
  }
  return generic[category]?.includes(normalizeSearchText(service)) || false
}
