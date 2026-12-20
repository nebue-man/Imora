import { discountLabel, resolveBasket, type BasketLine } from '../services/basket.ts'
import type { Catalog, Day } from '../services/types.ts'

// Turning a Basket into a Booking record. Used by the browser (the reference)
// and the server (the saved items), so nothing here may be server-only.

/** No 0/O, 1/I/L: a reference is often read out or typed from a chat. */
const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const REF_PATTERN = new RegExp(`^IM-[${REF_ALPHABET}]{6}$`)

/** A new, random Booking reference such as "IM-7K3Q9P". */
export function newBookingRef(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return `IM-${Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')}`
}

export function isBookingRef(s: string): boolean {
  return REF_PATTERN.test(s)
}

/** One item as saved on a Booking: what the visitor saw, frozen at that moment. */
export interface BookingItem {
  name: string
  quantity: number
  /** Line price before any Discount, in LKR. */
  original: number
  /** Line price after the Discount, in LKR. */
  final: number
  /** The Discount as visitors saw it, e.g. "Early-bird −10%", or null. */
  discount: string | null
}

export type BookingFromBasket = { ok: true; items: BookingItem[]; total: number } | { ok: false; error: string }

/** More lines than any real Basket holds: refuse rather than price a flood. */
export const MAX_LINES = 50
export const MAX_QUANTITY = 99

const isQuantity = (q: unknown): q is number => Number.isInteger(q) && (q as number) >= 1 && (q as number) <= MAX_QUANTITY

function asLines(input: unknown): BasketLine[] | null {
  if (!Array.isArray(input) || input.length > MAX_LINES) return null
  const lines: BasketLine[] = []
  for (const l of input) {
    if (!l || typeof l !== 'object') return null
    const { kind, id, quantity } = l as Record<string, unknown>
    if ((kind !== 'subService' && kind !== 'package') || typeof id !== 'string' || !isQuantity(quantity)) return null
    lines.push({ kind, id, quantity })
  }
  return lines
}

/**
 * The items and total to save for a Basket the browser sent. Only the
 * references and quantities are trusted; Prices and Discounts come from the
 * catalog, exactly as the Basket priced them (resolveBasket).
 */
export function bookingFromBasket(input: unknown, catalog: Catalog, today: Day): BookingFromBasket {
  const lines = asLines(input)
  if (!lines) return { ok: false, error: 'That isn’t a Basket.' }
  const basket = resolveBasket(lines, catalog, today)
  if (basket.items.length === 0) return { ok: false, error: 'The Basket is empty.' }
  return {
    ok: true,
    items: basket.items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      original: i.lineOriginal,
      final: i.lineFinal,
      discount: i.discount ? discountLabel(i.discount) : null,
    })),
    total: basket.total,
  }
}
