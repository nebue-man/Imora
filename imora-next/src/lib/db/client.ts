import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema.ts'

export function hasDatabase(): boolean {
  return Boolean(instance || process.env.DATABASE_URL)
}

function errorCode(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } } | null
  return err?.code ?? err?.cause?.code
}

/** True for Postgres' "already exists" error, when a unique value was taken a moment ago. */
export const isUniqueViolation = (e: unknown) => errorCode(e) === '23505'

/** True when Postgres refuses a delete because something else still uses the row (23001 from version 18 on). */
export const isStillUsed = (e: unknown) => ['23503', '23001'].includes(errorCode(e) ?? '')

/** True when Postgres refuses a Slot because the time is taken (an exclusion constraint). */
export const isOverlap = (e: unknown) => errorCode(e) === '23P01'

/** True for the guard in bookings/slots.ts that stops a transaction by dividing by zero. */
export const isStoppedByGuard = (e: unknown) => errorCode(e) === '22012'

/** True for the guard in points/ledger.ts that stops a transaction by taking the logarithm of zero. */
export const isShortOfPoints = (e: unknown) => errorCode(e) === '2201E'

/** Two clashing Slots saved at the same moment can wait on each other; Postgres then stops one, which this tries again. */
export async function retryDeadlock<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (e) {
      if (errorCode(e) !== '40P01' || attempt === 3) throw e
    }
  }
}

/** For text a person typed that goes into a LIKE pattern. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

export type Database = ReturnType<typeof drizzle<typeof schema>>

let instance: Database | null = null

/** Only for tests, which bring their own throwaway database (testing.ts). */
export function setDatabase(database: Database): void {
  instance = database
}

/** The shared database connection. Throws a clear error if DATABASE_URL isn't set. */
export function db() {
  if (!instance) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set. Add it to imora-next/.env.local (see docs/service-pages-plan.md).')
    instance = drizzle(neon(url), { schema })
  }
  return instance
}
