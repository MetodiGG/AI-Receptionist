const sofiaCalendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Sofia',
  month: 'numeric',
  day: 'numeric',
})

export function winterThemeEnabled(env = {}, now = new Date()) {
  const flag = env.GOREZ_WINTER_THEME ?? (env.NODE_ENV === 'production' ? '1' : '0')
  if (flag !== '1' || !Number.isFinite(now.getTime())) return false
  const parts = sofiaCalendar.formatToParts(now)
  const month = Number(parts.find(part => part.type === 'month')?.value)
  const day = Number(parts.find(part => part.type === 'day')?.value)
  return month === 12 || (month === 1 && day <= 6)
}
