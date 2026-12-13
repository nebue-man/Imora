import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema.ts'

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL)
}

let instance: ReturnType<typeof drizzle<typeof schema>> | null = null

/** The shared database connection. Throws a clear error if DATABASE_URL isn't set. */
export function db() {
  if (!instance) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set. Add it to imora-next/.env.local (see docs/service-pages-plan.md).')
    instance = drizzle(neon(url), { schema })
  }
  return instance
}
