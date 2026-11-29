import test from 'node:test'
import assert from 'node:assert/strict'
import { signupDayView, applySignupDay, sameSignupDay, validateSignupDay } from '../lib/signup-weekly-hours.mjs'
import { scheduleProblem, scheduleRows } from '../lib/business-schedule.mjs'
import { openingHoursSchema, emptyOpeningHours } from '../lib/booking-mode.mjs'

const working=(...periods)=>({status:'open',periods:periods.map(([open,close])=>({open,close}))})
test('weekly signup safely distinguishes unfinished and reversed or overlapping periods',()=>{
  assert.equal(validateSignupDay(working(['',''])).reason,'incomplete')
  assert.equal(validateSignupDay(working(['19:11','07:07'])).reason,'order')
  assert.equal(validateSignupDay(working(['08:39','14:23'],['12:17','15:13'])).reason,'overlap')
  assert.deepEqual(validateSignupDay(working(['13:01','19:11'],['08:39','12:50'])).day,working(['08:39','12:50'],['13:01','19:11']))
})
test('weekly choices preserve minutes and existing split hours across the two separate payload types',()=>{
  const precise=working(['08:13','12:29'],['13:27','18:54'])
  const saved=applySignupDay({weekday:1,label:'Monday'},'schedule',precise)
  assert.equal(scheduleProblem([saved]),null)
  assert.deepEqual(scheduleRows([saved]),[{weekday:1,open_time:'08:13',close_time:'18:54',break_start:'12:29',break_end:'13:27'}])
  assert.ok(sameSignupDay(signupDayView(saved,'schedule'),precise))
  const offsite=emptyOpeningHours()
  offsite[0]=applySignupDay(offsite[0],'opening-hours',precise)
  assert.deepEqual(offsite[0],{weekday:1,periods:precise.periods})
  assert.equal(openingHoursSchema.safeParse(offsite).success,true)
  assert.notEqual(offsite[0].periods,precise.periods)
})
test('a marked closed day is not the same as an unset day for copy protection',()=>{
  const blank={weekday:6,periods:[]}
  assert.equal(signupDayView(blank,'opening-hours').status,'unset')
  assert.equal(signupDayView(blank,'opening-hours',true).status,'closed')
  assert.equal(sameSignupDay(signupDayView(blank,'opening-hours',true),signupDayView(blank,'opening-hours')),false)
})
