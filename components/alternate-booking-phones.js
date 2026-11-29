import { bookingPhoneNumbers, safeBookingPhone } from '../lib/booking-mode.mjs'
import { Icon } from './icon'
import styles from './alternate-booking-phones.module.css'

export function AlternateBookingPhones({ business, locale = 'bg', preview = false }) {
  const phones = preview ? [] : bookingPhoneNumbers(business).slice(1)
  if (!phones.length) return null
  const heading = locale === 'en' ? 'Other booking numbers' : 'Други телефони за резервации'
  return <div className={styles.phones}>
    <strong>{heading}</strong>
    <ul aria-label={heading}>{phones.map(phone => <li key={phone}>
      <a href={safeBookingPhone(phone)}><Icon name="phone" aria-hidden="true"/><span dir="ltr">{phone}</span></a>
    </li>)}</ul>
  </div>
}
