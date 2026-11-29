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
