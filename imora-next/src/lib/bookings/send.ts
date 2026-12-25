// Sending the Basket as a Booking: the WhatsApp message and the record saved for
// /admin, decided together so they always agree. Runs in the browser; the server
// prices the Basket again itself (record.ts).
import { rewardFor, rewardProgress, totalAfter, type MemberPoints, type PickedReward } from '../rewards/rules.ts'
import { bookingMessage, type BasketLine, type ResolvedBasket } from '../services/basket.ts'
import { newBookingRef } from './record.ts'

export interface BookingSend {
  ref: string
  lines: BasketLine[]
  /** The Reward level on this Booking, and what it takes off. */
  levelId: number | null
  reward: PickedReward | null
  /** After the Reward, as in the message. */
  total: number
  /** The WhatsApp message, ending with the reference. */
  message: string
  /** The items and Prices it was made from. */
  basketKey: string
  sent: boolean
}

/**
 * What pressing "Send" would send now. While nothing about it has changed, this is
 * `prev` itself, so sending twice saves one Booking. Any change to the items, Prices or
 * Reward makes a new one: the server keeps the first record it gets for a reference.
 */
export function prepareSend(
  prev: BookingSend | null,
  basket: ResolvedBasket,
  points: MemberPoints | null,
  pickedLevelId: number | null,
): BookingSend | null {
  if (basket.items.length === 0) return null
  const basketKey = JSON.stringify([basket.lines, bookingMessage(basket)])
  const sameBasket = prev?.basketKey === basketKey
  // Once sent, it stays as it was sent: its Points are held, so they no longer count as
  // free, and its Reward keeps its terms even if the Shop owner changes the level.
  if (prev?.sent && sameBasket && prev.levelId === pickedLevelId) return prev

  const usable = points?.signedIn ? rewardProgress(points.levels, points.available).usable : []
  const level = usable.find((l) => l.id === pickedLevelId)
  const offered = level ? rewardFor(level, basket.total) : null
  const reward = offered && offered.off > 0 ? offered : null
  if (prev && !prev.sent && sameBasket && prev.message === bookingMessage(basket, prev.ref, reward)) return prev

  const ref = newBookingRef()
  return {
    ref,
    lines: basket.lines,
    levelId: reward && level ? level.id : null,
    reward,
    total: totalAfter(basket.total, reward),
    message: bookingMessage(basket, ref, reward),
    basketKey,
    sent: false,
  }
}

export const markSent = (send: BookingSend): BookingSend => ({ ...send, sent: true })

/** Saves the Booking for /admin. Never throws: false means it isn't on record. */
export async function saveBooking(
  send: BookingSend,
  post: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<boolean> {
  try {
    const res = await post('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: send.ref, lines: send.lines, reward: send.levelId ?? undefined }),
      // Lets it finish even if this tab is left for WhatsApp.
      keepalive: true,
    })
    return res.ok
  } catch {
    return false
  }
}

/** Whether each reference sent from this page is on record. */
export type Saves = Record<string, boolean>

/** Once saved, always saved: a later try that fails, or an answer that arrives late, doesn't undo it. */
export const trackSave = (saves: Saves, ref: string, saved: boolean): Saves => ({ ...saves, [ref]: saves[ref] || saved })

export const unsavedRefs = (saves: Saves): string[] => Object.keys(saves).filter((ref) => !saves[ref])
