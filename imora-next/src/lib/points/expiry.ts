// When Points expire (docs/members-points-plan.md, "Points"): 12 months after the
// Member's last Job done. Points held for a Reward are exempt (ledger.ts leaves them out).
// Pure functions, so `npm test` runs them without a database.
import { todayInColombo } from '../services/day.ts'
import type { Day } from '../services/types.ts'

/** Placeholder until the Shop owner sets the real number. */
export const POINTS_LAST_MONTHS = 12

/**
 * The last day a Member's Points can be used, or null if they don't expire yet
 * (no Job done so far). Points added since the last job, by hand for example,
 * restart the clock, so nothing expires the moment it is given.
 */
export function lastDayToUse({ lastJobDone, lastAdded }: { lastJobDone: Date | null; lastAdded: Date | null }): Day | null {
  if (!lastJobDone) return null
  const from = lastAdded && lastAdded > lastJobDone ? lastAdded : lastJobDone
  const [y, m, d] = todayInColombo(from).split('-').map(Number)
  const lastOfMonth = new Date(Date.UTC(y, m + POINTS_LAST_MONTHS, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + POINTS_LAST_MONTHS, Math.min(d, lastOfMonth))).toISOString().slice(0, 10)
}

/** The moment Points expired: midnight in Sri Lanka at the end of their last day. Null if that hasn't come. */
export function expiredAt(lastDay: Day | null, now: Date): Date | null {
  if (!lastDay) return null
  const end = new Date(`${lastDay}T00:00:00+05:30`)
  end.setUTCDate(end.getUTCDate() + 1)
  return now >= end ? end : null
}
