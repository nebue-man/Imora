// Booking rules (docs/members-points-plan.md, "Bookings" and "Points").
// A Booking is Requested until the Shop owner marks it Job done or Cancelled.
// Pure functions, so `npm test` runs them without a database.
import type { PickedReward } from '../rewards/rules.ts'

export type BookingState = 'requested' | 'done' | 'cancelled'

export interface BookingFacts {
  state: BookingState
  /** The Member it is attached to, if any. */
  memberId: string | null
  /** The Reward used on it, if any. */
  reward: PickedReward | null
  /** Last time anything happened to it (created, edited, attached). */
  updatedAt: Date
}

/** Where a Booking came from: the Basket, or added by hand by the Shop owner. */
export type BookingSource = 'basket' | 'admin'

export const SOURCE_LABEL: Record<BookingSource, string> = { basket: 'From the Basket', admin: 'Added by hand' }

export const STATE_LABEL: Record<BookingState, string> = { requested: 'Requested', done: 'Job done', cancelled: 'Cancelled' }

/** Placeholder until the Shop owner sets the real number. */
export const POINTS_PER_JOB = 1
/** A guard against typos such as 1000 for 10. */
export const MAX_POINTS_PER_JOB = 100

/** What an /admin change came to, in words for the Shop owner. */
export type ChangeResult = { ok: true; message: string } | { ok: false; error: string }

export type JobDoneResult = { ok: true; points: number } | { ok: false; error: string }

/**
 * Ticking Job done. `pointsInput` is what the owner typed for this one Booking;
 * empty means the usual POINTS_PER_JOB. A Reward only counts when the WhatsApp
 * message came from the Member's own number, which the owner confirms here.
 */
export function markJobDone(booking: BookingFacts, pointsInput: string, senderConfirmed = false): JobDoneResult {
  if (booking.state !== 'requested') return { ok: false, error: `This Booking is already ${STATE_LABEL[booking.state]}.` }
  if (booking.reward && !senderConfirmed) {
    return { ok: false, error: 'Tick that the WhatsApp message came from the Member’s number, or remove the Reward first.' }
  }
  const typed = pointsInput.trim()
  if (typed && (!/^\d+$/.test(typed) || Number(typed) > MAX_POINTS_PER_JOB)) {
    return { ok: false, error: `Points must be a whole number from 0 to ${MAX_POINTS_PER_JOB}.` }
  }
  // Work done before someone joined earns nothing, so no Member means no Points.
  if (!booking.memberId) return { ok: true, points: 0 }
  return { ok: true, points: typed ? Number(typed) : POINTS_PER_JOB }
}

/** Cancelling. Only a Requested Booking can be Cancelled (which frees any Points held for its Reward). */
export function cancelBooking(booking: BookingFacts): { ok: true } | { ok: false; error: string } {
  if (booking.state !== 'requested') return { ok: false, error: `This Booking is already ${STATE_LABEL[booking.state]}.` }
  return { ok: true }
}

/** Requested Bookings with no activity for this long close themselves. */
export const AUTO_CLOSE_DAYS = 60
const DAY_MS = 24 * 60 * 60 * 1000

/** Requested Bookings last touched before this moment are due to close. */
export function autoCloseCutoff(now: Date): Date {
  return new Date(now.getTime() - AUTO_CLOSE_DAYS * DAY_MS)
}

/** Whether a Booking is due to close itself (same rule as the database clean-up). */
export function isStale(booking: BookingFacts, now: Date): boolean {
  return booking.state === 'requested' && booking.updatedAt <= autoCloseCutoff(now)
}

/** When a Requested Booking last active at `updatedAt` closes itself, unless something happens first. */
export function closesOn(updatedAt: Date): Date {
  return new Date(updatedAt.getTime() + AUTO_CLOSE_DAYS * DAY_MS)
}
