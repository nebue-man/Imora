// Sending the Basket as a Booking: the WhatsApp message and the record saved for
// /admin, decided together so they always agree. Runs in the browser; the server
// prices the Basket again itself (record.ts).
import type { SlotTime } from '../calendar/rules.ts'
import { rewardFor, rewardProgress, totalAfter, type MemberPoints, type PickedReward } from '../rewards/rules.ts'
import { bookingMessage, type BasketLine, type ResolvedBasket } from '../services/basket.ts'
import { isBookingRef, newBookingRef } from './record.ts'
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

export const markSent = (send: BookingSend): BookingSend => ({ ...send, sent: true })

type Post = (url: string, init: RequestInit) => Promise<Response>

/** `replaces`: the references this Basket was sent under before it was changed. */
const postBooking = (send: BookingSend, post: Post, replaces: string[], contact?: Contact) =>
  post('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: send.ref, lines: send.lines, reward: send.levelId ?? undefined, ...contact, replaces: replaces.length ? replaces : undefined }),
    // Lets it finish even if this tab is left for WhatsApp.
    keepalive: true,
  })

/** Saves a Booking without a Space for /admin. Never throws: false means it isn't on record. */
export async function saveBooking(send: BookingSend, replaces: string[] = [], post: Post = fetch): Promise<boolean> {
  try {
    return (await postBooking(send, post, replaces)).ok
  } catch {
    return false
  }
}

/** Whether each reference sent from this page is on record. */
export type Saves = Record<string, boolean>

/** Once saved, always saved: a later try that fails, or an answer that arrives late, doesn't undo it. */
export const trackSave = (saves: Saves, ref: string, saved: boolean): Saves => ({ ...saves, [ref]: saves[ref] || saved })

export const unsavedRefs = (saves: Saves): string[] => Object.keys(saves).filter((ref) => !saves[ref])

/** What POST /api/bookings answers when the Basket hires a Space. */
export type HoldAnswer =
  | { kind: 'held'; until: string }
  /** These lines (lineKey) can't be had any more. */
  | { kind: 'taken'; keys: string[] }
  | { kind: 'tooMany' }
  | { kind: 'details'; errors: Record<string, string> }
  /** The owner has Confirmed the Booking with this reference, so the Basket can't change it. */
  | { kind: 'confirmed'; ref: string }

/**
 * Saves a Booking and holds its Slots, before WhatsApp opens. Never throws: 'failed' means
 * we don't know. Trying the same Booking again is safe, because the server keeps the first.
 */
export async function takeHold(
  send: BookingSend,
  contact: Contact,
  replaces: string[],
  post: Post = fetch,
): Promise<HoldAnswer | { kind: 'failed' | 'tooOften' }> {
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

/** The Booking this browser held last, kept so that reloading the page doesn't lose it. */
export interface KeptHold {
  send: BookingSend
  /** As last heard from the server. The clock alone can't tell: the owner may have Confirmed it. */
  standing: HoldStanding
}

const isSend = (s?: BookingSend) => !!s && isBookingRef(s.ref) && typeof s.message === 'string' && Array.isArray(s.lines)

/** Reads back the tries whose answer never came. */
export function parseTried(raw: string | null): BookingSend[] {
  try {
    const tried: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(tried) ? tried.filter(isSend) : []
  } catch {
    return []
  }
}

/** Reads one back from storage; null if there is none or it is damaged. */
export function parseKept(raw: string | null): KeptHold | null {
  try {
    const kept = raw ? (JSON.parse(raw) as KeptHold) : null
    return kept && isSend(kept.send) && typeof kept.standing?.state === 'string' ? kept : null
  } catch {
    return null
  }
}

/**
 * The same as prepareSend for a Basket that may have been held. While the Hold (or the Confirmed
 * Booking) stands and the Basket is still what was held, that is what it sends. Otherwise it
 * replaces it, so the Points its Reward holds can be used again.
 */
export function prepareAfterHold(kept: KeptHold | null, prev: BookingSend | null, basket: ResolvedBasket, points: MemberPoints | null, pickedLevelId: number | null): BookingSend | null {
  if (!kept) return prepareSend(prev, basket, points, pickedLevelId)
  const stands = kept.standing.state === 'held' || kept.standing.state === 'confirmed'
  if (stands && prepareSend(kept.send, basket, points, pickedLevelId) === kept.send) return kept.send
  return prepareSend(prev?.ref === kept.send.ref ? null : prev, basket, pointsWithout(kept, points), pickedLevelId)
}

/** A Member's Points as they will be once the held Booking has made way. */
export function pointsWithout<P extends MemberPoints>(kept: KeptHold | null, points: P | null): P | null {
  const back = kept?.send.reward?.points ?? 0
  if (!points?.signedIn || !back || !kept || !['held', 'ranOut'].includes(kept.standing.state)) return points
  return { ...points, available: points.available + back, held: Math.max(0, points.held - back) }
}
