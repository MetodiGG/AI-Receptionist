'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { supabase } from '../lib/supabase'
import { Icon } from './icon'
import { getIndustryServiceTemplate } from '../lib/industry-templates.mjs'
import { BusinessLocationFields } from './business-location-fields'
import { WeeklyScheduleFields } from './weekly-schedule-fields'
import { DurationInput } from './duration-input'
import { PhotoPicker } from './photo-picker'
import { APPLICATION_PHOTO_BUDGET, mediaErrorText } from '../lib/business-media.mjs'
import { fitPhotoFilesToBudget } from '../lib/photo-selection'
import { businessAddress, businessLocationFields, findCity } from '../lib/business-location.mjs'
import { validDuration, scheduleProblem, scheduleRows, scheduleErrorText } from '../lib/business-schedule.mjs'
import { BookingModeFields } from './booking-mode-fields'
import { OpeningHoursEditor } from './opening-hours-editor'
import { safeBookingUrl,safeBookingPhone, emptyOpeningHours, openingHoursSchema } from '../lib/booking-mode.mjs'
import { businessPageSlug } from '../lib/business-slug.mjs'
import { CatalogueBusinessLookup } from './catalogue-business-lookup'
import { CatalogueImportReview } from './catalogue-import-review'
import { ServicePricingFields } from './service-pricing-fields'
import { ServiceNameInput } from './service-name-input'
import { applicationServiceSchema } from '../lib/service-pricing.mjs'
import { profileServicePrice } from '../lib/business-profile-ui.mjs'
import { emptyOnboardingService, hasServiceDraftEdits, selectCatalogueBusinessDraft, editOnboardingBusinessDraft, normalizeImportedServices, servicesForApplication } from '../lib/onboarding-catalogue-draft.mjs'
import { SOFIA_CITY_CODE } from '../lib/sofia-location-scope.mjs'
import { signupBookingPhoneDraft, signupBookingPhoneError, signupLocalPhone, signupPhone } from '../lib/signup-phone.mjs'
import '../app/business-signup-refresh.css'

const SignupWeeklyHours=dynamic(()=>import('./signup-weekly-hours').then(mod=>mod.SignupWeeklyHours),{loading:()=> <div className="signup-hours-loading" aria-hidden="true"/>})
const SignupServiceSuggestions=dynamic(()=>import('./signup-service-suggestions').then(mod=>mod.SignupServiceSuggestions))

const WEEK = {
  bg: [
    { weekday: 1, label: 'Понеделник', short: 'Пон' }, { weekday: 2, label: 'Вторник', short: 'Вто' },
    { weekday: 3, label: 'Сряда', short: 'Сря' }, { weekday: 4, label: 'Четвъртък', short: 'Чет' },
    { weekday: 5, label: 'Петък', short: 'Пет' }, { weekday: 6, label: 'Събота', short: 'Съб' },
    { weekday: 7, label: 'Неделя', short: 'Нед' },
  ],
  en: [
    { weekday: 1, label: 'Monday', short: 'Mon' }, { weekday: 2, label: 'Tuesday', short: 'Tue' },
    { weekday: 3, label: 'Wednesday', short: 'Wed' }, { weekday: 4, label: 'Thursday', short: 'Thu' },
    { weekday: 5, label: 'Friday', short: 'Fri' }, { weekday: 6, label: 'Saturday', short: 'Sat' },
    { weekday: 7, label: 'Sunday', short: 'Sun' },
  ],
}

function createInitialSchedule(locale, blank=false) {
  return WEEK[locale].map((day) => ({
  ...day,
    enabled: !blank&&day.weekday <= 5,
    open: blank?'':day.weekday <= 5 ? '09:00' : '10:00',
    close: blank?'':day.weekday <= 5 ? '18:00' : '14:00',
  breakEnabled: false, breakStart: '12:00', breakEnd: '13:00',
  }))
}

const STEPS = {
  bg: [['Бизнес', 'Основни данни'], ['Услуги', 'Какво предлагаш'], ['Екип', 'Кой работи'], ['График', 'Работно време'], ['Преглед', 'Потвърждение']],
  en: [['Business', 'Basic details'], ['Services', 'What you offer'], ['Team', 'Who works here'], ['Schedule', 'Working hours'], ['Review', 'Confirmation']],
}
const APPLICATION_STEPS = [0, 1, 4]
const APPLICATION_REGION_NOTE = {
  en: 'Business registration is currently available only in Sofia.',
  bg: 'Засега приемаме заявки само за бизнеси в София.',
}

export function BusinessSetup({ session, onComplete, locale, preview = false, application = false }) {
  const [businessPhotos,setBusinessPhotos]=useState([]),[photoConsent,setPhotoConsent]=useState(false)
  const [photosProcessing,setPhotosProcessing]=useState(0)
  const photoProcessing=active=>setPhotosProcessing(count=>Math.max(0,count+(active?1:-1)))
  const en = locale === 'en'
  const steps = STEPS[locale]
  const [step, setStep] = useState(0)
  const [businessDraft, setBusinessDraft] = useState({business:{ name: '', slug: '', phone: '', contact_email: session?.user?.email || '', address: '', timezone: 'Europe/Sofia', industry: 'other', city_ekatte: application?SOFIA_CITY_CODE:'', neighborhood: '', default_duration_min: '45', booking_slot_minutes: '15',website_url:'',booking_mode:'gorez',external_booking_url:'',external_booking_consent:false,opening_hours:emptyOpeningHours(),public_profile:{description:{bg:'',en:''},payments:[],brands:[],latitude:null,longitude:null},booking_terms:'' },importedFields:{}})
  const business=businessDraft.business
  const setBusiness=update=>setBusinessDraft(current=>({...current,business:typeof update==='function'?update(current.business):update}))
  const external=business.booking_mode==='external',phoneOnly=business.booking_mode==='phone',offsite=external||phoneOnly
  const [bookingPhoneValues,setBookingPhoneValues]=useState([''])
  const bookingPhoneDraft=application&&phoneOnly?signupBookingPhoneDraft(bookingPhoneValues):null
  const bookingPhoneError=signupBookingPhoneError(bookingPhoneDraft,locale)
  const applyBooking=patch=>setBusiness(current=>({...current,...('mode'in patch?{booking_mode:patch.mode}:{}),...('url'in patch?{external_booking_url:patch.url}:{}),...('consent'in patch?{external_booking_consent:patch.consent}:{})}))
  const [services, setServices] = useState(()=>[emptyOnboardingService()])
  const [catalogueImport,setCatalogueImport]=useState(null),[catalogueLoaded,setCatalogueLoaded]=useState(null)
  const [staff, setStaff] = useState([{ name: '' }])
  const [schedule, setSchedule] = useState(() => createInitialSchedule(locale,application))
  const [closedScheduleDays,setClosedScheduleDays]=useState([]),[closedOpeningDays,setClosedOpeningDays]=useState([])
  const [hoursPending,setHoursPending]=useState(false)
  const [error, setError] = useState('')
  const bookingPhoneIssue=bookingPhoneError&&error===bookingPhoneError?bookingPhoneDraft:null
  const [saving, setSaving] = useState(false)
  const pageNonce = useRef(null)
  const [accountMode,setAccountMode]=useState(session?.user?.email?'current':'new')
  const [accountEmail,setAccountEmail]=useState(''),[password,setPassword]=useState(''),[consent,setConsent]=useState(false),[company,setCompany]=useState('')
  const accountEmailEdited=useRef(false)
  const signedInEmail=session?.user?.email||''
  const currentAccount=Boolean(signedInEmail)&&accountMode==='current'
  const loginEmail=currentAccount?signedInEmail:accountEmail
  const lock=useRef(false)
  const heading=useRef(null), moveFocus=useRef(false)
  const teamFields=useRef(null), scheduleFields=useRef(null)
  const visibleSteps=application?APPLICATION_STEPS:phoneOnly?[0,1,4]:[0,1,2,3,4]
  const displayStep=visibleSteps.indexOf(step)+1
  function goToStep(index) {
    moveFocus.current=application&&step!==index
    if(application&&index!==1)setHoursPending(false)
    setStep(index)
  }
  useEffect(()=>{
    if(moveFocus.current){moveFocus.current=false;heading.current?.focus()}
  },[step])
  useEffect(()=>{if(signedInEmail)setBusiness(current=>({...current,contact_email:current.contact_email||signedInEmail}))},[signedInEmail])
  // The new owner's credentials are an independent draft. Token refreshes and
  // later contact edits must never replace an email or password they typed.
  useEffect(()=>{if(!accountEmailEdited.current)setAccountEmail(business.contact_email!==signedInEmail?business.contact_email:'')},[business.contact_email,signedInEmail])

  function chooseAccount(mode) { setAccountMode(mode);setError('') }

  const stepContent = en ? [
    ['Your business', ''],
    ['Services and prices', ''],
    ['Your team', ''],
    ['Working hours', ''],
    ['Review and send', application ? 'Check what you’ll send for approval.' : 'Public booking starts after GoRez approval.'],
  ] : [
    ['Твоят бизнес', ''],
    ['Услуги и цени', ''],
    ['Твоят екип', ''],
    ['Работно време', ''],
    [application?'Преглед на заявката':'Преглед и изпращане', application ? 'Провери какво ще изпратиш за одобрение.' : 'Публичното записване започва след одобрение от GoRez.'],
  ]

  useEffect(() => {
    setError('')
    setSchedule((current) => current.map((day) => ({ ...day, ...WEEK[locale].find((item) => item.weekday === day.weekday) })))
  }, [locale])

  function updateBusiness(field, value) {
    if(error==='BUSINESS_CONTACT_IN_USE'&&(field==='phone'||field==='contact_email'))setError('')
    if (field === 'name' && !pageNonce.current) pageNonce.current = crypto.randomUUID().replace(/-/g, '').slice(0,12)
    if (field === 'default_duration_min') setServices((current) => current.map((service) => service.name.trim() ? service : { ...service, duration_min: value }))
    setBusinessDraft(current=>editOnboardingBusinessDraft(current,{[field]:value,...(field==='name'?{slug:businessPageSlug(value, pageNonce.current)}:{})}))
  }

  function updateList(setter, index, field, value) {
    setter((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row))
  }
  function updateService(index, patch) { setServices(current => current.map((row, position) => position === index ? { ...row, ...patch } : row)) }
  function addSignupService(name) {
    setServices(current=>{
      const free=current.findIndex(row=>!row.name.trim())
      if (free!==-1) return current.map((row,i)=>i===free?{...row,name}:row)
      return current.length<40?[...current,{...emptyOnboardingService(),name}]:current
    })
  }

  function applyCatalogueDraft(draft,indexes) {
    if(application&&(draft.business.city_ekatte??draft.business.cityCode)!==SOFIA_CITY_CODE){setError(APPLICATION_REGION_NOTE[en?'en':'bg']);return}
    const imported=normalizeImportedServices(draft.services,indexes)
    if(!imported.length||imported.length>40){setError(en?'Choose from 1 to 40 services.':'Избери между 1 и 40 услуги.');return}
    if(!pageNonce.current)pageNonce.current=crypto.randomUUID().replace(/-/g,'').slice(0,12)
    const nonce=pageNonce.current
    setBusinessDraft(current=>{
      const next=selectCatalogueBusinessDraft(current,draft.business)
      return {...next,business:{...next.business,slug:businessPageSlug(next.business.name,nonce)}}
    })
    setServices(imported);setCatalogueLoaded({name:draft.business.name,count:imported.length});setCatalogueImport(null);setError('')
  }
  function loadCatalogueDraft(draft) {
    if(application&&(draft.business.city_ekatte??draft.business.cityCode)!==SOFIA_CITY_CODE){setError(APPLICATION_REGION_NOTE[en?'en':'bg']);return}
    if(hasServiceDraftEdits(services)||draft.services.length>40)setCatalogueImport(draft)
    else applyCatalogueDraft(draft)
  }

  function renewPageAddress() {
    const nonce = crypto.randomUUID().replace(/-/g, '').slice(0,12)
    pageNonce.current = nonce
    setBusiness(current => ({ ...current, slug: businessPageSlug(current.name, nonce) }))
  }

  function removeListRow(setter, index) {
    setter((current) => current.filter((_, rowIndex) => rowIndex !== index))
  }

  function validateCurrentStep(currentStep = step) {
    const bookingStep=application?1:0
    if(currentStep===bookingStep&&external&&(!safeBookingUrl(business.external_booking_url)||!business.external_booking_consent))return en?'Enter a secure direct booking URL and give permission to redirect clients.':'Въведи сигурен директен линк за резервации и разреши пренасочването.'
    if(currentStep===bookingStep&&phoneOnly) {
      if(application&&bookingPhoneError)return bookingPhoneError
      if(!application&&!safeBookingPhone(business.phone))return en?'Add a valid phone number for phone bookings.':'Добави валиден телефонен номер за резервациите.'
    }
    if(currentStep===bookingStep&&application&&external&&safeBookingUrl(business.website_url)&&safeBookingUrl(business.website_url)===safeBookingUrl(business.external_booking_url))return en?'Use the direct booking page, not your general website address.':'Посочи директната страница за резервации, не адреса на началната страница.'
    if(currentStep===0&&business.website_url&&!safeBookingUrl(business.website_url))return en?'Enter a valid HTTPS website.':'Въведи валиден HTTPS сайт.'
    if(currentStep===1&&(!services.length||services.length>40||services.some(s=>s.name.trim().length<2||s.name.trim().length>120)))return en?'Use 1–40 services with names of 2–120 characters.':'Добави от 1 до 40 услуги с имена между 2 и 120 знака.'
    if(currentStep===1&&servicesForApplication(services).some(service=>!applicationServiceSchema.safeParse(service).success))return en?'Enter valid amounts, currency and any price range.':'Въведи валидни суми, валута и ценови диапазон.'
    if(currentStep===bookingStep&&!businessPhotos.length)return en?'Add at least one photo of your business to continue.':'Добави поне една снимка на бизнеса, за да продължиш.'
    if(currentStep===1&&offsite)return ''
    if(currentStep===2&&offsite)return staff.some(p=>!p.name.trim())?(en?'Enter team names or remove optional empty rows.':'Въведи имената или премахни празните редове за екип.') : ''
    if(currentStep===3&&application&&hoursPending)return en?'Finish choosing the start and end times for the day you are editing.':'Довърши началния и крайния час на деня, който редактираш.'
    if(currentStep===3&&offsite)return openingHoursSchema.safeParse(business.opening_hours).success?'':(en?'Check all seven days and non-overlapping opening periods.':'Провери седемте дни и неприпокриващите се периоди.')
    if (currentStep === 0 && (business.name.trim().length<2||business.name.trim().length>120)) return en ? 'Use a business name of 2–120 characters.' : 'Името на бизнеса трябва да е между 2 и 120 знака.'
    if (currentStep === 0 && application && business.city_ekatte!==SOFIA_CITY_CODE) return APPLICATION_REGION_NOTE[en?'en':'bg']
    if (currentStep === 0 && !findCity(business.city_ekatte)) return en ? 'Choose your business city from the list.' : 'Избери града на бизнеса от списъка.'
    if (currentStep === 0 && !business.neighborhood.trim()) return en ? 'Choose or enter the neighbourhood of your business.' : 'Избери или въведи квартала на бизнеса.'
    if (currentStep === 0 && !offsite && !validDuration(business.default_duration_min)) return en ? 'Enter a whole number of minutes from 5 to 1440.' : 'Въведи цял брой минути от 5 до 1440.'
    if((application||offsite)&&currentStep===0&&(!(application?signupPhone(business.phone):/^[+()\d .-]{7,32}$/.test(business.phone))||!/^\S+@\S+\.\S+$/.test(business.contact_email)||business.address.trim().length<2))return en?'Add a valid phone, booking email and street address.':'Добави валиден телефон, имейл за резервации и адрес.'
    if(currentStep===0&&business.address.trim().length<2)return en?'Enter the street and number of your business.':'Въведи улицата и номера на бизнеса.'
    if (currentStep === 1 && services.length>40) return en ? 'Keep up to 40 services in this application.' : 'Остави до 40 услуги в заявката.'
    if (currentStep === 1 && services.some((service) => service.price === '' || service.price == null || !validDuration(service.duration_min))) return en ? 'Add the missing amounts or durations (5–1440 minutes).' : 'Попълни липсващите суми или продължителности (5–1440 минути).'
    if (currentStep === 2 && (!staff.length || staff.some((person) => !person.name.trim()))) return en ? 'Enter a name for every team member.' : 'Въведи име за всеки член на екипа.'
    if (currentStep === 3) {
      const enabled = schedule.filter((day) => day.enabled)
      if (!enabled.length) return en ? 'Choose at least one working day.' : 'Избери поне един работен ден.'
      const problem = scheduleProblem(schedule)
      if (problem) return scheduleErrorText(problem, locale)
    }
    return ''
  }

  function next() {
    if(photosProcessing)return
    const checks=application&&step===1?[1,2,3]:[step]
    for(const index of checks) {
      const validationError=validateCurrentStep(index)
      if(validationError){
        if(index===2&&teamFields.current)teamFields.current.open=true
        if(index===3&&scheduleFields.current){if(application)scheduleFields.current.focus({preventScroll:true});else scheduleFields.current.open=true}
        setError(validationError);return
      }
    }
    setError('')
    goToStep(visibleSteps[displayStep]??step)
  }

  function reportContactConflict() {
    setError('BUSINESS_CONTACT_IN_USE')
    goToStep(0)
  }

  async function save() {
    if(lock.current||photosProcessing)return
    for (let index = 0; index < 4; index++) {
      const problem = validateCurrentStep(index)
      if (problem) { setError(problem); goToStep(application&&index>0?1:index); return }
    }
    if(application&&(!consent||!/^\S+@\S+\.\S+$/.test(loginEmail)||(!currentAccount&&password.length<10))){setError(currentAccount?(en?'Enter a valid login email and accept the terms.':'Въведи валиден имейл за вход и приеми условията.'):(en?'Enter a valid login email, a password of at least 10 characters and accept the terms.':'Въведи валиден имейл за вход, парола с поне 10 знака и приеми условията.'));return}
    let selectedPhotos=[...businessPhotos.map((file,index)=>({key:`gallery_${index}`,file})),...staff.map((person,index)=>({key:`staff_${index}`,file:person.photo})).filter(row=>row.file)]
    if(selectedPhotos.length&&!photoConsent){setError(en?'Confirm you have permission to publish the photos.':'Потвърди, че имаш право да публикуваш снимките.');return}
    setError('');lock.current=true
    setSaving(true)
    let createdBusinessId = null
    try {
      const fitted=await fitPhotoFilesToBudget(selectedPhotos.map(row=>row.file),APPLICATION_PHOTO_BUDGET)
      selectedPhotos=selectedPhotos.map((row,index)=>({...row,file:fitted[index]}))
      const applicationBusiness=application?{...business,phone:signupPhone(business.phone),...(phoneOnly?{booking_phones:bookingPhoneDraft.numbers}:{})}:business
      if (preview) { setPassword('');onComplete({ business:applicationBusiness, services:servicesForApplication(services), staff, schedule }); return }
      if(application||offsite) {
        const payload=JSON.stringify({business:offsite?Object.fromEntries(Object.entries(applicationBusiness).filter(([key])=>!['default_duration_min','booking_slot_minutes'].includes(key))):applicationBusiness,services:servicesForApplication(services),staff:staff.map(({name,bio})=>({name,...(bio?{bio}:{})})),schedule:offsite?[]:schedule.map(({weekday,enabled,open,close,breakEnabled,breakStart,breakEnd})=>({weekday,enabled,open,close,breakEnabled,breakStart,breakEnd})),account:{email:loginEmail,password:currentAccount?'':password},consent:application?consent:true,company,locale})
        let body=payload
        if(selectedPhotos.length){body=new FormData();body.append('payload',payload);body.append('photoConsent','true');selectedPhotos.forEach(row=>body.append(row.key,row.file))}
        const response=await fetch('/api/public/business-applications',{method:'POST',headers:{...(!selectedPhotos.length?{'Content-Type':'application/json'}:{}),...(currentAccount&&session?.access_token?{Authorization:`Bearer ${session.access_token}`}:{})},body})
        if(!response.ok) {
          const code=(await response.json().catch(()=>null))?.error?.code
          if(code==='REGISTRATION_SOFIA_ONLY'){setError(APPLICATION_REGION_NOTE[en?'en':'bg']);goToStep(0);return}
          if(code==='BUSINESS_PHOTO_REQUIRED'){setError(en?'Add at least one photo of your business.':'Добави поне една снимка на бизнеса.');goToStep(application?1:0);return}
          if(code==='BUSINESS_CONTACT_IN_USE'){reportContactConflict();return}
          if(code==='ADDRESS_IN_USE'){renewPageAddress();setError(en?'We refreshed your page link. Press Send for approval again.':'Обновихме линка на страницата ти. Натисни отново „Изпрати за одобрение“.');return}
          const messages={SIGN_IN_REQUIRED:en?'Use a new email and a password of at least 10 characters, or sign in to your existing account first.':'Използвай нов имейл и парола с поне 10 знака, или първо влез в съществуващия си профил.',RATE_LIMITED:en?'Too many attempts. Please try later.':'Твърде много опити. Опитай по-късно.',VALIDATION_ERROR:en?'Check the business and service details. Names must have at least 2 characters.':'Провери данните за бизнеса и услугите. Имената трябва да са поне 2 знака.'}
          setError(messages[code]||(['INVALID_IMAGE','IMAGE_TOO_LARGE'].includes(code)?mediaErrorText(code,locale):(en?'We could not accept the application. Try again later.':'Не успяхме да приемем заявката. Опитай отново по-късно.')));return
        }
        const result=await response.json()
        setPassword('');onComplete({pending:true,photos:result.photos});return
      }
      const { data: createdBusiness, error: businessError } = await supabase.from('businesses').insert({
        owner_id: session.user.id,
        name: business.name.trim(),
        slug: business.slug.trim(),
        phone: business.phone.trim() || null,
        contact_email: business.contact_email.trim() || null,
        address: business.address.trim() || null,
        timezone: business.timezone,
        industry: business.industry,
        website_url:business.website_url||null,public_profile:business.public_profile,booking_terms:business.booking_terms||null,
        ...businessLocationFields(business.city_ekatte, business.neighborhood),
        default_duration_min: Number(business.default_duration_min),
        booking_slot_minutes: Number(business.booking_slot_minutes),
        languages: ['bg', 'en'],
        notification_locale: locale,
      }).select().single()
      if (businessError) throw businessError
      createdBusinessId = createdBusiness.id

      const { data: createdServices, error: servicesError } = await supabase.from('services').insert(services.map((service) => ({
        business_id: createdBusinessId,
        name: service.name.trim(),
        price: Number(service.price),
        currency: service.currency || 'EUR',
        description: service.description || '', price_details: service.price_details || {},
        duration_min: Number(service.duration_min),
      }))).select()
      if (servicesError) throw servicesError

      const staffToInsert=staff.map((person,index)=>({id:crypto.randomUUID(),business_id:createdBusinessId,name:person.name.trim(),sort_order:index}))
      const { data: createdStaff, error: staffError } = await supabase.from('staff').insert(staffToInsert).select()
      if (staffError) throw staffError

      const hours = createdStaff.flatMap((person) => scheduleRows(schedule).map((day) => ({
        business_id: createdBusinessId,
        staff_id: person.id,
        ...day,
      })))
      const { error: hoursError } = await supabase.from('working_hours').insert(hours)
      if (hoursError) throw hoursError

      let photoWarning=false
      if(selectedPhotos.length){
        const photos=[...businessPhotos.map(file=>({file,staffId:null})),...staff.map((person,index)=>({file:person.photo,staffId:staffToInsert[index].id})).filter(row=>row.file)]
        try{for(const row of photos){const headers={Authorization:`Bearer ${session.access_token}`};const current=await fetch(`/api/businesses/${createdBusinessId}/media`,{headers,cache:'no-store'});if(!current.ok)throw new Error();const latest=await current.json();const body=new FormData();body.append('file',row.file);body.append('consent','true');body.append('revision',String(latest.business.content_revision));if(row.staffId)body.append('staffId',row.staffId);const response=await fetch(`/api/businesses/${createdBusinessId}/media`,{method:'POST',headers,body});if(!response.ok)throw new Error()}}catch{photoWarning=true}
      }
      // Only the stored business ID is sent. The server resolves its address
      // after responding; a provider outage cannot undo the completed setup.
      try{void fetch(`/api/businesses/${createdBusinessId}/location`,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:'{}',keepalive:true}).catch(()=>{})}catch{ /* A failed dispatch never rolls back a completed setup. */ }
      onComplete({ business: createdBusiness, services: createdServices, staff: createdStaff, schedule, photoWarning })
    } catch (saveError) {
      if(['IMAGE_PROCESSING_FAILED','SOURCE_IMAGE_TOO_LARGE','INVALID_IMAGE','HEIC_UNSUPPORTED'].includes(saveError.message)){setError(mediaErrorText(saveError.message,locale));return}
      if (createdBusinessId) await supabase.from('businesses').delete().eq('id', createdBusinessId)
      if(saveError.code==='BZ409'&&saveError.message==='BUSINESS_CONTACT_IN_USE'){reportContactConflict();return}
      const duplicateSlug = saveError.code === '23505'
      if (duplicateSlug) renewPageAddress()
      setError(duplicateSlug
        ? (en ? 'We refreshed your page link. Press Complete setup again.' : 'Обновихме линка на страницата ти. Натисни отново „Завърши настройката“.')
        : `${en ? 'We could not save the setup' : 'Не успяхме да запазим настройките'}: ${saveError.message}`)
    } finally {
      setSaving(false);lock.current=false
    }
  }

  const photoPicker=<div className="field full business-signup-photo"><PhotoPicker files={businessPhotos} onChange={setBusinessPhotos} locale={locale} disabled={saving} onProcessing={photoProcessing} required label={en?'Business photos *':'Снимки на бизнеса *'}/></div>
  const bookingFields=<BookingModeFields presentation={application?'cards':'classic'} mode={business.booking_mode} url={business.external_booking_url} consent={business.external_booking_consent} locale={locale}
    bookingPhones={application?{values:bookingPhoneValues,issue:bookingPhoneIssue,disabled:saving,onChange:nextValues=>{
      setBookingPhoneValues(nextValues)
      if(bookingPhoneIssue)setError('')
    }}:undefined}
    onChange={patch=>{
      applyBooking(patch)
      if(application&&'mode'in patch&&patch.mode!==business.booking_mode){setHoursPending(false);if(bookingPhoneIssue)setError('')}
      if(['external','phone'].includes(patch.mode)){
        if(staff.length===1&&!staff[0].name.trim())setStaff([])
        setServices(current=>current.map(service=>service.name.trim()?service:{...service,price:'',duration_min:''}))
      }else if(application&&patch.mode==='gorez'&&!staff.length)setStaff([{name:''}])
    }}/>
  const websiteField=<label className="field full">
    <span>{en?'Business website (optional)':'Уебсайт на бизнеса (по желание)'}</span>
    <input type="url" className="text-input" autoComplete="url" maxLength={2048} placeholder="https://" value={business.website_url} onChange={e=>updateBusiness('website_url',e.target.value)}/>
  </label>
  const progress=<aside className="steps-card" aria-label={en ? 'Setup steps' : 'Стъпки за настройка'}>
        {visibleSteps.map((index,position) => (
          <button type="button" disabled={index>step||saving||photosProcessing>0} aria-current={index===step?'step':undefined} onClick={()=>{setError('');goToStep(index)}} className={`step-item ${index === step ? 'active' : ''} ${index < step ? 'done' : ''}`} key={index}>
            <span className="step-number">{index < step ? <Icon name="check" /> : position+1}</span>
            <span className="step-label">{steps[index][0]}</span>
          </button>
        ))}
      </aside>
  const Heading=application?'h2':'h3'
  const publicStepContent=step===0
    ? [en?'Business details':'Данни за бизнеса',en?'How customers will find and reach you.':'Данните, по които клиентите ще те намират.']
    : step===1
      ? [en?'Services and bookings':'Услуги и резервации',en?'Choose how customers book and when you work.':'Избери как клиентите да се записват и кога работиш.']
      : stepContent[step]
  const serviceEditor=step===1&&<div className={application?'signup-service-panel':undefined}>
    {application&&<SignupServiceSuggestions locale={locale} disabled={saving||(services.length>=40&&services.every(row=>row.name.trim()))} existingNames={services.map(row=>row.name)} onAdd={addSignupService}/>}
    {catalogueLoaded?<p className="catalogue-loaded" role="status"><Icon name="check"/>{en?`${catalogueLoaded.count} services loaded from ${catalogueLoaded.name}.`:`Заредени ${catalogueLoaded.count} услуги от ${catalogueLoaded.name}.`}</p>:!application&&<details className="onboarding-extra onboarding-templates"><summary>{en?'Use a service template':'Използвай примерни услуги'}<Icon name="chevronDown"/></summary><button type="button" className="secondary-button" onClick={()=>{if(hasServiceDraftEdits(services))return;setServices(getIndustryServiceTemplate(business.industry,locale).map(service=>({...service,price:'',duration_min:''})))}} disabled={hasServiceDraftEdits(services)}>{en?'Load names only':'Зареди само имената'}</button></details>}
    {!application&&offsite&&<p className="onboarding-short-help">{en?'Unknown price or duration? Leave it blank.':'Неизвестна цена или време? Остави празно.'}</p>}
    <div className="repeat-list">
      {services.map((service,index)=>(
        <div className="repeat-row onboarding-service-row" key={index}>
          <div className="onboarding-service-name"><label className="compact-label" htmlFor={`service-${index}`}>{en?'Service':'Услуга'}</label>{application?<input id={`service-${index}`} className="compact-input" value={service.name} disabled={saving} maxLength={120} onChange={event=>updateList(setServices,index,'name',event.target.value)} placeholder={en?'Service name':'Име на услугата'}/>:<ServiceNameInput id={`service-${index}`} className="compact-input" value={service.name} industry={business.industry} locale={locale} disabled={saving} maxLength={120} onChange={name=>updateList(setServices,index,'name',name)} placeholder={en?'Haircut':'Подстригване'} autoFocus={index===0}/>}</div>
          <div><label className="compact-label" htmlFor={`price-${index}`}>{service.price_details?.kind==='from'?(en?'From':'От'):service.price_details?.kind==='range'?(en?'Minimum price':'Минимална цена'):(en?'Price':'Цена')} ({service.currency==='BGN'?'лв.':'€'})</label><input id={`price-${index}`} className="compact-input" type="number" min="0" max="999999.99" step="0.01" value={service.price} required={!offsite} onChange={event=>updateList(setServices,index,'price',event.target.value)} placeholder={application?'—':(en?'Price':'Цена')}/>{!application&&service.price!==''&&<small className="onboarding-price-label">{profileServicePrice(service,locale)}</small>}</div>
          <div><label className="compact-label" htmlFor={`duration-${index}`}>{application?(en?'Duration (min)':'Времетраене (мин)'):(en?'Minutes':'Минути')}</label><DurationInput id={`duration-${index}`} className="compact-input" value={service.duration_min} onChange={value=>updateList(setServices,index,'duration_min',value)} locale={locale} required={!offsite}/></div>
          <button className="icon-button" type="button" aria-label={en?'Remove service':'Премахни услугата'} onClick={()=>removeListRow(setServices,index)} disabled={services.length===1}><Icon name="trash"/></button>
          {application&&service.price_details?.kind==='range'&&<label className="signup-price-maximum">{en?'Maximum price':'Максимална цена'} ({service.currency==='BGN'?'лв.':'€'})<input className="compact-input" type="number" min="0" max="999999.99" step="0.01" value={service.price_details.maximum??''} onChange={event=>updateService(index,{price_details:{...service.price_details,maximum:event.target.value}})}/></label>}
          {(!application||service.description)&&<div className="onboarding-service-price-options">{!application&&<ServicePricingFields value={service} locale={locale} disabled={saving} onChange={patch=>updateService(index,patch)}/>}
            {service.description&&<details className="onboarding-service-conditions"><summary>{en?'Service details':'Условия за услугата'}</summary><textarea aria-label={`${en?'Service details':'Условия за услугата'} · ${service.name}`} maxLength={2000} value={service.description} onChange={event=>updateService(index,{description:event.target.value})}/></details>}
          </div>}
          {service.name.length>120&&<small className="catalogue-service-hint" role="alert">{en?'Shorten the name to 120 characters.':'Съкрати името до 120 знака.'}</small>}
        </div>
      ))}
    </div>
    {!application&&<button className="add-row-button" type="button" disabled={services.length>=40} onClick={()=>setServices(current=>current.length>=40?current:[...current,emptyOnboardingService()])}><Icon name="plus"/> {en?'Add service':'Добави услуга'} · {services.length}/40</button>}
  </div>
  const reviewMode=phoneOnly?(en?'By phone':'По телефон'):external?(en?'My booking page':'Моята страница'):(en?'Through GoRez':'През GoRez')
  const openingSummary=step===4&&WEEK[locale].flatMap(day=>{
    const {weekday,short}=day
    const entry=(offsite?business.opening_hours:schedule).find(row=>row.weekday===weekday)
    const periods=offsite?entry?.periods:entry?.enabled?(entry.breakEnabled?[{open:entry.open,close:entry.breakStart},{open:entry.breakEnd,close:entry.close}]:[entry]):[]
    const hours=periods?.length?periods.map(p=>`${p.open}–${p.close}`).join(', '):(offsite?closedOpeningDays:closedScheduleDays).includes(weekday)?(en?'Closed':'Почивен ден'):''
    return hours?[{weekday,short,hours}]:[]
  })
  const contactConflict=error==='BUSINESS_CONTACT_IN_USE'
  return (
    <div className={`setup-layout compact-business-setup${application?' signup-flow':''}`}>
      {!application&&progress}

      <section className="wizard-card">
        <header className="wizard-head">
          <small>{en ? 'Step' : 'Стъпка'} {displayStep} {en ? 'of' : 'от'} {visibleSteps.length}</small>
          {application&&progress}
          <Heading ref={heading} tabIndex={application?-1:undefined}>{application?publicStepContent[0]:offsite&&step===3?(en?'Opening hours for customers':'Работно време за клиентите'):stepContent[step][0]}</Heading>
          {(application?publicStepContent[1]:stepContent[step][1])&&<p>{application?publicStepContent[1]:stepContent[step][1]}</p>}
        </header>
        <div className="wizard-body">
          {step === 0 && (
            <div className="form-grid">
              <CatalogueBusinessLookup value={business.name} onChange={value=>updateBusiness('name',value)} cityCode={business.city_ekatte} locale={locale} onSelect={loadCatalogueDraft} loadedName={catalogueLoaded?.name} disabled={saving} autoFocus={!application}/>
              {catalogueLoaded&&<p className="catalogue-loaded full" role="status"><Icon name="check"/>{en?`${catalogueLoaded.count} services loaded.`:`Заредени ${catalogueLoaded.count} услуги.`}</p>}
              {contactConflict&&<p className="form-message full" id="business-contact-conflict" role="alert">{en?'A business already uses this phone number or contact email. Check both or contact GoRez if this is your business.':'Телефонът или контактният имейл вече се използва. Провери и двете или се свържи с GoRez, ако бизнесът е твой.'}</p>}
              <div className="field"><label htmlFor="business-phone">{en ? 'Phone' : 'Телефон'}{application?' *':''}</label>{application?<div className="signup-phone"><span id="signup-phone-prefix">+359</span><input id="business-phone" className="text-input" aria-describedby={contactConflict?'signup-phone-prefix business-contact-conflict':'signup-phone-prefix'} autoComplete="tel-national" inputMode="tel" value={signupLocalPhone(business.phone)} onChange={event=>{const digits=signupLocalPhone(event.target.value);updateBusiness('phone',digits?'+359'+digits:'')}} placeholder="88 123 4567" maxLength={28} type="tel"/></div>:<input id="business-phone" className="text-input" aria-describedby={contactConflict?'business-contact-conflict':undefined} value={business.phone} onChange={event=>updateBusiness('phone',event.target.value)} placeholder="+359 88 123 4567" type="tel"/>}</div>
              <div className="field"><label htmlFor="business-email">{en ? 'Booking email' : 'Имейл за резервации'}{application?' *':''}</label><input id="business-email" className="text-input" aria-describedby={contactConflict?'business-contact-conflict':undefined} value={business.contact_email} onChange={(event) => updateBusiness('contact_email', event.target.value)} placeholder="office@business.com" type="email" /></div>
              <div className="field"><label htmlFor="business-industry">{en ? 'Business type' : 'Тип бизнес'}</label><select id="business-industry" className="select-input" value={business.industry} onChange={(event) => updateBusiness('industry', event.target.value)}><option value="beauty">{en ? 'Beauty & salons' : 'Красота и салони'}</option><option value="auto">{en ? 'Auto services & repair shops' : 'Авто услуги и сервизи'}</option><option value="fitness">{en ? 'Sports' : 'Спорт'}</option><option value="education">{en ? 'Education' : 'Обучение'}</option><option value="consulting">{en ? 'Consulting' : 'Консултации'}</option><option value="home_services">{en ? 'Home services' : 'Услуги на адрес'}</option><option value="pets">{en ? 'Pet services' : 'Домашни любимци'}</option><option value="health">{en ? 'Health services' : 'Здравни услуги'}</option><option value="other">{en ? 'Other appointment business' : 'Друг бизнес с часове'}</option></select></div>
              {!application&&<div className="field"><label htmlFor="business-timezone">{en ? 'Time zone' : 'Часова зона'}</label><select id="business-timezone" className="select-input" value={business.timezone} onChange={(event) => updateBusiness('timezone', event.target.value)}><option value="Europe/Sofia">{en ? 'Sofia' : 'София'} (GMT+2/+3)</option><option value="Europe/London">{en ? 'London' : 'Лондон'}</option><option value="Europe/Berlin">{en ? 'Berlin' : 'Берлин'}</option></select></div>}
              <div className="field full"><BusinessLocationFields required neighborhoodRequired cityCode={business.city_ekatte} fixedCityCode={application?SOFIA_CITY_CODE:''} neighborhood={business.neighborhood} onChange={patch=>setBusinessDraft(current=>editOnboardingBusinessDraft(current,patch))} locale={locale} /></div>
              <div className="field full"><label htmlFor="business-address">{en ? 'Street and number' : 'Улица и номер'} *</label><input id="business-address" className="text-input" required minLength={2} maxLength={250} autoComplete="street-address" value={business.address} onChange={(event) => updateBusiness('address', event.target.value)} placeholder={en ? 'e.g. Pirin 42' : 'напр. Пирин 42'} /></div>
              {!application&&photoPicker}
              {!application&&bookingFields}
              <details className="onboarding-extra full"><summary>{en?'Additional settings':'Допълнителни настройки'}<Icon name="chevronDown"/></summary><div className="onboarding-extra-fields">
              {!application&&websiteField}
              {!offsite&&<div className="field full duration-setup"><label htmlFor="usual-duration">{en?'Default duration (min)':'Продължителност по подразбиране (мин)'}</label><DurationInput id="usual-duration" className="text-input" value={business.default_duration_min} onChange={value=>updateBusiness('default_duration_min',value)} locale={locale} required/></div>}
              <fieldset className="field full"><legend>{en?'Payment methods (optional)':'Начини на плащане (по желание)'}</legend>{[['cash',en?'Cash':'В брой'],['card',en?'Card':'Карта'],['bank',en?'Bank transfer':'Банков превод']].map(([key,label])=><label key={key}><input type="checkbox" checked={business.public_profile.payments.includes(key)} onChange={e=>updateBusiness('public_profile',{...business.public_profile,payments:e.target.checked?[...business.public_profile.payments,key]:business.public_profile.payments.filter(p=>p!==key)})}/>{label}</label>)}</fieldset>
              <label className="field full">{en?'Booking policies (optional)':'Условия за резервации (по желание)'}<textarea maxLength={5000} value={business.booking_terms} onChange={e=>updateBusiness('booking_terms',e.target.value)}/></label>
              </div></details>
            </div>
          )}

          {step===1&&(application?<div className="signup-service-step">
            {bookingFields}
            <div className="signup-step-workspace">
              <section className="signup-hours-panel" ref={scheduleFields} tabIndex={-1} aria-labelledby="signup-hours-title">
                <h3 id="signup-hours-title"><Icon name="clock"/>{en?(offsite?'Opening hours':'Working hours'):'Работно време'}</h3>
                <SignupWeeklyHours key={offsite?'offsite':'gorez'} value={offsite?business.opening_hours:schedule} onChange={offsite?value=>updateBusiness('opening_hours',value):setSchedule} locale={locale} disabled={saving}
                  kind={offsite?'opening-hours':'schedule'} closedDays={offsite?closedOpeningDays:closedScheduleDays}
                  onClosedDaysChange={offsite?setClosedOpeningDays:setClosedScheduleDays} onPendingChange={setHoursPending}/>
              </section>
              {serviceEditor}
            </div>
            {photoPicker}
          </div>:serviceEditor)}

          {(step === 2 || application&&step===1) && (
            <details className="signup-optional-section" ref={teamFields} open={!offsite||!application}>
              <summary>{offsite?(en?'Team (optional)':'Екип (по желание)'):(en?'Team':'Екип')} <Icon name="chevronDown"/></summary>
              <div className="repeat-list">
                {staff.map((person, index) => (
                  <div className="repeat-row staff-row" key={index}>
                    <div><label className="compact-label" htmlFor={`staff-${index}`}>{en ? 'Name' : 'Име'}</label><input id={`staff-${index}`} className="compact-input" value={person.name} onChange={(event) => updateList(setStaff, index, 'name', event.target.value)} placeholder={index === 0 ? (en ? 'Your name' : 'Твоето име') : (en ? 'Team member name' : 'Име на служител')} autoFocus={!application&&index === 0} /></div>
                    <PhotoPicker files={person.photo?[person.photo]:[]} onChange={files=>updateList(setStaff,index,'photo',files[0]||null)} single locale={locale} disabled={saving} onProcessing={photoProcessing} label={en?'Team photo (optional)':'Снимка на специалиста (по желание)'}/>
                    <label>{en?'Bio (optional)':'Представяне (по желание)'}<textarea maxLength={2000} value={person.bio||''} onChange={e=>updateList(setStaff,index,'bio',e.target.value)}/></label>
                    <button className="icon-button" type="button" aria-label={en ? 'Remove team member' : 'Премахни служителя'} onClick={() => removeListRow(setStaff, index)} disabled={(!offsite&&staff.length === 1)||photosProcessing>0||saving}><Icon name="trash" /></button>
                  </div>
                ))}
              </div>
              <button className="add-row-button" type="button" disabled={saving||photosProcessing>0} onClick={() => setStaff((current) => [...current, { name: '' }])}><Icon name="plus" /> {en ? 'Add team member' : 'Добави човек'}</button>
            </details>
          )}

          {!application&&step===3 && <details className="signup-optional-section" ref={scheduleFields} open>
            <summary>{offsite?(en?'Opening hours (optional)':'Работно време (по желание)'):(en?'Working schedule':'Работен график')} <Icon name="chevronDown"/></summary>
            {offsite?<OpeningHoursEditor value={business.opening_hours} onChange={value=>updateBusiness('opening_hours',value)} locale={locale} disabled={saving}/>:<WeeklyScheduleFields days={schedule} onChange={setSchedule} locale={locale} disabled={saving}/>}
          </details>}

          {step === 4 && (
            <div className="review-grid">
              {application?<section className="signup-review-summary full">
                <header><span className="signup-review-icon"><Icon name="store"/></span><div><h3>{business.name}</h3><p>{businessAddress({...business,...businessLocationFields(business.city_ekatte,business.neighborhood)},locale)}</p><small>{signupPhone(business.phone)} · {business.contact_email}</small></div>
                  <button type="button" className="signup-review-edit" onClick={()=>{setError('');goToStep(0)}} aria-label={en?'Edit business details':'Редактирай данните на бизнеса'}>{en?'Edit':'Редактирай'}</button>
                </header>
                <div className="signup-review-details"><div><h4>{en?'Booking method':'Начин на резервация'}</h4><strong>{reviewMode}</strong>
                  {external&&<div className="signup-review-link">{business.external_booking_url}</div>}
                  {phoneOnly&&<ul className="signup-review-booking-phones" aria-label={en?'Booking phone numbers':'Телефони за резервации'}>{bookingPhoneDraft?.numbers?.map(number=><li key={number}>{number}</li>)}</ul>}
                  {staff.some(person=>person.name.trim())&&<p>{staff.filter(person=>person.name.trim()).map(person=>person.name).join(', ')}</p>}
                </div><div><h4>{en?'Opening hours':'Работно време'}</h4>
                  {openingSummary.length?<ul className="signup-review-hours">{openingSummary.map(day=><li key={day.weekday}><strong>{day.short}</strong> {day.hours}</li>)}</ul>:<p>{en?'Not specified':'Не е посочено'}</p>}
                </div></div>
                <div className="signup-review-services">
                  <div><h4>{en?'Services':'Услуги'}</h4><button type="button" className="signup-review-edit" onClick={()=>{setError('');goToStep(1)}} aria-label={en?'Edit services and hours':'Редактирай услугите и часовете'}>{en?'Edit':'Редактирай'}</button></div>
                  <ul>{services.map((service,index)=><li key={index}><span>{service.name}</span><strong>{[service.price!==''&&service.price!=null?profileServicePrice(service,locale):'',service.duration_min!==''&&service.duration_min!=null?`${service.duration_min} ${en?'min':'мин.'}`:''].filter(Boolean).join(' · ')}</strong></li>)}</ul>
                </div>
              </section>:<>
              <div className="review-card full"><span className="review-icon"><Icon name="store" /></span><small>{en ? 'Business' : 'Бизнес'}</small><strong>{business.name}</strong><p>{businessAddress({ ...business, ...businessLocationFields(business.city_ekatte, business.neighborhood) }, locale)}{business.phone ? ` · ${business.phone}` : ''}</p></div>
              <div className="review-card"><span className="review-icon"><Icon name="briefcase" /></span><small>{en ? 'Services' : 'Услуги'}</small><strong>{services.length} {en ? (services.length === 1 ? 'service' : 'services') : (services.length === 1 ? 'услуга' : 'услуги')}</strong><p>{services.map((service) => `${service.name}${service.duration_min!==''&&service.duration_min!=null?` · ${service.duration_min} ${en ? 'min' : 'мин.'}`:''}`).join(', ')}</p></div>
              {(!phoneOnly||staff.length>0)&&<div className="review-card"><span className="review-icon"><Icon name="users" /></span><small>{en ? 'Team' : 'Екип'}</small><strong>{staff.length} {en ? (staff.length === 1 ? 'person' : 'people') : (staff.length === 1 ? 'човек' : 'души')}</strong><p>{staff.map((person) => person.name).join(', ')}</p></div>}
              <div className="review-card full"><span className="review-icon"><Icon name="clock" /></span><small>{phoneOnly?(en?'Booking method':'Начин на резервация'):(en?'Working hours':'Работно време')}</small>{offsite?<><strong>{phoneOnly?(en?'Booking by phone':'Резервации по телефон'):(en?'External booking system':'Външна система за резервации')}</strong><p>{phoneOnly?business.phone:business.external_booking_url}</p><p>{business.opening_hours.filter(d=>d.periods.length).map(d=>`${WEEK[locale][d.weekday-1].short} ${d.periods.map(p=>`${p.open}–${p.close}`).join(', ')}`).join(' · ')}</p></>:<><strong>{schedule.filter((day) => day.enabled).length} {en ? 'working days' : 'работни дни'}</strong><p>{schedule.filter((day) => day.enabled).map((day) => `${day.short} ${day.open}–${day.close}${day.breakEnabled ? ` (${en ? 'break' : 'почивка'} ${day.breakStart}–${day.breakEnd})` : ''}`).join(' · ')}</p></>}</div>
              </>}
              {(businessPhotos.length>0||staff.some(person=>person.photo))&&<label className="onboarding-consent full"><input type="checkbox" checked={photoConsent} onChange={event=>setPhotoConsent(event.target.checked)}/><span>{en?'I have permission to publish these photos and the consent of the people shown.':'Имам право да публикувам снимките и съгласието на хората на тях.'}</span></label>}
              {application&&<div className="onboarding-account signup-account-panel">
                <header><span className="signup-review-icon"><Icon name="users"/></span><div><h3>{currentAccount?(en?'Your account':'Твоят профил'):(en?'Create an account':'Създай профил')}</h3><p>{en?'Manage your business and track its statistics.':'Управлявай бизнеса си и следи статистиката му.'}</p></div></header>
                {signedInEmail&&<div className="signup-account-choices" role="group" aria-label={en?'Business owner account':'Профил на собственика'}>
                  <button id="setup-account-current" type="button" className="secondary-button" aria-pressed={currentAccount} disabled={saving} onClick={()=>chooseAccount('current')}>{en?'Current account':'Текущ профил'}</button>
                  <button id="setup-account-new" type="button" className="secondary-button" aria-pressed={!currentAccount} disabled={saving} onClick={()=>chooseAccount('new')}>{en?'Another email':'С друг имейл'}</button>
                </div>}
                <label htmlFor="setup-account-email">{en?'Login email':'Имейл за вход'} *<input id="setup-account-email" className="text-input" type="email" autoComplete="email" maxLength={180} value={loginEmail} readOnly={currentAccount} disabled={saving} aria-describedby={signedInEmail?'setup-account-help':undefined} onChange={event=>{accountEmailEdited.current=true;setAccountMode('new');setAccountEmail(event.target.value)}}/></label>
                {signedInEmail&&<small id="setup-account-help">{currentAccount?(en?'This business will use your signed-in account. Choose another email for a different owner.':'Бизнесът ще е към вписания профил. За друг собственик избери друг имейл.'):(en?'We will create a separate account. Your signed-in account stays unchanged.':'Ще създадем отделен профил. Вписаният профил остава непроменен.')}</small>}
                {!currentAccount&&<label htmlFor="setup-account-password">{en?'Password · at least 10 characters':'Парола · поне 10 знака'} *<input id="setup-account-password" className="text-input" type="password" autoComplete="new-password" minLength={10} maxLength={128} value={password} disabled={saving} onChange={event=>{setAccountMode('new');setPassword(event.target.value)}}/></label>}
                <label className="onboarding-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/><span>{en?'I accept the':'Приемам'} <Link href={`/terms?lang=${locale}`}>{en?'terms':'условията'}</Link> {en?'and have read the':'и съм прочел'} <Link href={`/privacy?lang=${locale}`}>{en?'privacy information':'информацията за поверителност'}</Link>.</span></label><div hidden aria-hidden="true"><input name="company" tabIndex={-1} autoComplete="off" value={company} onChange={event=>setCompany(event.target.value)}/></div>{!signedInEmail&&<Link href={`/login?lang=${locale}`}>{en?'Already have an account? Sign in first.':'Имаш акаунт? Първо влез в него.'}</Link>}
              </div>}
            </div>
          )}

          {error && !contactConflict && !(step===1&&bookingPhoneIssue) && <p className="form-message" role="alert" style={{ marginTop: 20 }}>{error}</p>}
        </div>
        <footer className="wizard-actions">
          <button className="secondary-button" type="button" onClick={() => { setError(''); goToStep(visibleSteps[displayStep-2]??0) }} hidden={application&&step===0} disabled={step === 0 || saving || photosProcessing>0}><Icon name="back" /> {en ? 'Back' : 'Назад'}</button>
          {step < steps.length - 1
            ? <button className="primary-button" type="button" onClick={next} disabled={photosProcessing>0}>{application&&step===1?(en?'Review application':'Към прегледа'):(en?'Continue':'Продължи')} <Icon name="arrow" /></button>
            : <button className="primary-button accent" type="button" onClick={save} disabled={saving||photosProcessing>0}>{saving ? <span className="button-spinner" /> : <Icon name="check" />}{saving ? (en ? 'Saving...' : 'Запазване...') : application ? (en?'Send for approval':'Изпрати за одобрение') : (en ? 'Complete setup' : 'Завърши настройката')}</button>}
        </footer>
      </section>
      {catalogueImport&&<CatalogueImportReview key={catalogueImport.business.id} draft={catalogueImport} locale={locale} replace={hasServiceDraftEdits(services)} onCancel={()=>setCatalogueImport(null)} onConfirm={indexes=>applyCatalogueDraft(catalogueImport,indexes)}/>}
    </div>
  )
}
