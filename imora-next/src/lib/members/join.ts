// Checks the two steps of joining: the email address, then the details asked for
// once its owner has opened the link. One message per field,
// in the same shape as the Admin form checks (src/lib/admin/validate.ts).
import { normalizePhone } from './phone.ts'

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

export interface JoinDetails {
  name: string
  /** Digits with country code, e.g. "94771234567". */
  phone: string
  password: string
  /** Ticked "Send me offers". */
  offers: boolean
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> }

const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** The address in one form, or null. */
export function parseEmail(input: unknown): string | null {
  const email = str(input).trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null
}

export function parseJoin(input: Record<string, unknown>): Parsed<JoinDetails> {
  const errors: Record<string, string> = {}

  const name = str(input.name).trim()
  if (!name) errors.name = 'Enter your name.'
  else if (name.length > 80) errors.name = 'Keep your name under 80 characters.'

  const phone = normalizePhone(str(input.phone))
  if (!phone) errors.phone = 'Enter a phone number like 077 123 4567.'

  const password = str(input.password)
  if (password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`
  else if (password.length > PASSWORD_MAX) errors.password = `Use at most ${PASSWORD_MAX} characters.`

  if (Object.keys(errors).length || !phone) return { ok: false, errors }
  return { ok: true, value: { name, phone, password, offers: input.offers === 'on' } }
}
