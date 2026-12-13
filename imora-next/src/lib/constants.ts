// TODO(before launch): replace with Imora's real number in +94 format, digits only (e.g. 94771234567).
// Used for WhatsApp bookings and the phone link in the footer.
export const PHONE_NUMBER = '940000000000'
export const PHONE_DISPLAY = '+94 00 000 0000'

export const WA_NUMBER = PHONE_NUMBER
export const WA_TEXT = 'Hi Imora, I would like to enquire about a shoot.'
export const WA_HREF = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(WA_TEXT)}`
