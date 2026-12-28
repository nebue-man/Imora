// A throwaway Postgres for tests: PGlite runs inside the test process, with the
// real migrations, and stands in for Neon behind db(). Nothing on the site imports this.
import { AsyncLocalStorage } from 'node:async_hooks'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { createBooking } from '../bookings/db.ts'
import { db, setDatabase, type Database } from './client.ts'
import * as t from './schema.ts'

process.env.MEMBER_FINGERPRINT_SECRET ??= 'only-for-tests-only-for-tests-only-for-tests'

const PREVIEW_HOST = 'ep-bitter-brook'

/** For the *.live.ts tests, which write to a real database: stops them anywhere but the preview one. */
export function onlyOnPreview(): void {
  if (new URL(process.env.DATABASE_URL ?? 'none://').hostname.startsWith(PREVIEW_HOST)) return
  throw new Error('test:live only runs on the preview database. Check DATABASE_URL in .env.development.local.')
}

let pg: PGlite | null = null

/** Points db() at a new, empty database. Call once per test file. */
export async function useTestDatabase(): Promise<void> {
  const own = await PGlite.create({ extensions: { btree_gist } })
  pg = own
  await migrate(drizzle(own), { migrationsFolder: fileURLToPath(new URL('../../../drizzle', import.meta.url)) })

  // PGlite has no batch(). As on Neon, a batch here is one transaction: every query
  // inside it goes to that transaction, and queries from elsewhere wait their turn.
  const inBatch = new AsyncLocalStorage<Pick<PGlite, 'query'>>()
  const client = new Proxy(own, {
    get: (target, key) => {
      const from = key === 'query' ? (inBatch.getStore() ?? target) : target
      const value = Reflect.get(from, key)
      return typeof value === 'function' ? value.bind(from) : value
    },
  })
  const batch = (queries: PromiseLike<unknown>[]) =>
    own.transaction((tx) =>
      inBatch.run(tx as unknown as Pick<PGlite, 'query'>, async () => {
        const results: unknown[] = []
        for (const q of queries) results.push(await q)
        return results
      }),
    )
  setDatabase(Object.assign(drizzle(client, { schema: t }), { batch }) as unknown as Database)
}

/** For clearTables and timePasses, which must never reach a real database, whatever db() points at. */
function throwaway(): PGlite {
  if (!pg) throw new Error('Call useTestDatabase() first.')
  return pg
}

/** Empties the tables these tests write to. The Reward levels stay as the migrations set them, and the opening hours go back to that. */
export async function clearTables(): Promise<void> {
  await throwaway().exec('truncate members, bookings, points_entries, welcome_fingerprints, services, sub_services, packages, package_items, spaces, studio_packages, discounts, slots, closed_days restart identity cascade; update opening_hours set opens = 8, closes = 20')
}

/** Lets time pass, by moving everything on record into the past. */
export async function timePasses(interval: string): Promise<void> {
  await throwaway().query(
    `update bookings set created_at = created_at - $1::interval, updated_at = updated_at - $1::interval,
       done_at = done_at - $1::interval, cancelled_at = cancelled_at - $1::interval`,
    [interval],
  )
  await throwaway().query('update points_entries set created_at = created_at - $1::interval', [interval])
  await throwaway().query('update slots set expires_at = expires_at - $1::interval', [interval])
}

export async function addMember(id: string, phone: string) {
  const member = { id, name: id, email: `${id}@example.com`, phone, emailVerified: true }
  await db().insert(t.members).values(member)
  return member
}

/** A Requested Booking of LKR 100,000. Returns its id. */
export async function book(memberId: string | null, ref?: string): Promise<number> {
  const items = [{ name: 'Portraits', quantity: 1, original: 100000, final: 100000, discount: null }]
  const saved = await createBooking({ source: 'admin', ref, memberId, phone: null, items, total: 100000 })
  if (!saved) throw new Error('That reference is taken.')
  return saved.id
}
