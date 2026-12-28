import { normalizePhone } from '../members/phone.ts'
import type { BookingItem } from './record.ts'

// Checks for the Shop owner's Booking forms in /admin. One message
// per field, in the same shape as src/lib/admin/validate.ts.

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> }

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export const PRICE_ERROR = 'Enter the agreed price in whole rupees, e.g. 24,000.'

/** An agreed price in whole LKR as the owner typed it, or null if it isn't one. */
export function parsePrice(input: unknown): number | null {
  const typed = str(input).replace(/,/g, '').trim()
  return /^\d+$/.test(typed) && Number(typed) <= 100_000_000 ? Number(typed) : null
}

export interface HandBooking {
  items: BookingItem[]
  total: number
  /** Digits with country code, or null when the owner left it empty. */
  phone: string | null
  customerName: string
}

/**
 * A Booking the Shop owner adds by hand: work agreed in a plain
 * WhatsApp chat. The work is saved as one item at the agreed price.
 */
export function parseHandBooking(input: Record<string, unknown>): Parsed<HandBooking> {
  const errors: Record<string, string> = {}

  const work = str(input.work).trim()
  if (!work) errors.work = 'Describe the work, e.g. “Podcast edit, 2 episodes”.'
  else if (work.length > 300) errors.work = 'Keep it under 300 characters.'

  const total = parsePrice(input.total)
  if (total === null) errors.total = PRICE_ERROR

  const typedPhone = str(input.phone).trim()
  const phone = typedPhone ? normalizePhone(typedPhone) : null
  if (typedPhone && !phone) errors.phone = 'Enter a phone number like 077 123 4567, or leave it empty.'

  const customerName = str(input.name).trim()
  if (customerName.length > 80) errors.name = 'Keep the name under 80 characters.'

  if (total === null || Object.keys(errors).length) return { ok: false, errors }
  return {
    ok: true,
    value: { items: [{ name: work, quantity: 1, original: total, final: total, discount: null }], total, phone, customerName },
  }
}

export interface Contact {
  name: string
  /** Digits with country code. */
  phone: string
}

/** Who a Hold is for. A visitor types this in the Basket; Members have theirs on record. */
export function parseContact(input: { name?: unknown; phone?: unknown }): Parsed<Contact> {
  const errors: Record<string, string> = {}
  const name = str(input.name).trim()
  const phone = normalizePhone(str(input.phone))
  if (!name) errors.name = 'Enter your name.'
  else if (name.length > 80) errors.name = 'Keep the name under 80 characters.'
  if (!phone) errors.phone = 'Enter your WhatsApp number, like 077 123 4567.'
  if (!phone || Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { name, phone } }
}
