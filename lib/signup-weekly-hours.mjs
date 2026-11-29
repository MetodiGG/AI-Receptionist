const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/u

export const blankSignupPeriod = () => ({ open: '', close: '' })

export function signupDayView(day, kind, closed = false) {
  if (kind === 'opening-hours' && day?.periods?.length) return { status: 'open', periods: day.periods.map(period => ({ ...period })) }
  if (kind === 'schedule' && day?.enabled) {
    const whole = { open: day.open, close: day.close }
    const periods = day.breakEnabled ? [
      { open: day.open, close: day.breakStart },
      { open: day.breakEnd, close: day.close },
    ].filter(period => period.open < period.close) : [whole]
    return { status: 'open', periods: periods.length ? periods : [whole] }
  }
  return { status: closed ? 'closed' : 'unset', periods: [] }
}

export function validateSignupDay(day) {
  if (day.status === 'closed') return { day: { status: 'closed', periods: [] } }
  if (!day.periods.length || day.periods.length > 2) return { reason: 'incomplete' }
  for (const period of day.periods) {
    if (!TIME.test(period.open) || !TIME.test(period.close)) return { reason: 'incomplete' }
    if (period.close <= period.open) return { reason: 'order' }
  }
  const periods = day.periods.map(period => ({ ...period })).sort((a, b) => a.open.localeCompare(b.open))
  if (periods.length > 1 && periods[1].open < periods[0].close) return { reason: 'overlap' }
  return { day: { status: 'open', periods } }
}

export function applySignupDay(day, kind, next) {
  if (kind === 'opening-hours') return { weekday: day.weekday, periods: next.periods.map(period => ({ ...period })) }
  const [first, second] = next.periods
  const hasBreak = Boolean(second && first.close < second.open)
  return {
    ...day,
    enabled: next.status === 'open',
    open: first?.open || '',
    close: second?.close || first?.close || '',
    breakEnabled: hasBreak,
    breakStart: hasBreak ? first.close : '',
    breakEnd: hasBreak ? second.open : '',
  }
}

export function sameSignupDay(a, b) {
  return Boolean(a && b && a.status === b.status && a.periods.length === b.periods.length && a.periods.every((period, index) => period.open === b.periods[index].open && period.close === b.periods[index].close))
}
