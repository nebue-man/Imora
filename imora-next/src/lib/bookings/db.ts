import 'server-only'
// Reading and changing Bookings, and the Points they earn. The rules themselves
// are in rules.ts; this file only applies them to the database.
import { and, desc, eq, ilike, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { db, isUniqueViolation } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { normalizePhone } from '@/lib/members/phone'
import { fingerprintSecret } from '@/lib/members/rewards-db'
import { welcomeFingerprints } from '@/lib/members/welcome'
import { availablePoints, lockMember, withoutReward } from '@/lib/rewards/db'
import { pointsText } from '@/lib/rewards/rules'
import { newBookingRef, type BookingItem } from './record'
import { AUTO_CLOSE_DAYS, autoCloseCutoff, cancelBooking, markJobDone, type BookingSource, type BookingState, type ChangeResult } from './rules'

export type Booking = typeof t.bookings.$inferSelect

type NewBooking = {
  source: BookingSource
  ref?: string
  memberId: string | null
  phone: string | null
  customerName?: string
  items: BookingItem[]
  total: number
}

/**
 * Saves a Booking. A Basket Booking brings its own reference (it is already in
 * the WhatsApp message); sending the same one twice keeps the first. A
 * hand-added Booking gets a new reference here.
 */
export async function createBooking(b: NewBooking): Promise<{ id: number; ref: string } | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = b.ref ?? newBookingRef()
    const [row] = await db()
      .insert(t.bookings)
      .values({ ...b, ref, customerName: b.customerName ?? '' })
      .onConflictDoNothing({ target: t.bookings.ref })
      .returning({ id: t.bookings.id, ref: t.bookings.ref })
    if (row || b.ref) return row ?? null
  }
  throw new Error('Could not find a free Booking reference.')
}

/** Closes Requested Bookings with no activity for 60 days. Safe to run on every visit. */
export async function closeStaleBookings(now = new Date()): Promise<void> {
  await db()
    .update(t.bookings)
    .set({ state: 'cancelled', closedAutomatically: true, cancelledAt: now })
    .where(and(eq(t.bookings.state, 'requested'), lte(t.bookings.updatedAt, autoCloseCutoff(now))))
}

const bookingWithMember = {
  booking: t.bookings,
  member: { id: t.members.id, name: t.members.name, email: t.members.email, phone: t.members.phone },
}

/**
 * Bookings for the admin list, newest first. `q` finds a reference or a phone
 * number (any way it is written, or a part of it).
 */
export async function listBookings(state: BookingState | 'all', q = '') {
  const filters = []
  if (state !== 'all') filters.push(eq(t.bookings.state, state))
  const query = q.trim()
  if (query) {
    const digits = query.replace(/\D/g, '')
    const phone = normalizePhone(query)
    filters.push(
      or(
        ilike(t.bookings.ref, `%${escapeLike(query)}%`),
        ilike(t.bookings.customerName, `%${escapeLike(query)}%`),
        phone ? eq(t.bookings.phone, phone) : undefined,
        digits.length >= 4 ? ilike(t.bookings.phone, `%${digits}%`) : undefined,
      ),
    )
  }
  return db()
    .select(bookingWithMember)
    .from(t.bookings)
    .leftJoin(t.members, eq(t.bookings.memberId, t.members.id))
    .where(and(...filters))
    .orderBy(desc(t.bookings.createdAt), desc(t.bookings.id))
    .limit(200)
}

export async function getBooking(id: number) {
  const [row] = await db().select(bookingWithMember).from(t.bookings).leftJoin(t.members, eq(t.bookings.memberId, t.members.id)).where(eq(t.bookings.id, id))
  if (!row) return null
  const [entry] = await db()
    .select({ points: t.pointsEntries.points })
    .from(t.pointsEntries)
    .where(and(eq(t.pointsEntries.bookingId, id), eq(t.pointsEntries.kind, 'job')))
  return { ...row, pointsEarned: entry?.points ?? null }
}

export async function bookingsForMember(memberId: string) {
  return db().select().from(t.bookings).where(eq(t.bookings.memberId, memberId)).orderBy(desc(t.bookings.createdAt), desc(t.bookings.id))
}

/**
 * Job done. The state change and the Points are one transaction, and the
 * Points are written only if this very step moved the Booking to Job done
 * with a Member attached, so a Cancel or a second click at the same moment
 * can't produce Points for nothing or Points twice. The Points held for a
 * Reward are spent in the same transaction.
 */
export async function markBookingDone(id: number, pointsInput: string, senderConfirmed: boolean): Promise<ChangeResult> {
  const [b] = await db().select().from(t.bookings).where(eq(t.bookings.id, id))
  if (!b) return { ok: false, error: 'This Booking no longer exists.' }
  const decision = markJobDone(b, pointsInput, senderConfirmed)
  if (!decision.ok) return decision

  const now = new Date()
  const d = db()
  const sameReward = b.reward ? isNotNull(t.bookings.reward) : isNull(t.bookings.reward)
  const sameMember = b.memberId ? eq(t.bookings.memberId, b.memberId) : isNull(t.bookings.memberId)
  const doneNow = and(eq(t.bookings.id, id), eq(t.bookings.state, 'done'), eq(t.bookings.doneAt, now), isNotNull(t.bookings.memberId))
  const [updated] = await d.batch([
    d.update(t.bookings)
      .set({ state: 'done', doneAt: now, updatedAt: now })
      // Only if nothing changed since the decision above: still Requested, same Member, Reward neither added nor removed.
      // A Member attached meanwhile would otherwise get Job done with 0 Points.
      .where(and(eq(t.bookings.id, id), eq(t.bookings.state, 'requested'), sameMember, sameReward))
      .returning({ memberId: t.bookings.memberId }),
    d.insert(t.pointsEntries)
      .select(
        // Every column, in table order (Drizzle's rule for insert-from-select).
        d.select({
          id: sql<number>`nextval(pg_get_serial_sequence('points_entries', 'id'))`.as('id'),
          memberId: sql<string>`${t.bookings.memberId}`.as('member_id'),
          kind: sql<'job'>`'job'`.as('kind'),
          points: sql<number>`${decision.points}::int`.as('points'),
          note: sql<string>`${'Job done: ' + b.ref}`.as('note'),
          bookingId: t.bookings.id,
          createdAt: sql<Date>`${now.toISOString()}::timestamptz`.as('created_at'),
        }).from(t.bookings).where(sql`${doneNow} and ${decision.points} > 0`),
      )
      .onConflictDoNothing(),
    d.insert(t.pointsEntries)
      .select(
        d.select({
          id: sql<number>`nextval(pg_get_serial_sequence('points_entries', 'id'))`.as('id'),
          memberId: sql<string>`${t.bookings.memberId}`.as('member_id'),
          kind: sql<'reward'>`'reward'`.as('kind'),
          points: sql<number>`-(${t.bookings.reward}->>'points')::int`.as('points'),
          note: sql<string>`${`Reward used: ${b.reward?.percent}% off ${b.ref}`}`.as('note'),
          bookingId: t.bookings.id,
          createdAt: sql<Date>`${now.toISOString()}::timestamptz`.as('created_at'),
        }).from(t.bookings).where(and(doneNow, isNotNull(t.bookings.reward))),
      )
      .onConflictDoNothing(),
  ])
  if (updated.length === 0) return { ok: false, error: 'Someone changed this Booking a moment ago. Reload the page.' }
  const memberId = updated[0].memberId
  if (!memberId) return { ok: true, message: 'Marked Job done. No Member is attached, so no Points were given.' }
  return { ok: true, message: `Marked Job done. ${pointsText(decision.points)} added${b.reward ? `, ${pointsText(b.reward.points)} spent on the Reward` : ''}.` }
}

export async function cancelBookingById(id: number): Promise<ChangeResult> {
  const [b] = await db().select().from(t.bookings).where(eq(t.bookings.id, id))
  if (!b) return { ok: false, error: 'This Booking no longer exists.' }
  const decision = cancelBooking(b)
  if (!decision.ok) return decision
  const now = new Date()
  const [row] = await db()
    .update(t.bookings)
    .set({ state: 'cancelled', cancelledAt: now, updatedAt: now })
    .where(and(eq(t.bookings.id, id), eq(t.bookings.state, 'requested')))
    .returning({ id: t.bookings.id })
  return row ? { ok: true, message: 'Cancelled.' } : { ok: false, error: 'Someone changed this Booking a moment ago. Reload the page.' }
}

/**
 * Attaches a Booking that has no Member yet. Allowed in any state, but Points
 * only come from Job done, so attaching after the work was done earns nothing.
 * Moving a Booking to another Member means detaching first, which only a
 * Requested Booking allows, so Job done Points can't end up on the wrong Member.
 */
export async function attachMember(bookingId: number, memberId: string): Promise<ChangeResult> {
  const [m] = await db().select({ id: t.members.id, phone: t.members.phone, name: t.members.name }).from(t.members).where(eq(t.members.id, memberId))
  if (!m) return { ok: false, error: 'That Member no longer exists.' }
  const [row] = await db()
    .update(t.bookings)
    // A Reward left by a deleted account was never paid for with this Member's Points.
    .set({ ...withoutReward(), memberId: m.id, phone: sql`coalesce(${t.bookings.phone}, ${m.phone})`, updatedAt: new Date() })
    .where(and(eq(t.bookings.id, bookingId), isNull(t.bookings.memberId)))
    .returning({ state: t.bookings.state })
  if (!row) return { ok: false, error: 'This Booking already has a Member, or no longer exists. Reload the page.' }
  return {
    ok: true,
    message: row.state === 'done' ? `Attached to ${m.name}. The job was already done, so this gives no Points.` : `Attached to ${m.name}.`,
  }
}

/**
 * Counts as activity on a Requested Booking, for work booked far ahead,
 * so the 60-day rule doesn't close it.
 */
export async function keepOpen(bookingId: number): Promise<ChangeResult> {
  const [row] = await db()
    .update(t.bookings)
    .set({ updatedAt: new Date() })
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.state, 'requested')))
    .returning({ id: t.bookings.id })
  return row ? { ok: true, message: `Kept open for another ${AUTO_CLOSE_DAYS} days.` } : { ok: false, error: 'Only a Requested Booking can be kept open.' }
}

/** Only while Requested: once Job done, the Points belong to that Member. A Reward goes with the Member, so its Points are free again. */
export async function detachMember(bookingId: number): Promise<ChangeResult> {
  const [row] = await db()
    .update(t.bookings)
    .set({ ...withoutReward(), memberId: null, updatedAt: new Date() })
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.state, 'requested')))
    .returning({ id: t.bookings.id })
  return row ? { ok: true, message: 'Detached.' } : { ok: false, error: 'Only a Requested Booking can be detached.' }
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

// ── Members, as the Shop owner sees them ──────────────────────────────────

/** Members whose phone, email or name matches. Phone numbers match however they are written. */
export async function findMembers(q: string, limit = 50) {
  const query = q.trim()
  const fields = { id: t.members.id, name: t.members.name, email: t.members.email, phone: t.members.phone, emailVerified: t.members.emailVerified }
  if (!query) return db().select(fields).from(t.members).orderBy(desc(t.members.createdAt)).limit(limit)
  const phone = normalizePhone(query)
  const digits = query.replace(/\D/g, '')
  return db()
    .select(fields)
    .from(t.members)
    .where(
      or(
        phone ? eq(t.members.phone, phone) : undefined,
        digits.length >= 4 ? ilike(t.members.phone, `%${digits}%`) : undefined,
        ilike(t.members.email, `%${escapeLike(query)}%`),
        ilike(t.members.name, `%${escapeLike(query)}%`),
      ),
    )
    .orderBy(desc(t.members.createdAt))
    .limit(limit)
}

export async function getMember(id: string) {
  const [m] = await db()
    .select({ id: t.members.id, name: t.members.name, email: t.members.email, phone: t.members.phone, emailVerified: t.members.emailVerified, offers: t.members.offers, createdAt: t.members.createdAt })
    .from(t.members)
    .where(eq(t.members.id, id))
  return m ?? null
}

/**
 * Adds or removes Points by hand. The note shows in the Member's history.
 * Held Points can't be removed. The check is part of the insert, made while the
 * Member is locked, so nothing else at the same moment can take them below 0.
 * False if it would have.
 */
export async function adjustPoints(memberId: string, points: number, note: string): Promise<boolean> {
  const d = db()
  const insert = d
    .insert(t.pointsEntries)
    .select(
      // Every column, in table order (Drizzle's rule for insert-from-select).
      d.select({
        id: sql<number>`nextval(pg_get_serial_sequence('points_entries', 'id'))`.as('id'),
        memberId: t.members.id,
        kind: sql<'adjust'>`'adjust'`.as('kind'),
        points: sql<number>`${points}::int`.as('points'),
        note: sql<string>`${note}`.as('note'),
        bookingId: sql<number | null>`null::int`.as('booking_id'),
        createdAt: sql<Date>`now()`.as('created_at'),
      }).from(t.members).where(and(eq(t.members.id, memberId), sql`${availablePoints(memberId)} + ${points} >= 0`)),
    )
    .returning({ id: t.pointsEntries.id })
  const [, rows] = await d.batch([lockMember(memberId), insert])
  return rows.length > 0
}

/**
 * The Shop owner changes a Member's WhatsApp number. One number, one Member.
 * The new number's Welcome fingerprint is stored with it, so it can never earn
 * a Welcome reward later (for example after this Member deletes their account).
 */
export async function changeMemberPhone(memberId: string, phone: string): Promise<ChangeResult> {
  const [taken] = await db().select({ id: t.members.id }).from(t.members).where(eq(t.members.phone, phone))
  if (taken && taken.id !== memberId) return { ok: false, error: 'Another Member already has that number.' }
  const [, phoneFingerprint] = welcomeFingerprints({ email: '', phone }, fingerprintSecret())
  try {
    const d = db()
    const [rows] = await d.batch([
      d.update(t.members).set({ phone, updatedAt: new Date() }).where(eq(t.members.id, memberId)).returning({ id: t.members.id }),
      d.insert(t.welcomeFingerprints).values({ fingerprint: phoneFingerprint }).onConflictDoNothing(),
    ])
    return rows.length ? { ok: true, message: 'Phone number changed.' } : { ok: false, error: 'That Member no longer exists.' }
  } catch (e) {
    // The unique constraint, if another Member took the number a moment ago.
    if (isUniqueViolation(e)) return { ok: false, error: 'Another Member already has that number.' }
    throw e
  }
}
