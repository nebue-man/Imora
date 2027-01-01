// One Booking as the Basket sends it: the WhatsApp message and the record saved for
// /admin, decided together so they always agree. session.ts decides when. Runs in the browser; the server
// prices the Basket again itself (record.ts).
import type { SlotTime } from '../calendar/rules.ts'
import { rewardFor, rewardLabel, rewardProgress, totalAfter, type MemberPoints, type PickedReward } from '../rewards/rules.ts'
import { bookingMessage, type BasketLine, type ResolvedBasket } from '../services/basket.ts'
import { newBookingRef } from './record.ts'
import type { Contact } from './validate.ts'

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

/** What POST /api/bookings answers. */
export type BasketAnswer =
  | HoldAnswer
  /** Services alone are on record. */
  | { kind: 'saved' }
  /** The same, but the owner had Confirmed what this Basket was sent as before, so that stays beside it. */
  | { kind: 'apart' }

type Post = (url: string, init: RequestInit) => Promise<Response>

/** `replaces`: the references this Basket was sent under before it was changed. */
const postBooking = (send: BookingSend, post: Post, replaces: string[], contact?: Contact) =>
  post('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ref: send.ref,
      lines: send.lines,
      // What the customer saw, so nothing is held on other terms.
      total: send.total,
      terms: send.reward ? rewardLabel(send.reward) : undefined,
      reward: send.levelId ?? undefined,
      ...contact,
      replaces: replaces.length ? replaces : undefined,
    }),
    // Lets it finish even if this tab is left for WhatsApp.
    keepalive: true,
  })

/** Saves a Booking without a Space for /admin. Never throws: 'failed' means it isn't on record. */
export async function saveBooking(send: BookingSend, replaces: string[], post: Post): Promise<'saved' | 'apart' | 'failed'> {
  try {
    const response = await postBooking(send, post, replaces)
    if (!response.ok) return 'failed'
    // On record either way; only 'apart' comes with a body.
    const answer = response.status === 204 ? null : await response.json().catch(() => null)
    return answer?.kind === 'apart' ? 'apart' : 'saved'
  } catch {
    return 'failed'
  }
}

/** The answer when the Basket hires a Space. */
export type HoldAnswer =
  | { kind: 'held'; until: string }
  /** These lines (lineKey) can't be had any more. */
  | { kind: 'taken'; keys: string[] }
  | { kind: 'tooMany' }
  /** The total isn't the one the customer saw. */
  | { kind: 'prices' }
  /** The picked Reward isn't on offer, or its Points are in use. */
  | { kind: 'reward' }
  | { kind: 'details'; errors: Record<string, string> }
  /** The owner has Confirmed the Booking with this reference, so the Basket can't change it. */
  | { kind: 'confirmed'; ref: string }

/** What came of asking for a Hold. */
export type HoldResult = HoldAnswer | { kind: 'failed' | 'tooOften' }

/**
 * Saves a Booking and holds its Slots, before WhatsApp opens. Never throws: 'failed' means
 * we don't know. Trying the same Booking again is safe, because the server keeps the first.
 */
export async function takeHold(
  send: BookingSend,
  contact: Contact,
  replaces: string[],
  post: Post,
): Promise<HoldResult> {
  try {
    const response = await postBooking(send, post, replaces, contact)
    if (response.status === 429) return { kind: 'tooOften' }
    const answer = await response.json()
    return typeof answer?.kind === 'string' ? answer : { kind: 'failed' }
  } catch {
    return { kind: 'failed' }
  }
}

/** Where a Booking that was held stands now, as GET /api/holds answers. 'closed' means Cancelled. */
export type HoldStanding =
  | { state: 'held'; until: string; times: SlotTime[] }
  | { state: 'confirmed'; times: SlotTime[] }
  | { state: 'ranOut' | 'closed' }
