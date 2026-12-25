import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema.ts'

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL)
}

/** True for Postgres' "already exists" error, when a unique value was taken a moment ago. */
export function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } } | null
  return (err?.code ?? err?.cause?.code) === '23505'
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
