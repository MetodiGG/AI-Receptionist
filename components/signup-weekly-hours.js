'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icon'
import { applySignupDay, blankSignupPeriod, sameSignupDay, signupDayView, validateSignupDay } from '../lib/signup-weekly-hours.mjs'

const DAYS = {
  bg: { long: ['Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота', 'Неделя'], short: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] },
  en: { long: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], short: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] },
}
const WORDS = {
  bg: {
    heading: 'Работно време', pending: 'Незаписани промени', closed: 'Почивен ден', add: 'Добави часове', working: 'Работен ден',
    from: 'От', to: 'До', fromTitle: 'Начален час', toTitle: 'Краен час', choose: 'Избери', hour: 'Часове', minute: 'Минути', close: 'Затвори', remove: 'Премахни тези часове',
    weekdays: 'Същите часове до петък', all: 'Същите часове за всички дни', confirmWeekdays: 'Приложи до петък', confirmAll: 'Приложи за всички', cancel: 'Отказ',
    replace: 'Вече има настроени часове или почивни дни. Да ги заменим с часовете от понеделник?', copiedWeekdays: 'Работното време е копирано до петък.', copiedAll: 'Работното време е копирано за цялата седмица.',
    incomplete: 'Избери начален и краен час.', order: 'Крайният час трябва да е след началния.', overlap: 'Някои часове за този ден се застъпват.',
  },
  en: {
    heading: 'Working hours', pending: 'Unsaved changes', closed: 'Closed', add: 'Add hours', working: 'Working day',
    from: 'From', to: 'To', fromTitle: 'Opening time', toTitle: 'Closing time', choose: 'Select', hour: 'Hours', minute: 'Minutes', close: 'Close', remove: 'Remove these hours',
    weekdays: 'Same hours through Friday', all: 'Same hours every day', confirmWeekdays: 'Apply through Friday', confirmAll: 'Apply every day', cancel: 'Cancel',
    replace: 'This will replace existing hours or days off. Use Monday’s hours instead?', copiedWeekdays: 'Hours copied through Friday.', copiedAll: 'Hours copied across the whole week.',
    incomplete: 'Select opening and closing times.', order: 'Closing time must be after opening time.', overlap: 'Some hours for this day overlap.',
  },
}

const pad = value => `${value}`.padStart(2, '0')
const compactTimes = day => day.periods.map(({ open, close }) => `${open}–${close}`).join(' · ')
const wheelValues = max => Array.from({ length: max + 1 }, (_, value) => value)
const HOURS = wheelValues(23), MINUTES = wheelValues(59)

function TimeReel({ id, kind, label, initial, values, onChoose, onActivity, focus }) {
  const [selected, setSelected] = useState(initial)
  const current = useRef(initial)
  const reel = useRef(null)
  const input = useRef(null)
  const itemHeight = () => reel.current?.firstElementChild?.getBoundingClientRect().height || 44
  useLayoutEffect(() => {
    reel.current.scrollTop = initial * itemHeight()
    if (focus) input.current.focus({ preventScroll: true })
  }, [initial, focus])
  function choose(value, move) {
    const next = Math.min(values.length - 1, Math.max(0, value))
    current.current = next
    if (move) reel.current.scrollTop = next * itemHeight()
    setSelected(next)
    onChoose(kind, next)
  }
  return <div className="signup-hours-wheel" data-wheel={kind}>
    <label className="signup-hours-wheel-label" htmlFor={id}>{label}</label>
    <div className="signup-hours-wheel-box">
      <input className="signup-hours-wheel-input signup-hours-sr" ref={input} id={id} data-wheel-range type="range" min="0" max={values.length - 1} step="1" value={selected} aria-valuetext={pad(selected)} onChange={event => choose(Number(event.target.value), true)} onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(current.current, true) }
      }} />
      <div className="signup-hours-reel" ref={reel} data-reel aria-hidden="true" onScroll={() => {
        const value = Math.round(reel.current.scrollTop / itemHeight())
        if (value !== current.current) choose(value, false)
        else onActivity()
      }}>
        {values.map(value => <div className="signup-hours-option" data-option={value} data-selected={selected === value ? '' : undefined} key={value} onClick={() => choose(value, true)}>{pad(value)}</div>)}
      </div>
    </div>
  </div>
}

function TimeWheels({ id, initial, ending, text, onUpdate, onComplete, onClose }) {
  const [hour, minute] = (initial || (ending ? '18:00' : '09:00')).split(':').map(Number)
  const model = useRef({ hour, minute, hourChosen: Boolean(initial), minuteChosen: false })
  const timer = useRef(null)
  const callback = useRef(onComplete)
  useLayoutEffect(() => { callback.current = onComplete }, [onComplete])
  useEffect(() => () => clearTimeout(timer.current), [])
  function arm() {
    if (!ending || !model.current.hourChosen || !model.current.minuteChosen) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; callback.current() }, 320)
  }
  function pick(kind, value) {
    model.current[kind] = value
    model.current[`${kind}Chosen`] = true
    onUpdate(`${pad(model.current.hour)}:${pad(model.current.minute)}`)
    arm()
  }
  const title = ending ? text.toTitle : text.fromTitle
  return <section id={id} className="signup-hours-picker" data-picker role="group" aria-label={title}>
    <div className="signup-hours-picker-header"><strong>{title}</strong><button type="button" className="signup-hours-quiet" data-picker-close onClick={onClose}>{text.close}</button></div>
    <div className="signup-hours-wheels">
      <TimeReel id={`${id}-hour`} kind="hour" label={text.hour} initial={hour} values={HOURS} onChoose={pick} onActivity={() => { if (timer.current) arm() }} focus />
      <TimeReel id={`${id}-minute`} kind="minute" label={text.minute} initial={minute} values={MINUTES} onChoose={pick} onActivity={() => { if (timer.current) arm() }} />
    </div>
  </section>
}

export function SignupWeeklyHours({ value, onChange, locale = 'bg', disabled = false, kind = 'schedule', closedDays, onClosedDaysChange, onPendingChange }) {
  const id = useId()
  const text = WORDS[locale] || WORDS.bg
  const labels = DAYS[locale] || DAYS.bg
  const [openDay, setOpenDay] = useState(null)
  const [picker, setPicker] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [independentClosed, setIndependentClosed] = useState([])
  const [pendingCopy, setPendingCopy] = useState(null)
  const [error, setError] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const rowRefs = useRef({}), editorRefs = useRef({}), focusCopy = useRef(null), confirmCancel = useRef(null)
  const latest = useRef(drafts), dayRef = useRef(openDay), pickerOrigin = useRef(null), pickerSession = useRef(null), pendingCallback = useRef(onPendingChange)
  const markedClosed = closedDays || independentClosed

  useLayoutEffect(() => { pendingCallback.current = onPendingChange }, [onPendingChange])
  useEffect(() => () => pendingCallback.current?.(false), [])
  useLayoutEffect(() => { if (pendingCopy) confirmCancel.current?.focus() }, [pendingCopy])

  function savedView(weekday) {
    return signupDayView(value.find(day => day.weekday === weekday), kind, markedClosed.includes(weekday))
  }
  function editableDay(weekday) {
    const day = latest.current[weekday] || savedView(weekday)
    return day.status === 'unset' ? { status: 'open', periods: [blankSignupPeriod()] } : day
  }
  function changeDrafts(next) {
    latest.current = next
    setDrafts(next)
    pendingCallback.current?.(Object.keys(next).length > 0)
  }
  function changeDayDraft(weekday, next) {
    changeDrafts({ ...latest.current, [weekday]: next })
    setPendingCopy(null)
    setError(null)
  }
  function closePicker(restore = false) {
    pickerSession.current = null
    setPicker(null)
    if (restore) pickerOrigin.current?.focus({ preventScroll: true })
    pickerOrigin.current = null
  }
  function toggleDay(weekday) {
    closePicker()
    dayRef.current = dayRef.current === weekday ? null : weekday
    setOpenDay(dayRef.current)
    setPendingCopy(null)
    setError(null)
  }
  function collapse() {
    closePicker()
    dayRef.current = null
    setOpenDay(null)
    setError(null)
  }
  function commit(changed) {
    const next = { ...latest.current }
    const closed = new Set(markedClosed)
    for (const [weekday, schedule] of changed) {
      delete next[weekday]
      if (schedule.status === 'closed') closed.add(weekday)
      else closed.delete(weekday)
    }
    changeDrafts(next)
    const newClosed = [...closed].sort((a, b) => a - b)
    if (onClosedDaysChange) onClosedDaysChange(newClosed)
    else setIndependentClosed(newClosed)
    onChange(value.map(day => changed.has(day.weekday) ? applySignupDay(day, kind, changed.get(day.weekday)) : day))
  }
  function saveDay(weekday, day) {
    const row = rowRefs.current[weekday], editor = editorRefs.current[weekday]
    const retainFocus = editor?.contains(document.activeElement) || document.activeElement === document.body
    commit(new Map([[weekday, day]]))
    collapse()
    setPendingCopy(null)
    setAnnouncement(`${labels.long[weekday - 1]}: ${day.status === 'closed' ? text.closed : compactTimes(day)}.`)
    if (!retainFocus || !row) return
    row.focus({ preventScroll: true })
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (dayRef.current || document.activeElement !== row || !row.isConnected) return
      row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    }))
  }
  function updateTime(weekday, index, side, time) {
    const current = editableDay(weekday)
    if (current.periods[index]?.[side] === time) return
    changeDayDraft(weekday, { ...current, periods: current.periods.map((period, i) => i === index ? { ...period, [side]: time } : period) })
  }
  function completeTime(session) {
    const { weekday } = session
    if (disabled || dayRef.current !== weekday || pickerSession.current !== session) return
    const validated = validateSignupDay(editableDay(weekday))
    if (validated.day) saveDay(weekday, validated.day)
    else setError(validated.reason)
  }
  function removePeriod(weekday, index) {
    closePicker()
    const current = editableDay(weekday)
    const next = { ...current, periods: current.periods.filter((_, i) => i !== index) }
    const validated = validateSignupDay(next)
    if (validated.day) saveDay(weekday, validated.day)
    else { changeDayDraft(weekday, next); setError(validated.reason) }
  }
  const monday = validateSignupDay(editableDay(1)).day
  const canCopy = monday?.status === 'open'
  const showCopy = canCopy || openDay === 1 && editableDay(1).status === 'open'
  function copyHours(last, force = false) {
    if (disabled || !canCopy) return
    const changed = new Map([[1, monday]])
    let conflicts = false
    for (let weekday = 2; weekday <= last; weekday += 1) {
      const draft = latest.current[weekday]
      const day = draft ? validateSignupDay(draft).day : savedView(weekday)
      if (day?.status !== 'unset' && !sameSignupDay(day, monday)) conflicts = true
      changed.set(weekday, monday)
    }
    if (conflicts && !force) { closePicker(); setPendingCopy(last); return }
    commit(changed)
    collapse()
    setPendingCopy(null)
    setAnnouncement(last === 5 ? text.copiedWeekdays : text.copiedAll)
    focusCopy.current?.focus({ preventScroll: true })
  }

  return <fieldset className="signup-weekly-hours" disabled={disabled} aria-label={text.heading}>
    <p className="signup-hours-sr" role="status" data-hours-status>{announcement}</p>
    {labels.long.map((name, index) => {
      const weekday = index + 1, expanded = openDay === weekday, summary = savedView(weekday), current = editableDay(weekday)
      const dayId = `${id}-day-${weekday}`, status = drafts[weekday] ? text.pending : summary.status === 'open' ? compactTimes(summary) : summary.status === 'closed' ? text.closed : text.add
      return <div className="signup-hours-day" key={weekday}>
        <button ref={node => { rowRefs.current[weekday] = node }} className="signup-hours-row" type="button" onClick={() => toggleDay(weekday)} aria-expanded={expanded} aria-controls={dayId} data-day={index} data-recorded={summary.status !== 'unset' ? '' : undefined} data-configured={summary.status === 'open' ? '' : undefined}>
          <span className="signup-hours-badge" aria-hidden="true">{labels.short[index]}</span><span className="signup-hours-day-info"><strong className="signup-hours-name">{name}</strong><small className="signup-hours-summary" data-draft={drafts[weekday] ? '' : undefined} data-day-summary={index}>{status}</small></span><Icon name="chevronDown" />
        </button>
        <div id={dayId} hidden={!expanded}>
          {expanded && <div className="signup-hours-editor" ref={node => { editorRefs.current[weekday] = node }} data-editor onKeyDown={event => { if (event.key === 'Escape' && picker) { event.preventDefault(); closePicker(true) } }}>
            <label className="signup-hours-toggle"><span>{text.working}</span><input type="checkbox" data-hours-toggle checked={current.status === 'open'} onChange={event => {
              closePicker()
              if (event.target.checked) changeDayDraft(weekday, { status: 'open', periods: [blankSignupPeriod()] })
              else saveDay(weekday, { status: 'closed', periods: [] })
            }} /></label>
            {current.status === 'open' && current.periods.map((period, periodIndex) => <div className="signup-hours-time-grid" key={periodIndex}>
              {['open', 'close'].map(side => {
                const ending = side === 'close', isPicker = picker?.weekday === weekday && picker.periodIndex === periodIndex && picker.side === side
                const label = ending ? text.to : text.from, pickerId = `${dayId}-${periodIndex}-${side}`
                return <div className="signup-hours-time" key={side}>
                  <span>{label}</span><button type="button" className="signup-hours-time-button" data-start={ending ? undefined : ''} data-end={ending ? '' : undefined} data-empty={!period[side] ? '' : undefined} value={period[side]} aria-label={`${name} · ${label}: ${period[side] || text.choose}`} aria-expanded={isPicker} aria-controls={isPicker ? pickerId : undefined} onClick={event => {
                    if (isPicker) closePicker(true)
                    else {
                      pickerOrigin.current = event.currentTarget
                      const session = { weekday, periodIndex, side, initial: period[side] }
                      pickerSession.current = session
                      setPicker(session)
                      setError(null)
                    }
                  }}>{period[side] || text.choose}<Icon name="clock" /></button>
                </div>
              })}
              {picker?.weekday === weekday && picker.periodIndex === periodIndex && <TimeWheels key={picker.side} id={`${dayId}-${periodIndex}-${picker.side}`} initial={picker.initial} ending={picker.side === 'close'} text={text} onUpdate={time => updateTime(weekday, periodIndex, picker.side, time)} onComplete={() => completeTime(picker)} onClose={() => closePicker(true)} />}
              {periodIndex > 0 && <button type="button" className="signup-hours-quiet signup-hours-remove" onClick={() => removePeriod(weekday, periodIndex)}><Icon name="close" />{text.remove}</button>}
            </div>)}
            {error && <p className="signup-hours-error" data-schedule-error role="alert">{text[error]}</p>}
          </div>}
        </div>
        {weekday === 1 && showCopy && <div className="signup-hours-copy">
          <div className="signup-hours-copy-actions">{[5, 7].map(last => <button key={last} type="button" className="signup-hours-copy-button" data-copy-weekdays={last === 5 ? '' : undefined} data-copy-monday={last === 7 ? '' : undefined} aria-expanded={pendingCopy === last} aria-controls={pendingCopy === last ? `${id}-copy` : undefined} disabled={!canCopy} onClick={event => { focusCopy.current = event.currentTarget; copyHours(last) }}><Icon name="calendar" />{last === 5 ? text.weekdays : text.all}</button>)}</div>
          {pendingCopy && <div id={`${id}-copy`} className="signup-hours-confirm" data-copy-confirmation><p>{text.replace}</p><div className="signup-hours-confirm-actions"><button ref={confirmCancel} type="button" className="signup-hours-quiet" data-copy-cancel onClick={() => { setPendingCopy(null); focusCopy.current?.focus({ preventScroll: true }) }}>{text.cancel}</button><button type="button" className="primary-button" data-copy-confirm onClick={() => copyHours(pendingCopy, true)}>{pendingCopy === 5 ? text.confirmWeekdays : text.confirmAll}</button></div></div>}
        </div>}
      </div>
    })}
  </fieldset>
}
