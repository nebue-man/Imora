import type { SlotTime } from '../calendar/rules.ts'
import { asLine, discountLabel, MAX_QUANTITY, resolveBasket, type BasketLine } from '../services/basket.ts'
import { formatLKR } from '../services/pricing.ts'
import type { BasketCatalog, Day } from '../services/types.ts'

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
  /** Line price before any Discount, in LKR. Null for a Service: its price is agreed on WhatsApp. */
  original: number | null
  /** Line price after the Discount, in LKR. */
  final: number | null
  /** The Discount as visitors saw it, e.g. "Early-bird −10%", or null. */
  discount: string | null
  /** For a Space: which of the Booking's Slots this is. Its time is there, because the owner can move it. */
  slotNo?: number
}

/** A Booking's total in words, or null when nothing on it has a Price yet. */
export function totalText({ items, total }: { items: BookingItem[]; total: number }): string | null {
  const unpriced = items.filter((i) => i.final === null).length
  if (unpriced === 0) return formatLKR(total)
  return unpriced === items.length ? null : `${formatLKR(total)} for studio time`
}

/** A Slot to keep for a Booking. */
export interface BookingSlot extends SlotTime {
  slotNo: number
}

export type BookingFromBasket =
  /** `keys` are the Basket lines the Slots come from, in the same order. */
  | { ok: true; items: BookingItem[]; total: number; slots: BookingSlot[]; keys: string[] }
  /** `gone`: it was a Basket, but nothing in it is offered any more. */
  | { ok: false; gone: boolean }

/** More lines than any real Basket holds: refuse rather than price a flood. */
export const MAX_LINES = 50

const isQuantity = (q: unknown): q is number => Number.isInteger(q) && (q as number) >= 1 && (q as number) <= MAX_QUANTITY

function asLines(input: unknown): BasketLine[] | null {
  if (!Array.isArray(input) || input.length > MAX_LINES) return null
  const lines: BasketLine[] = []
  for (const l of input) {
    const line = asLine(l)
    if (!line || !isQuantity(line.quantity)) return null
    lines.push(line)
  }
  return lines
}

/**
 * The items and total to save for a Basket the browser sent. Only the
 * references and quantities are trusted; Prices and Discounts come from the
 * catalog, exactly as the Basket priced them (resolveBasket).
 */
export function bookingFromBasket(input: unknown, catalog: BasketCatalog, today: Day): BookingFromBasket {
  const lines = asLines(input)
  if (!lines) return { ok: false, gone: false }
  const basket = resolveBasket(lines, catalog, today)
  if (basket.items.length === 0) return { ok: false, gone: lines.length > 0 }
  const hired = basket.items.filter((i) => i.slot)
  return {
    ok: true,
    slots: hired.map((i, n) => ({ ...i.slot!, slotNo: n + 1 })),
    keys: hired.map((i) => i.key),
    items: basket.items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      original: i.lineOriginal,
      final: i.lineFinal,
      discount: i.discount ? discountLabel(i.discount) : null,
      ...(i.slot && { slotNo: hired.indexOf(i) + 1 }),
    })),
    total: basket.total,
  }
}
