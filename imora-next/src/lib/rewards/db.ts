import 'server-only'
// Rewards and held Points in the database. The rules are in rules.ts.
import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import type { ChangeResult } from '@/lib/bookings/rules'
import { checkReward, pointsText, rewardLabel, totalAfter, type RewardLevel } from './rules'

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

export async function pointsStanding(memberId: string): Promise<{ available: number; held: number }> {
  const [row] = await db().select({ available: availablePoints(memberId), held: heldPoints(memberId) }).from(t.members).where(eq(t.members.id, memberId))
  return row ?? { available: 0, held: 0 }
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
  return { ok: true, message: `Reward removed. ${pointsText(b.reward.points)} free to use again.` }
}

/** Before an account is deleted: its open Bookings go back to their price without a Reward. */
export async function releaseRewards(memberId: string): Promise<void> {
  await db().update(t.bookings).set(withoutReward()).where(and(eq(t.bookings.memberId, memberId), eq(t.bookings.state, 'requested'), isNotNull(t.bookings.reward)))
}
