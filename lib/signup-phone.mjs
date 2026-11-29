// The signup field displays +359 separately. Accept pasted national and
// international Bulgarian formats without duplicating the country code.
export function signupLocalPhone(value) {
  const raw=String(value??'').trim().replace(/[() .-]/g,'')
  if (!/^(?:\+?\d+)?$/.test(raw)) return ''
  if (raw.startsWith('+359')) return raw.slice(4)
  if (raw.startsWith('00359')) return raw.slice(5)
  if (raw.startsWith('+')||raw.startsWith('00')) return ''
  if (/^359\d{7,9}$/.test(raw)) return raw.slice(3)
  return raw.replace(/^0/,'')
}

export function signupPhone(value) {
  const local=signupLocalPhone(value)
  return /^[1-9]\d{6,8}$/.test(local)?'+359'+local:''
}

export const MAX_SIGNUP_BOOKING_PHONES = 3

export function signupBookingPhoneDraft(values) {
  const numbers = []
  if (!Array.isArray(values) || !values.length) return { problem: 'primary', index: 0 }
  if (values.length > MAX_SIGNUP_BOOKING_PHONES) return { problem: 'limit', index: MAX_SIGNUP_BOOKING_PHONES - 1 }
  for (const [index, value] of values.entries()) {
    if (index && typeof value === 'string' && !value.trim()) continue
    const number = typeof value === 'string' && signupPhone(value)
    if (!number) return { problem: index ? 'invalid' : 'primary', index }
    if (numbers.includes(number)) return { problem: 'duplicate', index }
    numbers.push(number)
  }
  return { numbers }
}

const bookingPhoneErrors = {
  primary: ['Добави валиден основен телефон за резервации.', 'Enter a valid main booking phone number.'],
  invalid: ['Въведи валиден допълнителен номер или го премахни.', 'Enter a valid additional number or remove it.'],
  duplicate: ['Телефоните за резервации трябва да са различни.', 'Use different numbers for phone bookings.'],
  limit: ['Добави най-много три телефона за резервации.', 'Use at most three booking phone numbers.'],
}

export function signupBookingPhoneError(draft, locale) {
  return bookingPhoneErrors[draft?.problem]?.[locale === 'en' ? 1 : 0] || ''
}
