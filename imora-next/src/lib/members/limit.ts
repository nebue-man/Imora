import 'server-only'
import { headers } from 'next/headers'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { memberRateLimits } from '@/lib/db/schema'

// Attempt limits for the Member forms. Better Auth's own limiter only runs for
// requests through /api/auth; our server actions call its API directly, so they
// count here instead, in the same table (keys start with "form:").

/** The visitor's IP as Vercel reports it, or "unknown". */
export async function clientIp(): Promise<string> {
  const h = await headers()
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown'
}

/**
 * Counts one attempt against `key` and says whether it is within `max` per `windowSeconds`.
 * One database statement, so simultaneous attempts can't all slip past the count.
 */
export async function allowAttempt(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const id = `form:${key}`
  const now = Date.now()
  const expired = sql`${memberRateLimits.lastRequest} < ${now - windowSeconds * 1000}`
  const [row] = await db()
    .insert(memberRateLimits)
    .values({ id, key: id, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: memberRateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${memberRateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${memberRateLimits.lastRequest} end`,
      },
    })
    .returning({ count: memberRateLimits.count })
  return (row?.count ?? 1) <= max
}

/** True only if every key is within its limit. All keys are counted, even after one fails. */
export async function allowAll(...checks: Array<[key: string, max: number, windowSeconds: number]>): Promise<boolean> {
  const results = await Promise.all(checks.map(([k, m, w]) => allowAttempt(k, m, w)))
  return results.every(Boolean)
}
