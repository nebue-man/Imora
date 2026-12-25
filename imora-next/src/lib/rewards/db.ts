import 'server-only'
// Rewards and held Points in the database. The rules are in rules.ts and expiry.ts.
import { and, asc, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { ChangeResult } from '../bookings/rules.ts'
import type { Day } from '../services/types.ts'
import { expiredAt, lastDayToUse } from './expiry.ts'
import { checkReward, pointsText, rewardLabel, totalAfter, type RewardLevel } from './rules.ts'

export async function rewardLevels(): Promise<RewardLevel[]> {
  return db().select().from(t.rewardLevels).orderBy(asc(t.rewardLevels.points))
}

/** Points held for Rewards on a Member's Requested Bookings. */
const heldPoints = (memberId: string) => sql<number>`(
  select coalesce(sum((${t.bookings.reward}->>'points')::int), 0)::int from ${t.bookings}
  where ${t.bookings.memberId} = ${memberId} and ${t.bookings.state} = 'requested')`

const allPoints = (memberId: string) => sql<number>`(
  select coalesce(sum(${t.pointsEntries.points}), 0)::int from ${t.pointsEntries} where ${t.pointsEntries.memberId} = ${memberId})`

/** Points a Member can use now: everything they have, less what is held. For use inside a query. */
export const availablePoints = (memberId: string) => sql<number>`(${allPoints(memberId)} - ${heldPoints(memberId)})`

/** The row for an insert-from-select into Points history: every column, in table order (Drizzle's rule). */
export const pointsEntry = (e: { memberId: SQL | typeof t.members.id; kind: t.PointsKind; points: SQL | number; note: string; bookingId?: typeof t.bookings.id; createdAt: Date | SQL }) => ({
  id: sql<number>`nextval(pg_get_serial_sequence('points_entries', 'id'))`.as('id'),
  memberId: sql<string>`${e.memberId}`.as('member_id'),
  kind: sql<t.PointsKind>`${e.kind}::text`.as('kind'),
  points: sql<number>`(${e.points})::int`.as('points'),
  note: sql<string>`${e.note}::text`.as('note'),
  bookingId: sql<number | null>`${e.bookingId ?? null}::int`.as('booking_id'),
  createdAt: sql<Date>`${e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt}::timestamptz`.as('created_at'),
})

export interface PointsStanding {
  available: number
  held: number
  /** The last day to use the available Points; null if there are none, or they don't expire yet. */
  lastDay: Day | null
}

/** A Member's Points as they are today: any that are due to expire do so first. */
export async function pointsStanding(memberId: string): Promise<PointsStanding> {
  const lastDay = await expirePoints(memberId)
  const [row] = await db().select({ available: availablePoints(memberId), held: heldPoints(memberId) }).from(t.members).where(eq(t.members.id, memberId))
  const { available, held } = row ?? { available: 0, held: 0 }
  return { available, held, lastDay: available > 0 ? lastDay : null }
}

// Whole milliseconds, so what we read back compares equal to what the database holds.
// Work attached to a Member after it was finished earns nothing, so it doesn't count here
// either: attaching is then the later change, and updated_at is past done_at.
const lastJobDoneMs = (memberId: string) => sql<string | null>`(
  select floor(extract(epoch from max(${t.bookings.doneAt})) * 1000)::bigint from ${t.bookings}
  where ${t.bookings.memberId} = ${memberId} and ${t.bookings.state} = 'done' and ${t.bookings.updatedAt} <= ${t.bookings.doneAt})`
const lastAddedMs = (memberId: string) => sql<string | null>`(
  select floor(extract(epoch from max(${t.pointsEntries.createdAt})) * 1000)::bigint from ${t.pointsEntries}
  where ${t.pointsEntries.memberId} = ${memberId} and ${t.pointsEntries.points} > 0)`

/**
 * Writes off Points whose 12 months are over, leaving held ones alone, and returns
 * the last day for the rest (null if there is none). There is no scheduled job: this runs whenever a
 * Member's Points are read, and before a Job done or added Points restart the 12 months, so Points
 * that ran out can't come back. The history entry is dated the day they ran out, or
 * the day a Cancelled Booking stopped holding them if that was later.
 */
export async function expirePoints(memberId: string, now = new Date()): Promise<Day | null> {
  const d = db()
  const [facts] = await d.select({ job: lastJobDoneMs(memberId), added: lastAddedMs(memberId) }).from(t.members).where(eq(t.members.id, memberId))
  const date = (ms: string | null | undefined) => (ms == null ? null : new Date(Number(ms)))
  const lastJobDone = date(facts?.job)
  const lastAdded = date(facts?.added)
  const lastDay = lastDayToUse({ lastJobDone, lastAdded })
  const expired = expiredAt(lastDay, now)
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
 * Goes first in a batch that uses up or holds Points. The next statement then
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

/** Puts a Reward on a Requested Booking, for the Basket and for the Shop owner alike. Its Points are held from here on. */
export async function applyRewardToBooking(bookingId: number, levelId: number): Promise<ChangeResult> {
  const d = db()
  const [[row], [level]] = await Promise.all([
    d.select({ booking: t.bookings, phone: t.members.phone }).from(t.bookings).leftJoin(t.members, eq(t.bookings.memberId, t.members.id)).where(eq(t.bookings.id, bookingId)),
    d.select().from(t.rewardLevels).where(eq(t.rewardLevels.id, levelId)),
  ])
  if (!row) return { ok: false, error: 'This Booking no longer exists.' }
  if (!level) return { ok: false, error: 'That Reward is no longer on offer.' }
  const { booking: b, phone } = row
  const member = b.memberId && phone ? { id: b.memberId, phone, available: (await pointsStanding(b.memberId)).available } : null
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
