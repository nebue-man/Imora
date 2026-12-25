import { normalizePhone } from '../members/phone.ts'
import type { BookingItem } from './record.ts'

// Checks for the Shop owner's Booking and Points forms in /admin. One message
// per field, in the same shape as src/lib/admin/validate.ts.

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> }

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export interface Adjustment {
  /** Positive adds Points, negative removes them. */
  points: number
  /** Shown in the Member's Points history. */
  note: string
}

/** A guard against typos such as 3000 for 30. */
export const MAX_ADJUSTMENT = 1000

/** Adding or removing Points by hand. `available` is what they have, leaving out Points held for a Reward. */
export function parseAdjustment(input: Record<string, unknown>, available: number): Parsed<Adjustment> {
  const errors: Record<string, string> = {}
  const typed = str(input.points).trim()
  const points = Number(typed)
  if (!/^[+-]?\d+$/.test(typed) || points === 0 || Math.abs(points) > MAX_ADJUSTMENT) {
    errors.points = `Enter a whole number like 3 or -2 (not 0, at most ${MAX_ADJUSTMENT.toLocaleString('en-US')} either way).`
  } else if (available + points < 0) {
    errors.points = `You can remove at most ${available}. Points held for a Reward don’t count.`
  }

  const note = str(input.note).trim()
  if (!note) errors.note = 'Add a note. The Member sees it in their Points history.'
  else if (note.length > 200) errors.note = 'Keep the note under 200 characters.'

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { points, note } }
}

export interface HandBooking {
  items: BookingItem[]
  total: number
  /** Digits with country code, or null when the owner left it empty. */
  phone: string | null
  customerName: string
}

/**
 * A Booking the Shop owner adds by hand: Studio Hire, or work agreed in a plain
 * WhatsApp chat. The work is saved as one item at the agreed price.
 */
export function parseHandBooking(input: Record<string, unknown>): Parsed<HandBooking> {
  const errors: Record<string, string> = {}

  const work = str(input.work).trim()
  if (!work) errors.work = 'Describe the work, e.g. “Studio Hire, 4 hours”.'
  else if (work.length > 300) errors.work = 'Keep it under 300 characters.'

  const typedTotal = str(input.total).replace(/,/g, '').trim()
  const total = Number(typedTotal)
  if (!/^\d+$/.test(typedTotal) || total > 100_000_000) errors.total = 'Enter the agreed price in whole rupees, e.g. 24,000.'

  const typedPhone = str(input.phone).trim()
  const phone = typedPhone ? normalizePhone(typedPhone) : null
  if (typedPhone && !phone) errors.phone = 'Enter a phone number like 077 123 4567, or leave it empty.'

  const customerName = str(input.name).trim()
  if (customerName.length > 80) errors.name = 'Keep the name under 80 characters.'

  if (Object.keys(errors).length) return { ok: false, errors }
  return {
    ok: true,
    value: { items: [{ name: work, quantity: 1, original: total, final: total, discount: null }], total, phone, customerName },
  }
}
