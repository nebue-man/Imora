// One spelling per phone number, so "one phone number = one Member" can't be
// dodged by writing the same number another way. Imora is in Sri Lanka: a
// number without a country code is read as Sri Lankan (0 + 9 digits).

/** The number as digits with its country code (e.g. "94771234567"), or null if it isn't a phone number. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim()
  if (!/^[+\d(][\d\s().-]*$/.test(trimmed)) return null

  let digits = trimmed.replace(/\D/g, '')
  const international = trimmed.startsWith('+') || digits.startsWith('00')
  if (digits.startsWith('00')) digits = digits.slice(2)

  if (international) {
    if (digits.startsWith('94')) return digits.length === 11 ? digits : null
    return digits.length >= 8 && digits.length <= 15 ? digits : null
  }
  if (digits.startsWith('0')) return digits.length === 10 ? `94${digits.slice(1)}` : null
  if (digits.startsWith('94')) return digits.length === 11 ? digits : null
  return null
}

/** A stored number for people to read, e.g. "94771234567" → "+94 77 123 4567". */
export function displayPhone(p: string): string {
  return p.startsWith('94') && p.length === 11 ? `+94 ${p.slice(2, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : `+${p}`
}
