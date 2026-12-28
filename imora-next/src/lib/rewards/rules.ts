// Reward rules (docs/members-points-plan.md, "Rewards"). A Reward comes off the
// total after Discounts. Used by the Basket and the server, so nothing here may be
// server-only.
//
// The Reward a Member picks is saved on the Booking itself. While that Booking is
// Requested its Points are held; Job done spends them; Cancelled (by the owner or
// the 60-day rule) frees them with no further step.
import type { Contact } from '../bookings/validate.ts'
import type { BookingFacts } from '../bookings/rules.ts'

/** A level the Shop owner sets in /admin, e.g. 10 Points = 15% off, up to LKR 25,000. */
export interface RewardLevel {
  id: number
  points: number
  percent: number
  /** The most it can take off, in LKR. */
  maxOff: number
}

/** A Reward as saved on a Booking: its terms at that moment, and what it took off. */
export interface PickedReward extends Omit<RewardLevel, 'id'> {
  off: number
}

export const pointsText = (n: number) => `${n} Point${n === 1 ? '' : 's'}`

/** e.g. "15% off for 10 Points". */
export const rewardLabel = (r: Pick<RewardLevel, 'points' | 'percent'>) => `${r.percent}% off for ${pointsText(r.points)}`

/** What is left to pay once a Reward, if any, has come off. */
export const totalAfter = (total: number, reward: PickedReward | null | undefined) => total - (reward?.off ?? 0)

export function rewardFor({ points, percent, maxOff }: RewardLevel, total: number): PickedReward {
  return { points, percent, maxOff, off: Math.min(Math.round((total * percent) / 100), maxOff) }
}

type RewardBooking = Pick<BookingFacts, 'state' | 'memberId' | 'reward'> & { phone: string | null; total: number }

/** Whether a Reward can go on a Booking. `available` is the Member's Points that aren't held already. */
export function checkReward(
  booking: RewardBooking,
  member: { phone: string; available: number } | null,
  level: RewardLevel,
): { ok: true; reward: PickedReward } | { ok: false; error: string } {
  if (booking.state !== 'requested') return { ok: false, error: 'Only a Requested Booking can use a Reward.' }
  if (!booking.memberId || !member) return { ok: false, error: 'Attach a Member first.' }
  if (booking.reward) return { ok: false, error: 'This Booking already has a Reward. Remove it first.' }
  if (booking.phone && booking.phone !== member.phone) {
    return { ok: false, error: 'This Booking’s WhatsApp number isn’t the Member’s number, so it can’t use their Points.' }
  }
  if (member.available < level.points) {
    return { ok: false, error: `This Reward needs ${pointsText(level.points)}. They have ${member.available} free to use.` }
  }
  const reward = rewardFor(level, booking.total)
  if (reward.off === 0) return { ok: false, error: 'There is nothing to take off this Booking.' }
  return { ok: true, reward }
}

/** The Rewards a Member can use now (smallest first), and the next one to save for. */
export function rewardProgress(levels: RewardLevel[], available: number) {
  const sorted = [...levels].sort((a, b) => a.points - b.points)
  const next = sorted.find((l) => l.points > available)
  return {
    usable: sorted.filter((l) => l.points <= available),
    next: next ? { level: next, missing: next.points - available } : null,
  }
}

/** What GET /api/rewards tells the Basket. Holds are for the Member's own name and number. */
export type MemberSummary = MemberPoints & { contact?: Contact }

export type MemberPoints = { signedIn: false } | { signedIn: true; available: number; held: number; levels: RewardLevel[] }
