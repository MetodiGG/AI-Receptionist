import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import * as React from 'react'
import * as draftHelpers from '../lib/onboarding-catalogue-draft.mjs'
import * as locations from '../lib/business-location.mjs'
import * as schedules from '../lib/business-schedule.mjs'
import * as bookingMode from '../lib/booking-mode.mjs'
import * as slugs from '../lib/business-slug.mjs'
import * as templates from '../lib/industry-templates.mjs'
import * as media from '../lib/business-media.mjs'
import * as servicePricing from '../lib/service-pricing.mjs'
import * as profileUi from '../lib/business-profile-ui.mjs'
import * as signupPhone from '../lib/signup-phone.mjs'
import { businessApplicationSchema } from '../lib/business-application.mjs'
import { SOFIA_CITY_CODE } from '../lib/sofia-location-scope.mjs'

const require = createRequire(import.meta.url)
const { loadBindings, transform } = require('next/dist/build/swc')
await loadBindings()
const filename = '../components/business-setup.js'
const source = await readFile(new URL(filename, import.meta.url), 'utf8')
const { code } = await transform(source, {
  filename,
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
  module: { type: 'commonjs' },
})

// Exercise the real SWC-compiled BusinessSetup handlers with deterministic
// hooks. Child controls are boundaries: tests invoke their actual parent props,
// not a second copy of the import/merge/save algorithm. No browser, remote
// request, database, account, image processing or notification is involved.
let activeHarness
const hooks = {
  ...React,
  useState: initial => activeHarness.state(initial),
  useRef: initial => activeHarness.ref(initial),
  useEffect: (effect, dependencies) => activeHarness.effect(effect, dependencies),
}
const controls = Object.fromEntries([
  'Icon', 'BusinessLocationFields', 'WeeklyScheduleFields', 'DurationInput',
  'PhotoPicker', 'BookingModeFields', 'OpeningHoursEditor',
  'CatalogueBusinessLookup', 'CatalogueImportReview', 'ServicePricingFields', 'ServiceNameInput',
  'SignupWeeklyHours', 'SignupServiceSuggestions',
].map(name => [name, Object.defineProperty(() => null, 'name', { value: name })]))
const stubs = {
  react: hooks,
  'next/link': () => null,
  'next/dynamic': loader => String(loader).includes('signup-weekly-hours')?controls.SignupWeeklyHours:controls.SignupServiceSuggestions,
  '../lib/supabase': { supabase: { from() { throw Error('A local UI test must not access a database') } } },
  './icon': controls,
  './business-location-fields': controls,
  './weekly-schedule-fields': controls,
  './duration-input': controls,
  './photo-picker': controls,
  './booking-mode-fields': controls,
  './opening-hours-editor': controls,
  './catalogue-business-lookup': controls,
  './catalogue-import-review': controls,
  './service-pricing-fields': controls,
  './service-name-input': controls,
  '../lib/service-pricing.mjs': servicePricing,
  '../lib/business-profile-ui.mjs': profileUi,
  '../lib/signup-phone.mjs': signupPhone,
  '../lib/onboarding-catalogue-draft.mjs': draftHelpers,
  '../lib/business-location.mjs': locations,
  '../lib/business-schedule.mjs': schedules,
  '../lib/booking-mode.mjs': bookingMode,
  '../lib/business-slug.mjs': slugs,
  '../lib/industry-templates.mjs': templates,
  '../lib/business-media.mjs': media,
  '../lib/photo-selection': { fitPhotoFilesToBudget: async files => files },
  '../app/business-signup-refresh.css': {},
}
const compiled = { exports: {} }
new Function('require', 'module', 'exports', code)(name => name in stubs ? stubs[name] : require(name), compiled, compiled.exports)
const { BusinessSetup } = compiled.exports

function elements(node, predicate, result = []) {
  if (Array.isArray(node)) node.forEach(child => elements(child, predicate, result))
  else if (React.isValidElement(node)) {
    if (predicate(node)) result.push(node)
    elements(node.props.children, predicate, result)
  }
  return result
}
function harness(props = {}) {
  const slots = [], pending = [], completed = []
  let index = 0, changed = false
  const api = {
    props: { locale: 'en', application: true, preview: true, session: { user: { id: 'test-owner', email: 'owner@example.com' }, access_token: 'test-only-token' }, onComplete: value => completed.push(value), ...props },
    completed, tree: null,
    slot(initial) { const at = index++; return slots[at] ?? (slots[at] = { value: initial() }) },
    state(initial) {
      const slot = api.slot(() => typeof initial === 'function' ? initial() : initial)
      return [slot.value, next => { const value = typeof next === 'function' ? next(slot.value) : next; if (!Object.is(value, slot.value)) { slot.value = value; changed = true } }]
    },
    ref(initial) { return api.slot(() => ({ current: initial })).value },
    effect(effect, dependencies) {
      const slot = api.slot(() => ({ dependencies: undefined, cleanup: undefined }))
      if (!slot.value.dependencies || dependencies.some((value, at) => !Object.is(value, slot.value.dependencies[at]))) {
        slot.value.dependencies = dependencies
        pending.push(() => { slot.value.cleanup?.(); slot.value.cleanup = effect() })
      }
    },
    render() {
      let attempts = 0
      do {
        assert.ok(attempts++ < 10, 'hook fixture must settle')
        changed = false; index = 0; activeHarness = api
        try { api.tree = BusinessSetup(api.props) } finally { activeHarness = null }
        while (pending.length) pending.shift()()
      } while (changed)
      return api.tree
    },
    find(predicate) { return elements(api.tree, predicate) },
    control(name) { return api.find(node => node.type === controls[name])[0] },
    field(id) { return api.find(node => node.props.id === id)[0] },
    edit(id, value) { const field = api.field(id); assert.ok(field, `field ${id} is rendered`); field.props.onChange(field.type === controls.ServiceNameInput || field.type === controls.DurationInput ? value : { target: { value } }); api.render() },
    choose(draft) { api.control('CatalogueBusinessLookup').props.onSelect(draft); api.render() },
    confirm(indexes) { const review = api.control('CatalogueImportReview'); assert.ok(review, 'explicit review is shown'); review.props.onConfirm(indexes); api.render() },
    backToBusiness() { const step = api.find(node => node.props.className?.startsWith('step-item'))[0]; step.props.onClick(); api.render() },
    next() { const button = api.find(node => node.props.className === 'primary-button')[0]; assert.ok(button, 'Continue is present'); button.props.onClick(); api.render() },
    dispose() { slots.forEach(slot => slot.value?.cleanup?.()) },
  }
  api.render()
  return api
}
function candidate(name = 'Catalogue studio', patch = {}, services = [{ name: 'Haircut', price: '25.00', duration_min: '45' }]) {
  return { business: { id: `catalogue-${name}`, name, phone: '+359882222222', address: 'Source street 1', cityCode: '68134', neighborhood: 'Борово', industry: 'beauty', website: 'https://source.example.com', ...patch }, services, serviceLimit: 40 }
}
function accept(h, draft) {
  h.choose(draft)
  if (h.control('CatalogueImportReview')) h.confirm(draft.services.map((_, index) => index))
}
function addRequiredBusinessFields(h) {
  const lookup = h.control('CatalogueBusinessLookup')
  if (!lookup.props.value) { lookup.props.onChange('Owner studio'); h.render() }
  h.edit('business-phone', '+359881111111')
  h.edit('business-address', 'Owner street 8')
  h.control('BusinessLocationFields').props.onChange({ ...(h.props.application?{}:{city_ekatte:SOFIA_CITY_CODE}), neighborhood: 'Борово' }); h.render()
  if (!h.props.application) addRequiredPhoto(h)
}
function addRequiredPhoto(h) {
  const picker=h.control('PhotoPicker')
  assert.ok(picker?.props.required,'the business gallery control must appear in this step')
  picker.props.onChange([new File(['local-ui-fixture'],'owner-photo.png',{type:'image/png'})]); h.render()
}
function chooseBookingMode(h,mode) {
  const booking=h.control('BookingModeFields')
  assert.ok(booking,'the booking mode control must appear in this step')
  booking.props.onChange({mode,...(mode==='external'?{url:'https://owner.example.com/book',consent:true}:{consent:false})}); h.render()
}
function setBookingPhones(h,values) {
  h.control('BookingModeFields').props.bookingPhones.onChange(values)
  h.render()
}
function advanceToReview(h,{alreadyOnServices=false}={}) {
  if (!alreadyOnServices) h.next()
  assert.ok(h.field('service-0'), 'services step')
  assert.ok(h.find(node => node.props.className === 'staff-row' || node.props.className === 'repeat-row staff-row').length === 0, 'empty staff remains optional in external mode')
  assert.equal(h.control('SignupWeeklyHours').props.kind,'opening-hours','external opening hours remain separate from the native schedule')
  assert.equal(h.control('WeeklyScheduleFields'),undefined)
  h.next()
  assert.ok(h.find(node => node.props.className === 'review-grid').length, 'review follows services directly')
}
function checkConsents(h, { photos = true, account = true } = {}) {
  const checkboxes = h.find(node => node.type === 'input' && node.props.type === 'checkbox')
  assert.equal(checkboxes.length, 2, 'photo rights and application terms have separate controls')
  if (photos) checkboxes[0].props.onChange({ target: { checked: true } })
  if (account) checkboxes[1].props.onChange({ target: { checked: true } })
  h.render()
}
async function save(h) {
  const button = h.find(node => node.props.className === 'primary-button accent')[0]
  assert.ok(button, 'approval/save control is visible')
  await button.props.onClick(); h.render()
}

for (const locale of ['bg', 'en']) test(`${locale}: signup name edits and separate suggestions preserve existing imported prices and duration`, () => {
  const h = harness({ locale })
  accept(h, candidate('QA name suggestion studio', {}, [{ name: 'Existing service', price: '25.00', currency: 'EUR', duration_min: '45', description: 'Actual owner conditions', price_details: { kind: 'from', unit: 'visit' } }]))
  addRequiredBusinessFields(h); h.next(); chooseBookingMode(h,'external')
  const field = h.field('service-0'), suggestions=h.control('SignupServiceSuggestions')
  assert.equal(suggestions.props.locale,locale); assert.deepEqual(suggestions.props.existingNames,['Existing service'])
  assert.equal(h.control('ServicePricingFields'),undefined)
  assert.equal(field.props.maxLength, 120)
  const edited=locale==='bg'?'Боядисване на коса':'Hair colouring'
  h.edit('service-0',edited)
  h.control('SignupServiceSuggestions').props.onAdd('New distinct service');h.render()
  assert.equal(h.field('service-0').props.value,edited)
  assert.equal(h.field('service-1').props.value,'New distinct service')
  assert.equal(h.field('price-0').props.value, '25.00'); assert.equal(h.field('duration-0').props.value, '45')
  assert.equal(h.find(node=>node.type==='textarea'&&node.props.value==='Actual owner conditions').length,1)
  h.dispose()
})

for (const locale of ['bg','en']) test(`${locale}: public signup uses a fixed Sofia scope and Bulgarian phone prefix with no general website field`,()=>{
  const h=harness({locale})
  const tabs=h.find(node=>node.props.className?.startsWith('step-item'))
  assert.equal(tabs.length,3)
  assert.equal(tabs[0].props['aria-current'],'step')
  assert.equal(h.find(node=>node.type==='input'&&node.props.type==='url').length,0)
  assert.equal(h.field('signup-phone-prefix').props.children,'+359')
  assert.equal(h.control('BusinessLocationFields').props.fixedCityCode,SOFIA_CITY_CODE)
  assert.equal(h.control('BusinessLocationFields').props.cityCode,SOFIA_CITY_CODE)
  assert.equal(h.control('CatalogueBusinessLookup').props.cityCode,SOFIA_CITY_CODE)
  assert.equal(h.control('PhotoPicker'),undefined)
  assert.equal(h.control('BookingModeFields'),undefined)

  accept(h,candidate('Allowed Sofia studio'))
  for(const city of ['44238','06570','10135']){
    h.choose(candidate('Out-of-area studio',{cityCode:city,neighborhood:'Not Sofia'}))
    const messages=h.find(node=>node.props.role==='alert')
    assert.equal(messages.length,1)
    assert.match(messages[0].props.children,locale==='bg'?/само за бизнеси в София/:/only in Sofia/)
    assert.equal(h.control('CatalogueBusinessLookup').props.value,'Allowed Sofia studio')
    assert.equal(h.control('CatalogueImportReview'),undefined)
    assert.equal(h.control('BusinessLocationFields').props.cityCode,SOFIA_CITY_CODE)
    assert.equal(h.control('BusinessLocationFields').props.neighborhood,'Борово')
  }
  h.dispose()
})

for(const mode of ['external','phone'])test(`public ${mode}: services step requires a genuine gallery choice before review`,()=>{
  const h=harness()
  accept(h,candidate())
  addRequiredBusinessFields(h);h.next()
  chooseBookingMode(h,mode)
  if(mode==='phone')setBookingPhones(h,['887654321'])
  h.next()
  assert.ok(h.field('service-0'))
  assert.equal(h.find(node=>node.props.className==='review-grid').length,0)
  assert.match(h.find(node=>node.props.role==='alert')[0].props.children,/at least one photo/i)
  addRequiredPhoto(h);h.next()
  assert.equal(h.find(node=>node.props.className==='review-grid').length,1)
  h.dispose()
})
function chooseAccount(h, mode) {
  const button = h.field(`setup-account-${mode}`)
  assert.ok(button, `explicit ${mode} account choice is available`)
  button.props.onClick(); h.render()
}

for (const application of [true, false]) for (const mode of ['gorez', 'external', 'phone']) {
  test(`${application ? 'public application' : 'legacy authenticated registration'} ${mode}: city, quarter and street continue without a map pin or confirmation step`, () => {
    const h = harness({ application })
    addRequiredBusinessFields(h)
    if (!application) chooseBookingMode(h,mode)
    assert.equal(h.control('BusinessCoordinatesFields'), undefined)
    assert.doesNotMatch(source,/location_confirmed|locationConfirmation|registrationLocationConfirmed/,'no extra address confirmation flag or state')
    assert.equal(h.field('business-address').props.required, true)
    h.next()
    assert.ok(h.field('service-0'), 'all booking modes proceed with ordinary address fields')
    if (application) {
      chooseBookingMode(h,mode)
      assert.equal(h.control('BookingModeFields').props.mode,mode)
    }
    assert.equal(h.completed.length, 0, 'local flow test does not submit or create an account')
    h.dispose()
  })
}

for (const locale of ['bg','en']) test(`${locale}: street label is concise and ordinary required address validation still applies`, () => {
  const h = harness({locale,application:false}); addRequiredBusinessFields(h)
  const label = h.find(node=>node.type==='label'&&node.props.htmlFor==='business-address')[0]
  assert.match(label.props.children.join(''),locale==='bg'?/Улица и номер/:/Street and number/)
  h.edit('business-address',' ');h.next()
  assert.equal(h.field('service-0'),undefined)
  assert.match(h.find(node=>node.props.role==='alert')[0].props.children,locale==='bg'?/улицата и номера/:/street and number/)
  h.edit('business-address','Пирин 42');h.next();assert.ok(h.field('service-0'))
  h.dispose()
})

for (const application of [true, false]) for (const mode of ['gorez', 'external', 'phone']) for (const locale of ['bg', 'en']) {
  test(`${locale}/${application ? 'public' : 'authenticated'}/${mode}: quarter is mandatory, with editable city changes limited to the legacy setup`, () => {
    const h = harness({ application, locale }); addRequiredBusinessFields(h)
    if (!application) chooseBookingMode(h,mode)
    assert.equal(h.control('BusinessLocationFields').props.neighborhoodRequired, true)
    const city=application?SOFIA_CITY_CODE:'10135'
    assert.equal(h.control('BusinessLocationFields').props.fixedCityCode, application?SOFIA_CITY_CODE:'')
    const street = h.field('business-address').props.value
    for (const quarter of ['', '  \t ']) {
      h.control('BusinessLocationFields').props.onChange({ ...(application?{}:{city_ekatte:city}), neighborhood: quarter }); h.render(); h.next()
      assert.equal(h.control('BusinessLocationFields').props.cityCode,city)
      assert.equal(h.field('service-0'), undefined)
      assert.match(h.find(node => node.props.role === 'alert')[0].props.children, locale === 'bg' ? /квартала/ : /neighbourhood/)
      assert.equal(h.field('business-address').props.value, street, 'street and number stay unchanged')
    }
    h.control('BusinessLocationFields').props.onChange({ neighborhood: 'Моят липсващ квартал' }); h.render(); h.next()
    assert.ok(h.field('service-0'), 'a real custom quarter is allowed without an extra step or map pin')
    if (application) chooseBookingMode(h,mode)
    assert.equal(h.completed.length, 0); h.dispose()
  })
}

test('three explicit imports never overwrite manually entered phone/address/website/type, even when source values coincide', () => {
  const h = harness({application:false})
  h.edit('business-phone', '+359881111111')
  h.edit('business-address', 'Manually entered address')
  h.edit('business-industry', 'consulting')
  h.find(node => node.type === 'input' && node.props.type === 'url')[0].props.onChange({ target: { value: 'https://manual.example.com' } }); h.render()
  for (const draft of [
    candidate('First'),
    candidate('Second', { phone: '+359881111111', address: 'Manually entered address', website: 'https://manual.example.com', industry: 'consulting' }),
    candidate('Third', { phone: '+359883333333', address: 'Different source address', website: 'https://third.example.com', industry: 'beauty' }),
  ]) {
    accept(h, draft)
    assert.equal(h.field('business-phone').props.value, '+359881111111')
    assert.equal(h.field('business-address').props.value, 'Manually entered address')
    assert.equal(h.field('business-industry').props.value, 'consulting')
    assert.equal(h.find(node => node.type === 'input' && node.props.type === 'url')[0].props.value, 'https://manual.example.com')
    assert.equal(h.control('CatalogueBusinessLookup').props.value, draft.business.name, 'explicitly chosen business name is applied')
  }
})

test('LocationFields manual patch provenance survives three source imports, including coincident city and quarter', () => {
  const h = harness({application:false})
  h.control('BusinessLocationFields').props.onChange({ city_ekatte: '10135', neighborhood: 'My manually entered quarter' }); h.render()
  for (const draft of [candidate('First'), candidate('Coincident', { cityCode: '10135', neighborhood: 'My manually entered quarter' }), candidate('Third')]) {
    accept(h, draft)
    assert.equal(h.control('BusinessLocationFields').props.cityCode, '10135')
    assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'My manually entered quarter')
  }
})

test('untouched source fields refresh on a later explicit choice; manually edited imported fields do not', () => {
  const h = harness({application:false})
  accept(h, candidate('First'))
  h.edit('business-phone', '+359889999999')
  accept(h, candidate('Second', { phone: '+359883333333', address: 'Second address', neighborhood: 'Лагера', website: 'https://second.example.com' }))
  assert.equal(h.field('business-phone').props.value, '+359889999999')
  assert.equal(h.field('business-address').props.value, 'Second address')
  assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'Лагера')
  assert.equal(h.find(node => node.type === 'input' && node.props.type === 'url')[0].props.value, 'https://second.example.com')
})

test('a manually selected city with an empty quarter does not permanently mark future imported quarters as manual', () => {
  const h = harness({application:false})
  h.control('BusinessLocationFields').props.onChange({ city_ekatte: '68134', neighborhood: '' }); h.render()
  accept(h, candidate('First', { neighborhood: 'Борово' }))
  assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'Борово')
  accept(h, candidate('Second', { neighborhood: 'Лагера' }))
  assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'Лагера', 'untouched imported quarter must follow the newly selected business')
  assert.equal(h.control('BusinessLocationFields').props.cityCode, '68134', 'manually chosen city is retained')
  h.control('BusinessLocationFields').props.onChange({ city_ekatte: '68134', neighborhood: 'Owner quarter' }); h.render()
  accept(h, candidate('Third', { neighborhood: 'Павлово' }))
  assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'Owner quarter', 'a later genuine manual quarter edit owns the value')
})

test('atomic provenance records only fields actually supplied, replays purely and clears ownership on explicit manual edits', () => {
  const { selectCatalogueBusinessDraft: select, editOnboardingBusinessDraft: edit } = draftHelpers
  const initial = { business: { name: 'Manual name', phone: '+359881111111', address: '', city_ekatte: '68134', neighborhood: '', website_url: '', industry: 'other', owner_id: 'current-owner', external_booking_consent: false }, importedFields: {} }
  const before = structuredClone(initial), source = candidate('First', { phone: '+359881111111' }).business
  const first = select(initial, source)
  assert.deepEqual(initial, before, 'selector does not mutate the prior React state')
  assert.deepEqual(select(initial, source), first, 'React updater replay has no ref side effects')
  assert.equal(Object.hasOwn(first.importedFields, 'phone'), false, 'same-valued manual phone was not imported')
  assert.equal(Object.hasOwn(first.importedFields, 'city_ekatte'), false, 'already chosen city was not imported')
  assert.equal(first.importedFields.address, 'Source street 1')
  assert.equal(first.importedFields.neighborhood, 'Борово')
  const manual = edit(first, { address: 'Source street 1', neighborhood: '' })
  assert.equal(Object.hasOwn(manual.importedFields, 'address'), false, 'explicit same-value edits remove import ownership too')
  assert.equal(Object.hasOwn(manual.importedFields, 'neighborhood'), false)
  const second = select(manual, candidate('Second', { phone: '+359883333333', address: 'Other street', neighborhood: 'Лагера' }).business)
  assert.equal(second.business.phone, '+359881111111')
  assert.equal(second.business.address, 'Source street 1')
  assert.equal(second.business.neighborhood, 'Лагера', 'an explicit import may fill a blank manually cleared field')
  assert.equal(second.importedFields.neighborhood, 'Лагера', 'the actual new fill has fresh ownership')
  const third = select(second, candidate('Third', { neighborhood: 'Павлово' }).business)
  assert.equal(third.business.neighborhood, 'Павлово', 'fresh ownership can be refreshed next time')
  assert.equal(third.business.owner_id, 'current-owner')
  assert.equal(third.business.external_booking_consent, false)
  assert.deepEqual(first, select(initial, source), 'subsequent edits/selections did not mutate earlier state')
})

test('dirty service names, zero prices and duration-only edits require explicit confirmation; cancel preserves the actual draft', () => {
  for (const [field, value] of [['service-0', 'My service'], ['price-0', '0'], ['duration-0', '30']]) {
    const h = harness(); addRequiredBusinessFields(h); h.next()
    h.edit(field,value); h.backToBusiness(); h.choose(candidate('Different studio'))
    assert.equal(h.control('CatalogueImportReview').props.replace, true, field)
    assert.equal(h.control('CatalogueBusinessLookup').props.value, 'Owner studio', 'pending import must not change business name')
    h.control('CatalogueImportReview').props.onCancel(); h.render()
    assert.equal(h.control('CatalogueImportReview'), undefined)
    h.next(); assert.equal(h.field(field).props.value, value, `${field}: cancel keeps the exact entered value`)
    h.backToBusiness(); h.choose(candidate('Different studio')); h.confirm([0]); h.next()
    assert.equal(h.field('service-0').props.value, 'Haircut', 'confirmed replacement uses selected real service')
    assert.equal(h.field('price-0').props.value, '25.00')
  }
})

test('more than forty services require a selection; parent rejects oversize confirmation and imports selected source indices only', () => {
  const h = harness(), rows = Array.from({ length: 41 }, (_, index) => ({ name: `Actual source service ${index}`, price: String(index), duration_min: '30' }))
  h.choose(candidate('Large menu', {}, rows))
  assert.equal(h.control('CatalogueImportReview').props.draft.services.length, 41, 'no silent source truncation')
  assert.equal(h.control('CatalogueImportReview').props.replace, false)
  h.confirm(rows.map((_, index) => index))
  assert.ok(h.control('CatalogueImportReview'), 'invalid confirmation keeps review open')
  assert.match(h.find(node => node.props.role === 'alert')[0].props.children, /1 to 40/)
  h.confirm([0, 40]); addRequiredBusinessFields(h); h.next()
  assert.equal(h.field('service-0').props.value, 'Actual source service 0')
  assert.equal(h.field('service-1').props.value, 'Actual source service 40')
  assert.equal(h.field('service-2'), undefined)
  assert.equal(h.field('price-0').props.value, '0', 'real zero price is not replaced with a sample value')
})

for(const locale of ['bg','en'])test(`${locale}: known native prices move straight through the services step without retyping or confirmation`,()=>{
  const h=harness({locale})
  accept(h,candidate('Autofill studio',{},[
    {name:'Procedure',price:'25',duration_min:'30',currency:'EUR',price_details:{kind:'fixed',unit:'процедура'}},
    {name:'Range',price:'35',duration_min:'45',currency:'EUR',price_details:{kind:'range',maximum:50}},
    {name:'Starting price',price:'20',duration_min:'30',currency:'BGN',price_details:{kind:'from'},description:'Публикувани условия.'},
  ]))
  addRequiredBusinessFields(h);h.next()
  assert.deepEqual([0,1,2].map(index=>h.field(`price-${index}`).props.value),['25','35','20'])
  assert.equal(h.find(node=>node.props.role==='alert').length,0)
  assert.ok(h.field('staff-0'),'native team is grouped with services')
  const hours=h.control('SignupWeeklyHours')
  assert.equal(hours.props.kind,'schedule')
  assert.ok(hours.props.value.every(day=>!day.enabled&&!day.open&&!day.close),'no fictitious hours')
  addRequiredPhoto(h);h.edit('staff-0','Test team member')
  h.next();assert.equal(h.find(node=>node.props.className==='review-grid').length,0,'native signup requires a working day')
  hours.props.onChange(hours.props.value.map(day=>day.weekday===1?{...day,enabled:true,open:'09:37',close:'18:13'}:day));h.render()
  h.next()
  assert.ok(h.find(node=>node.props.className==='review-grid').length,'valid imported prices do not force another setup step')
})

test('registration removes per-price confirmation instructions and keeps imported fields editable',()=>{
  assert.doesNotMatch(source,/Check the prices|Провери цените|Confirm your final price|Уточни точната си цена|requiresPriceConfirmation/)
  const h=harness();accept(h,candidate());addRequiredBusinessFields(h);h.next()
  h.edit('price-0','27.50')
  assert.equal(h.field('price-0').props.value,'27.50')
})

function qualifiedExternalDraft() {
  return candidate('Public catalogue name', { owner_id: 'not-the-owner', contact_email: 'catalogue@example.com', slug: 'existing-partner', booking_mode: 'gorez', external_booking_consent: true, latitude: 42.7, photos: ['https://untrusted.example.com/photo.jpg'] }, [
    { id: 'source-service', name: 'Qualified service', price: '99', currency:'EUR', price_details:{kind:'from',unit:'посещение'}, duration_min: '', catalogueHint: { priceLabel: 'от 99 EUR / посещение', description: 'Само при посочените условия.', requiresPriceConfirmation: true, owner_id: 'not-the-owner' } },
    { id: 'source-free', name: 'Zero-priced service', price: '0.00', duration_min: '30', catalogueHint: { priceLabel: '0 EUR', description: 'Published service context.', requiresPriceConfirmation: false } },
  ])
}
function readyExternal(h) {
  accept(h,qualifiedExternalDraft());addRequiredBusinessFields(h);h.next()
  chooseBookingMode(h,'external');addRequiredPhoto(h);advanceToReview(h,{alreadyOnServices:true})
}

for (const locale of ['bg', 'en']) test(`${locale}: signed-in owners have an explicit current or separate account choice without changing their identity`, () => {
  const session = { user: { id: 'existing-admin', email: 'admin@example.com', email_confirmed_at: '2026-11-01' }, access_token: 'local-admin-token' }
  const original = structuredClone(session), h = harness({ locale, session }); readyExternal(h)
  assert.equal(h.field('setup-account-email').props.value, session.user.email)
  assert.equal(h.field('setup-account-email').props.readOnly, true)
  assert.equal(h.field('setup-account-password'), undefined)
  assert.equal(h.field('setup-account-current').props['aria-pressed'], true)
  assert.equal(h.field('setup-account-new').props.children, locale === 'bg' ? 'С друг имейл' : 'Another email')
  chooseAccount(h, 'new')
  assert.equal(h.field('setup-account-email').props.readOnly, false)
  assert.equal(h.field('setup-account-email').props.value, '', 'do not prefill the admin identity as the new owner')
  assert.equal(h.field('setup-account-password').props.minLength, 10)
  h.edit('setup-account-email', 'new-owner@example.com'); h.edit('setup-account-password', 'local-owner-password')
  chooseAccount(h, 'current')
  assert.equal(h.field('setup-account-email').props.value, session.user.email)
  assert.equal(h.field('setup-account-password'), undefined)
  chooseAccount(h, 'new')
  assert.equal(h.field('setup-account-email').props.value, 'new-owner@example.com')
  assert.equal(h.field('setup-account-password').props.value, 'local-owner-password', 'explicit mode changes retain the unsent draft')
  assert.deepEqual(session, original)
  assert.doesNotMatch(source, /signOut\(|updateUser\(|setSession\(/, 'choosing an owner never mutates the existing Auth identity')
  h.dispose()
})

test('separate owner credentials survive session refresh, contact edits and all wizard data remains intact', () => {
  const h = harness(); readyExternal(h); checkConsents(h); chooseAccount(h, 'new')
  h.edit('setup-account-email', 'typed-owner@example.com'); h.edit('setup-account-password', 'typed-password-only')
  h.props.session = { ...h.props.session, access_token: 'refreshed-local-token' }; h.render()
  assert.equal(h.field('setup-account-email').props.value, 'typed-owner@example.com')
  assert.equal(h.field('setup-account-password').props.value, 'typed-password-only')
  h.backToBusiness(); h.edit('business-email', 'booking-contact@example.com')
  assert.equal(h.control('CatalogueBusinessLookup').props.value, 'Public catalogue name')
  assert.equal(h.control('BusinessLocationFields').props.neighborhood, 'Борово')
  assert.equal(h.control('PhotoPicker'),undefined,'gallery remains on the services screen')
  assert.equal(h.control('BookingModeFields'),undefined,'booking choices remain on the services screen')
  h.next()
  assert.equal(h.control('PhotoPicker').props.files[0].name, 'owner-photo.png')
  assert.equal(h.control('BookingModeFields').props.url, 'https://owner.example.com/book')
  advanceToReview(h,{alreadyOnServices:true})
  assert.equal(h.field('setup-account-email').props.value, 'typed-owner@example.com', 'contact changes cannot replace typed credentials')
  assert.equal(h.field('setup-account-password').props.value, 'typed-password-only')
  assert.equal(h.find(node => node.type === 'input' && node.props.type === 'checkbox').every(node => node.props.checked), true, 'both consents survive account and step changes')
  assert.equal(h.completed.length, 0)
  h.dispose()
})

test('new owner mode sends typed credentials without the current bearer, preserves retry data, and clears the password only on success', async () => {
  const previousFetch = globalThis.fetch, calls = []
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/api/public/business-applications')
    calls.push(init)
    return calls.length === 1 ? { ok: false, json: async () => ({ error: { code: 'SIGN_IN_REQUIRED' } }) } : { ok: true, json: async () => ({ photos: { requested: 1, saved: 1 } }) }
  }
  try {
    const h = harness({ preview: false }); readyExternal(h); checkConsents(h); chooseAccount(h, 'new')
    h.edit('setup-account-email', 'new-owner@example.com'); h.edit('setup-account-password', 'ninechars')
    await save(h); assert.equal(calls.length, 0, 'short passwords are rejected before any request')
    h.edit('setup-account-password', 'local-new-owner-password'); await save(h)
    assert.equal(calls.length, 1); assert.equal(h.completed.length, 0)
    assert.equal(h.field('setup-account-password').props.value, 'local-new-owner-password', 'a safe failed request preserves the draft')
    assert.equal(h.field('setup-account-email').props.value, 'new-owner@example.com')
    await save(h); assert.equal(calls.length, 2)
    for (const init of calls) {
      assert.equal(Object.hasOwn(init.headers, 'Authorization'), false, 'a signed-in admin token must never assign the new business to the admin')
      const payload = JSON.parse(init.body.get('payload'))
      assert.deepEqual(payload.account, { email: 'new-owner@example.com', password: 'local-new-owner-password' })
      assert.equal(businessApplicationSchema.safeParse(payload).success, true)
      assert.equal(Object.hasOwn(payload.business, 'owner_id'), false)
      assert.equal(payload.services.length, 2); assert.equal(payload.business.neighborhood, 'Борово')
      assert.equal(payload.consent, true); assert.equal(init.body.get('photoConsent'), 'true')
    }
    assert.equal(h.field('setup-account-password').props.value, '')
    assert.equal(h.field('setup-account-email').props.value, 'new-owner@example.com')
    assert.equal(h.props.session.access_token, 'test-only-token')
    assert.deepEqual(h.completed, [{ pending: true, photos: { requested: 1, saved: 1 } }])
  } finally { globalThis.fetch = previousFetch }
})

test('returning to current owner mode submits the actual refreshed identity and bearer without the separate draft password', async () => {
  const previousFetch = globalThis.fetch, calls = []
  globalThis.fetch = async (url, init) => { assert.equal(url, '/api/public/business-applications'); calls.push(init); return { ok: true, json: async () => ({}) } }
  try {
    const h = harness({ preview: false }); readyExternal(h); checkConsents(h); chooseAccount(h, 'new')
    h.edit('setup-account-email', 'unsent-owner@example.com'); h.edit('setup-account-password', 'unsent-password')
    chooseAccount(h, 'current'); h.props.session = { ...h.props.session, access_token: 'refreshed-token' }; h.render(); await save(h)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].headers.Authorization, 'Bearer refreshed-token')
    assert.deepEqual(JSON.parse(calls[0].body.get('payload')).account, { email: 'owner@example.com', password: '' })
    chooseAccount(h, 'new'); assert.equal(h.field('setup-account-password').props.value, '', 'successful submission clears even an inactive password draft')
  } finally { globalThis.fetch = previousFetch }
})

test('anonymous account email remains editable, contact-prefills only until edited, and preview never creates an account or leaks credentials', async () => {
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => assert.fail('preview must never send an account request')
  try {
    const h = harness({ session: null }); h.edit('business-email', 'booking@example.com'); readyExternal(h)
    assert.equal(h.field('setup-account-current'), undefined)
    assert.equal(h.field('setup-account-email').props.value, 'booking@example.com')
    assert.equal(h.field('setup-account-email').props.readOnly, false)
    h.edit('setup-account-email', 'owner@example.com'); h.edit('setup-account-password', 'preview-password')
    h.backToBusiness(); h.edit('business-email', 'updated-contact@example.com'); advanceToReview(h)
    assert.equal(h.field('setup-account-email').props.value, 'owner@example.com')
    checkConsents(h); await save(h)
    assert.equal(h.completed.length, 1); assert.equal(h.field('setup-account-password').props.value, '')
    assert.equal(Object.hasOwn(h.completed[0], 'account'), false)
    assert.doesNotMatch(JSON.stringify(h.completed[0]), /preview-password/)
    assert.equal(h.completed[0].business.contact_email, 'updated-contact@example.com')
  } finally { globalThis.fetch = previousFetch }
})

test('actual preview save preserves qualified prices without re-entry while stripping source identity and retaining required consents', async () => {
  const h = harness(); readyExternal(h)
  await save(h)
  assert.equal(h.completed.length, 0, 'terms are not auto-accepted from a public record')
  checkConsents(h, { photos: false }); await save(h)
  assert.equal(h.completed.length, 0, 'gallery rights are not auto-accepted from a public record')
  checkConsents(h); await save(h)
  assert.equal(h.completed.length, 1)
  const result = h.completed[0]
  assert.deepEqual(result.services, [
    { name: 'Qualified service', price: '99', duration_min: null, currency:'EUR',description:'Само при посочените условия.',price_details:{kind:'from',unit:'посещение'} },
    { name: 'Zero-priced service', price: '0.00', duration_min: '30',currency:'EUR',description:'Published service context.',price_details:{} },
  ])
  assert.equal(result.business.contact_email, 'owner@example.com')
  assert.equal(result.business.booking_mode, 'external')
  assert.equal(result.business.external_booking_url, 'https://owner.example.com/book')
  assert.notEqual(result.business.slug, 'existing-partner')
  for (const key of ['id', 'owner_id', 'gorezBusinessId', 'photos', 'latitude']) assert.equal(Object.hasOwn(result.business, key), false, key)
  assert.equal(result.business.public_profile.latitude, null, 'untrusted source latitude is not accepted as a venue point')
  assert.equal(result.business.public_profile.longitude, null)
})

test('actual application POST sends only schema-valid service fields and real photo/rights consent through a local fetch stub', async () => {
  const previousFetch = globalThis.fetch, calls = []
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/api/public/business-applications', 'no external requests are allowed')
    calls.push({ url, init })
    return { ok: true, json: async () => ({ photos: { requested: 1, saved: 1 } }) }
  }
  try {
    const h = harness({ preview: false }); readyExternal(h); checkConsents(h); await save(h)
    assert.equal(calls.length, 1)
    const { init } = calls[0]
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Authorization, 'Bearer test-only-token')
    assert.ok(init.body instanceof FormData)
    assert.equal(init.body.get('photoConsent'), 'true')
    assert.equal(init.body.get('gallery_0').name, 'owner-photo.png')
    const payload = JSON.parse(init.body.get('payload'))
    assert.equal(Object.hasOwn(payload.business,'location_confirmed'),false,'registration sends no redundant point-confirmation flag')
    assert.deepEqual(payload.services, [
      { name: 'Qualified service', price: '99', duration_min: null,currency:'EUR',description:'Само при посочените условия.',price_details:{kind:'from',unit:'посещение'} },
      { name: 'Zero-priced service', price: '0.00', duration_min: '30',currency:'EUR',description:'Published service context.',price_details:{} },
    ])
    assert.equal(businessApplicationSchema.safeParse(payload).success, true, 'actual projected payload passes the strict authoritative schema')
    assert.equal(payload.account.email, 'owner@example.com')
    assert.equal(payload.consent, true)
    assert.deepEqual(h.completed, [{ pending: true, photos: { requested: 1, saved: 1 } }])
  } finally { globalThis.fetch = previousFetch }
})

test('phone registration skips staff/calendar setup and posts actual imported prices without inventing duration or availability',async()=>{
 const previousFetch=globalThis.fetch,calls=[]
 globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/public/business-applications');calls.push(init);return{ok:true,json:async()=>({photos:{requested:1,saved:1}})}}
 try{
  const h=harness({preview:false});accept(h,candidate('Phone catalogue fixture',{},[{name:'Known price service',price:'25.00',duration_min:'',currency:'EUR',price_details:{kind:'from'},description:'Actual price conditions.'}]));addRequiredBusinessFields(h)
  h.next();chooseBookingMode(h,'phone');setBookingPhones(h,['0882 555 444','00359 883 555 444','+359 884 555 444'])
  addRequiredPhoto(h);assert.ok(h.field('service-0'));assert.equal(h.field('price-0').props.value,'25.00')
  assert.equal(h.control('DurationInput').props.required,false);assert.equal(h.control('SignupWeeklyHours').props.kind,'opening-hours');h.next();assert.ok(h.find(node=>node.props.className==='review-grid').length,'go directly from services to review');assert.equal(h.control('WeeklyScheduleFields'),undefined);assert.equal(h.control('OpeningHoursEditor'),undefined)
  checkConsents(h);await save(h);assert.equal(calls.length,1);const payload=JSON.parse(calls[0].body.get('payload'));assert.equal(payload.business.booking_mode,'phone');assert.deepEqual(payload.staff,[]);assert.deepEqual(payload.schedule,[]);assert.equal(payload.services[0].price,'25.00');assert.equal(payload.services[0].duration_min,null);assert.deepEqual(payload.services[0].price_details,{kind:'from'});assert.equal(businessApplicationSchema.safeParse(payload).success,true)
  assert.equal(payload.business.phone,'+359881111111','contact phone remains independent')
  const expected=['+359882555444','+359883555444','+359884555444']
  assert.deepEqual(payload.business.booking_phones,expected)
  const review=h.find(node=>node.props.className==='signup-review-booking-phones')[0]
  assert.deepEqual(review.props.children.map(node=>node.props.children),expected)
 }finally{globalThis.fetch=previousFetch}
})

test('phone signup blocks missing and duplicate reservation numbers without replacing the contact phone',()=>{
  const h=harness({locale:'bg'})
  accept(h,candidate());addRequiredBusinessFields(h);h.next()
  chooseBookingMode(h,'phone');addRequiredPhoto(h)
  assert.deepEqual(h.control('BookingModeFields').props.bookingPhones.values,[''],'do not silently publish the separate contact phone as the booking number')
  h.next()
  assert.deepEqual(h.control('BookingModeFields').props.bookingPhones.issue,{problem:'primary',index:0})
  setBookingPhones(h,['0887 654 321','+359 887 654 321',''])
  h.next()
  assert.deepEqual(h.control('BookingModeFields').props.bookingPhones.issue,{problem:'duplicate',index:1})
  assert.equal(h.find(node=>node.props.className==='review-grid').length,0)
  assert.equal(h.find(node=>node.props.role==='alert').length,0,'the phone panel owns the inline error')
  setBookingPhones(h,['0887 654 321','',''])
  assert.equal(h.control('BookingModeFields').props.bookingPhones.issue,null)
  h.next()
  assert.equal(h.find(node=>node.props.className==='review-grid').length,1,'blank optional rows are not submitted')
  h.dispose()
})

test('phone draft survives a mode change but a different booking method does not send it',async()=>{
  const h=harness()
  accept(h,candidate());addRequiredBusinessFields(h);h.next()
  chooseBookingMode(h,'phone')
  const values=['883555444','881555444']
  setBookingPhones(h,values)
  chooseBookingMode(h,'external');chooseBookingMode(h,'phone')
  assert.deepEqual(h.control('BookingModeFields').props.bookingPhones.values,values)
  chooseBookingMode(h,'external');addRequiredPhoto(h);h.next();checkConsents(h);await save(h)
  assert.equal(h.completed.length,1)
  assert.equal(h.completed[0].business.booking_mode,'external')
  assert.equal(Object.hasOwn(h.completed[0].business,'booking_phones'),false)
  h.dispose()
})
