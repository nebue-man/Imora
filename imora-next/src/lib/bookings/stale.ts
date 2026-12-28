import 'server-only'
import { and, eq, inArray, lte, ne, notExists, sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { bookings, slots } from '../db/schema.ts'
import { todayInColombo } from '../services/day.ts'
import { autoCloseCutoff } from './rules.ts'

/** Goes after cancelling a Booking, in the same transaction. */
export const freeSlotsOfCancelled = () =>
  db().update(slots).set({ state: 'freed' }).where(and(
    inArray(slots.state, ['held', 'confirmed']),
    inArray(slots.bookingId, db().select({ id: bookings.id }).from(bookings).where(eq(bookings.state, 'cancelled'))),
  ))

/**
 * Closes Requested Bookings with no activity for 60 days, which frees their Points and
 * Slots. One with a Confirmed Slot stays open until 60 days after that session.
 * There is no scheduled job: reading Bookings (db.ts) or Points (points/ledger.ts)
 * does this first, so pages don't have to. `except` leaves one Booking alone.
 * If it fails, the page still works: those Bookings stay open, their Points held, until the next try.
 */
export async function closeStaleBookings(except?: number): Promise<void> {
  const now = new Date()
  try {
    const cutoff = autoCloseCutoff(now)
    const recentSession = db().select({ one: sql`1` }).from(slots)
      .where(and(eq(slots.bookingId, bookings.id), eq(slots.state, 'confirmed'), sql`${slots.day} >= ${todayInColombo(cutoff)}`))
    await db().batch([
      db()
        .update(bookings)
        .set({ state: 'cancelled', closedAutomatically: true, cancelledAt: now })
        .where(and(eq(bookings.state, 'requested'), lte(bookings.updatedAt, cutoff), notExists(recentSession), except === undefined ? undefined : ne(bookings.id, except))),
      freeSlotsOfCancelled(),
    ])
  } catch (e) {
    console.error('[bookings] auto-close failed', e)
  }
}
