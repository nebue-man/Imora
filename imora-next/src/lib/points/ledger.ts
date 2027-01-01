import 'server-only'
// Every read and change of a Member's Points, so nothing else has to know the order
// things go in: overdue Bookings close and old Points expire first, and whatever
// needs enough free Points locks the Member. The rules themselves are in rewards/rules.ts and expiry.ts.
import { and, desc, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { ChangeResult } from '../bookings/rules.ts'
import { closeStaleBookings } from '../bookings/stale.ts'
import { checkReward, pointsText, rewardFor, rewardLabel, totalAfter, type PickedReward } from '../rewards/rules.ts'
import type { Day } from '../services/types.ts'
import { expiredAt, lastDayToUse } from './expiry.ts'

/** Points held for Rewards on a Member's Requested Bookings. */
const heldPoints = (memberId: string) => sql<number>`(
  select coalesce(sum((${t.bookings.reward}->>'points')::int), 0)::int from ${t.bookings}
  where ${t.bookings.memberId} = ${memberId} and ${t.bookings.state} = 'requested')`

const allPoints = (memberId: string) => sql<number>`(
  select coalesce(sum(${t.pointsEntries.points}), 0)::int from ${t.pointsEntries} where ${t.pointsEntries.memberId} = ${memberId})`

/** Points a Member can use now: everything they have, less what is held. */
const availablePoints = (memberId: string) => sql<number>`(${allPoints(memberId)} - ${heldPoints(memberId)})`

/** The row for an insert-from-select into Points history: every column, in table order (Drizzle's rule). */
const pointsEntry = (e: { memberId: SQL | typeof t.members.id; kind: t.PointsKind; points: SQL | number; note: string; bookingId?: typeof t.bookings.id; createdAt: Date | SQL }) => ({
  id: sql<number>`nextval(pg_get_serial_sequence('points_entries', 'id'))`.as('id'),
  memberId: sql<string>`${e.memberId}`.as('member_id'),
  kind: sql<t.PointsKind>`${e.kind}::text`.as('kind'),
  points: sql<number>`(${e.points})::int`.as('points'),
  note: sql<string>`${e.note}::text`.as('note'),
  bookingId: sql<number | null>`${e.bookingId ?? null}::int`.as('booking_id'),
  createdAt: sql<Date>`${e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt}::timestamptz`.as('created_at'),
})

async function balance(memberId: string) {
  const [row] = await db().select({ available: availablePoints(memberId), held: heldPoints(memberId) }).from(t.members).where(eq(t.members.id, memberId))
  return row ?? { available: 0, held: 0 }
}

export interface PointsSummary {
  available: number
  held: number
  /** The last day to use the available Points; null if there are none, or they don't expire yet. */
  lastDay: Day | null
  /** Every change so far, newest first. */
  history: { id: number; points: number; note: string; createdAt: Date }[]
}

/** A Member's Points as they are today. */
export async function pointsOf(memberId: string): Promise<PointsSummary> {
  const lastDay = await bringUpToDate(memberId)
  const [{ available, held }, history] = await Promise.all([
    balance(memberId),
    db()
      .select({ id: t.pointsEntries.id, points: t.pointsEntries.points, note: t.pointsEntries.note, createdAt: t.pointsEntries.createdAt })
      .from(t.pointsEntries)
      .where(eq(t.pointsEntries.memberId, memberId))
      .orderBy(desc(t.pointsEntries.createdAt), desc(t.pointsEntries.id)),
  ])
  return { available, held, lastDay: available > 0 ? lastDay : null, history }
}

/** The Points a Booking's Job done gave, or null if it gave none. */
export async function pointsForJob(bookingId: number): Promise<number | null> {
  const [entry] = await db()
    .select({ points: t.pointsEntries.points })
    .from(t.pointsEntries)
    .where(and(eq(t.pointsEntries.bookingId, bookingId), eq(t.pointsEntries.kind, 'job')))
  return entry?.points ?? null
}

/**
 * Gives a Member their Welcome Points, and runs `alongside` in the same transaction.
 * The unique index allows one Welcome entry per Member, so a repeat adds nothing.
 */
export async function giveWelcomePoints(memberId: string, points: number, alongside: BatchItem<'pg'>): Promise<void> {
  await bringUpToDate(memberId)
  await db().batch([
    db().insert(t.pointsEntries).values({ memberId, kind: 'welcome', points, note: 'Welcome reward' }).onConflictDoNothing(),
    alongside,
  ])
}

/**
 * Job done, for the Points: gives `points` and spends those held for the Reward, in one
 * transaction with `finish`, which marks the Booking done at the moment it is given.
 * Points are written only if that very step finished it with a Member attached, so a
 * Cancel or a second click at the same moment can't give Points for nothing or twice.
 */
export async function finishWithPoints<T extends BatchItem<'pg'>>(b: typeof t.bookings.$inferSelect, points: number, finish: (now: Date) => T) {
  // Not this Booking: past its 60 days, it can still be Job done if nothing has closed it yet.
  if (b.memberId) await bringUpToDate(b.memberId, b.id)
  const now = new Date()
  const d = db()
  const doneNow = and(eq(t.bookings.id, b.id), eq(t.bookings.state, 'done'), eq(t.bookings.doneAt, now), isNotNull(t.bookings.memberId))
  const entry = { memberId: sql`${t.bookings.memberId}`, bookingId: t.bookings.id, createdAt: now }
  const [finished] = await d.batch([
    finish(now),
    d.insert(t.pointsEntries)
      .select(
        d.select(pointsEntry({ ...entry, kind: 'job', points, note: `Job done: ${b.ref}` }))
          .from(t.bookings).where(sql`${doneNow} and ${points} > 0`),
      )
      .onConflictDoNothing(),
    d.insert(t.pointsEntries)
      .select(
        d.select(pointsEntry({
          ...entry, kind: 'reward', points: sql`-(${t.bookings.reward}->>'points')::int`, note: `Reward used: ${b.reward?.percent}% off ${b.ref}`,
        })).from(t.bookings).where(and(doneNow, isNotNull(t.bookings.reward))),
      )
      .onConflictDoNothing(),
  ])
  return finished
}

/**
 * Goes before reading a Member's Points, and before anything restarts the 12 months, so Points that
 * ran out can't come back. In this order: closing overdue Bookings frees their Points,
 * which may then have run out too. Returns the last day for what is left.
 */
async function bringUpToDate(memberId: string, exceptBooking?: number): Promise<Day | null> {
  await closeStaleBookings(exceptBooking)
  return expirePoints(memberId)
}

// Whole milliseconds, so what we read back compares equal to what the database holds.
const lastJobDoneMs = (memberId: string) => sql<string | null>`(
  select floor(extract(epoch from max(${t.bookings.doneAt})) * 1000)::bigint from ${t.bookings}
  where ${t.bookings.memberId} = ${memberId} and ${t.bookings.jobCounted})`
const lastAddedMs = (memberId: string) => sql<string | null>`(
  select floor(extract(epoch from max(${t.pointsEntries.createdAt})) * 1000)::bigint from ${t.pointsEntries}
  where ${t.pointsEntries.memberId} = ${memberId} and ${t.pointsEntries.points} > 0)`

/**
 * Writes off Points whose 12 months are over, leaving held ones alone, and returns
 * the last day for the rest (null if there is none). The history entry is dated the day they ran out, or
 * the day a Cancelled Booking stopped holding them if that was later.
 */
async function expirePoints(memberId: string): Promise<Day | null> {
  const d = db()
  const [facts] = await d.select({ job: lastJobDoneMs(memberId), added: lastAddedMs(memberId) }).from(t.members).where(eq(t.members.id, memberId))
  const date = (ms: string | null | undefined) => (ms == null ? null : new Date(Number(ms)))
  const lastJobDone = date(facts?.job)
  const lastAdded = date(facts?.added)
  const lastDay = lastDayToUse({ lastJobDone, lastAdded })
  const expired = expiredAt(lastDay, new Date())
  if (!expired) return lastDay

  const available = availablePoints(memberId)
  const freed = sql`(select max(${t.bookings.cancelledAt}) from ${t.bookings} where ${t.bookings.memberId} = ${memberId} and ${t.bookings.reward} is not null)`
  const createdAt = sql`greatest(${expired.toISOString()}::timestamptz, ${freed})`
  await d.batch([
    lockMember(memberId),
    d.insert(t.pointsEntries).select(
      d.select(pointsEntry({
        memberId: t.members.id, kind: 'expired', points: sql`-${available}`, note: 'Points expired', createdAt,
      })).from(t.members).where(and(
        eq(t.members.id, memberId),
        sql`${available} > 0`,
        // Only if no job was finished and no Points were added since we looked.
        sql`${lastJobDoneMs(memberId)} is not distinct from ${lastJobDone?.getTime() ?? null}::bigint`,
        sql`${lastAddedMs(memberId)} is not distinct from ${lastAdded?.getTime() ?? null}::bigint`,
      )),
    ),
  ])
  return null
}

/**
 * Goes first in a batch that needs enough free Points. The next statement then
 * sees every earlier change, so two at the same moment can't use the same Points.
 */
export const lockMember = (memberId: string) =>
  db().select({ id: t.members.id }).from(t.members).where(eq(t.members.id, memberId)).for('no key update')

/**
 * The change that takes a Reward off a Requested Booking and puts its price back.
 * Nothing changes if it has none, or once it is finished: that total was agreed.
 */
export const withoutReward = () => {
  const requested = sql`${t.bookings.state} = 'requested'`
  return {
    reward: sql`case when ${requested} then null else ${t.bookings.reward} end`,
    total: sql<number>`${t.bookings.total} + case when ${requested} then coalesce((${t.bookings.reward}->>'off')::int, 0) else 0 end`,
  }
}

/**
 * Adds or removes Points by hand. The note shows in the Member's history.
 * Held Points can't be removed. The check is part of the insert, made while the
 * Member is locked, so nothing else at the same moment can take them below 0.
 * False if it would have.
 */
export async function adjustPoints(memberId: string, points: number, note: string): Promise<boolean> {
  await bringUpToDate(memberId)
  const d = db()
  const insert = d
    .insert(t.pointsEntries)
    .select(
      d.select(pointsEntry({
        memberId: t.members.id, kind: 'adjust', points, note, createdAt: new Date(),
      })).from(t.members).where(and(eq(t.members.id, memberId), sql`${availablePoints(memberId)} + ${points} >= 0`)),
    )
    .returning({ id: t.pointsEntries.id })
  const [, rows] = await d.batch([lockMember(memberId), insert])
  return rows.length > 0
}

/**
 * What a Reward level takes off a Booking that is about to be saved, or null if it isn't on
 * offer or takes nothing off. Whether the Member has the Points is decided as it is saved (enoughPoints).
 */
export async function rewardForBasket(memberId: string, levelId: number, total: number): Promise<PickedReward | null> {
  await bringUpToDate(memberId)
  const [level] = await db().select().from(t.rewardLevels).where(eq(t.rewardLevels.id, levelId))
  const reward = level ? rewardFor(level, total) : null
  return reward && reward.off > 0 ? reward : null
}

/** Goes after lockMember and before saving a Booking with a Reward: stops the transaction (isShortOfPoints) if too few Points are free. */
export const enoughPoints = (memberId: string, points: number) =>
  db().execute(sql`select ln(case when ${availablePoints(memberId)} >= ${points}::int then 1 else 0 end)`)

/** The Shop owner puts a Reward on a Requested Booking. Its Points are held from here on. */
export async function applyRewardToBooking(bookingId: number, levelId: number): Promise<ChangeResult> {
  const d = db()
  const [[row], [level]] = await Promise.all([
    d.select({ booking: t.bookings, phone: t.members.phone }).from(t.bookings).leftJoin(t.members, eq(t.bookings.memberId, t.members.id)).where(eq(t.bookings.id, bookingId)),
    d.select().from(t.rewardLevels).where(eq(t.rewardLevels.id, levelId)),
  ])
  if (!row) return { ok: false, error: 'This Booking no longer exists.' }
  if (!level) return { ok: false, error: 'That Reward is no longer on offer.' }
  const { booking: b, phone } = row
  // Not this Booking: past its 60 days, it can still have a Reward if nothing has closed it yet.
  if (b.memberId) await bringUpToDate(b.memberId, b.id)
  const member = b.memberId && phone ? { id: b.memberId, phone, available: (await balance(b.memberId)).available } : null
  const decision = checkReward(b, member, level)
  if (!decision.ok || !member) return decision.ok ? { ok: false, error: 'Attach a Member first.' } : decision

  const { reward } = decision
  const [, updated] = await d.batch([
    lockMember(member.id),
    d.update(t.bookings)
      .set({ reward, total: totalAfter(b.total, reward), updatedAt: new Date() })
      // Only if everything the decision relied on still holds.
      .where(and(
        eq(t.bookings.id, bookingId), eq(t.bookings.state, 'requested'), eq(t.bookings.memberId, member.id),
        eq(t.bookings.total, b.total), isNull(t.bookings.reward), sql`${availablePoints(member.id)} >= ${reward.points}`,
      ))
      .returning({ id: t.bookings.id }),
  ])
  if (updated.length === 0) return { ok: false, error: 'Someone changed this Booking or its Member’s Points a moment ago. Reload the page.' }
  return { ok: true, message: `Reward added: ${rewardLabel(reward)}. The Points are held until Job done.` }
}

export async function removeReward(bookingId: number): Promise<ChangeResult> {
  const [b] = await db().select({ reward: t.bookings.reward }).from(t.bookings).where(eq(t.bookings.id, bookingId))
  const [row] = await db()
    .update(t.bookings)
    .set({ ...withoutReward(), updatedAt: new Date() })
    .where(and(eq(t.bookings.id, bookingId), eq(t.bookings.state, 'requested'), isNotNull(t.bookings.reward)))
    .returning({ id: t.bookings.id })
  if (!row || !b?.reward) return { ok: false, error: 'There is no Reward to remove. Reload the page.' }
  return { ok: true, message: `Reward removed. ${pointsText(b.reward.points)} no longer held.` }
}

/** Before an account is deleted: its open Bookings go back to their price without a Reward. */
export async function releaseRewards(memberId: string): Promise<void> {
  await db().update(t.bookings).set(withoutReward()).where(and(eq(t.bookings.memberId, memberId), eq(t.bookings.state, 'requested'), isNotNull(t.bookings.reward)))
}
