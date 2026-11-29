const canonicalPhone = /^\+359[1-9]\d{6,8}$/

// Treat a damaged stored list as a whole as unusable, rather than electing a
// secondary number as the primary or exposing the separate contact number.
export function storedBookingPhones(value) {
  return Array.isArray(value) && value.length > 0 && value.length <= 3
    && value.every(phone => typeof phone === 'string' && canonicalPhone.test(phone))
    && new Set(value).size === value.length ? [...value] : []
}

// Ordinary profile editors own presentation/address fields, not the distinct
// numbers recorded during signup. Keep these through old editor submissions.
export function preserveStoredBookingPhones(profile, previousProfile) {
  return previousProfile && Object.hasOwn(previousProfile, 'booking_phones')
    ? { ...profile, booking_phones: storedBookingPhones(previousProfile.booking_phones) }
    : profile
}
