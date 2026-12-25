import 'server-only'
import { and, eq, lte, ne } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { bookings } from '../db/schema.ts'
import { autoCloseCutoff } from './rules.ts'

/**
 * Closes Requested Bookings with no activity for 60 days, which frees their Points.
 * There is no scheduled job: reading Bookings (db.ts) or Points (points/ledger.ts)
 * does this first, so pages don't have to. `except` leaves one Booking alone.
 * If it fails, the page still works: those Bookings stay open, their Points held, until the next try.
 */
export async function closeStaleBookings(except?: number): Promise<void> {
  const now = new Date()
  try {
    await db()
      .update(bookings)
      .set({ state: 'cancelled', closedAutomatically: true, cancelledAt: now })
      .where(and(eq(bookings.state, 'requested'), lte(bookings.updatedAt, autoCloseCutoff(now)), except === undefined ? undefined : ne(bookings.id, except)))
  } catch (e) {
    console.error('[bookings] auto-close failed', e)
  }
}
