// Developer commands for the database. Reads DATABASE_URL from .env.local.
//
//   npm run db:setup                    create/upgrade tables, then load the starter catalog and the
//                                       starter Spaces, each only if there are none
//   npm run db:replace-catalog -- --yes wipe the catalog tables and load the starter catalog (live too)
//   npm run db:password -- owner@x.com  create the Admin login, or reset its password (also unlocks it
//                                       and signs out every device)
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline'
import { neon } from '@neondatabase/serverless'
import { count, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/neon-http'
import { migrate } from 'drizzle-orm/neon-http/migrator'
import * as t from '../src/lib/db/schema.ts'
import { catalog } from '../src/lib/services/catalog.ts'
import { hashPassword } from '../src/lib/admin/auth.ts'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Put it in imora-next/.env.local first.')
  process.exit(1)
}
const db = drizzle(neon(url), { schema: t })

// Inserts for the starter catalog, skipping empty tables (an insert with no rows is an error).
function starterInserts() {
  const items = catalog.packages.flatMap((p) => p.items.map((i, sort) => ({ packageId: p.id, ...i, sort })))
  return [
    db.insert(t.services).values(catalog.services.map((s, sort) => ({ ...s, sort }))),
    ...(catalog.subServices.length ? [db.insert(t.subServices).values(catalog.subServices.map((s, sort) => ({ ...s, sort })))] : []),
    ...(catalog.packages.length
      ? [db.insert(t.packages).values(catalog.packages.map(({ items: _i, image, ...p }, sort) => ({ ...p, image: image ?? null, sort })))]
      : []),
    ...(items.length ? [db.insert(t.packageItems).values(items)] : []),
    ...(catalog.discounts.length
      ? [db.insert(t.discounts).values(catalog.discounts.map((d) => ({ ...d, startsOn: d.startsOn ?? null, endsOn: d.endsOn ?? null })))]
      : []),
  ]
}

/** The four Spaces and their Studio packages, only when there are none: the owner's edits are never overwritten. */
async function addMissingSpaces() {
  const [{ n }] = await db.select({ n: count() }).from(t.spaces)
  if (n > 0) {
    console.log('✓ Spaces already have data — left as they are.')
    return
  }
  await runBatch([
    db.insert(t.spaces).values(catalog.spaces.map((s, sort) => ({ ...s, sort }))),
    db.insert(t.studioPackages).values(catalog.studioPackages),
  ])
  console.log(`✓ Loaded the starter Spaces: ${catalog.spaces.length}, with ${catalog.studioPackages.length} studio packages. (Placeholder prices — edit them in /admin.)`)
}

// neon-http runs a batch as one transaction: all of it happens, or none.
type Query = Parameters<typeof db.batch>[0][number]
async function runBatch(queries: Query[]) {
  await db.batch(queries as [Query, ...Query[]])
}

async function setup() {
  await migrate(db, { migrationsFolder: 'drizzle' })
  console.log('✓ Tables are up to date.')
  await addMissingSpaces()
  const [{ n }] = await db.select({ n: count() }).from(t.services)
  if (n > 0) {
    console.log('✓ Catalog already has data — left as it is.')
    return
  }
  await runBatch(starterInserts())
  console.log(
    `✓ Loaded the starter catalog: ${catalog.services.length} services, ${catalog.subServices.length} sub-services, ` +
      `${catalog.packages.length} packages, ${catalog.discounts.length} discounts. (Placeholder prices — edit them in /admin.)`,
  )
}

// Wipes every catalog table (Services, Sub-services, Packages, Discounts) and loads
// the starter catalog. Spaces, Admin logins and sessions are kept, but Discounts on Spaces go too. One batch, so it either
// all happens or none of it does. Live and local share the database: this changes
// the live site at once.
async function replaceCatalog() {
  if (!process.argv.includes('--yes')) {
    console.error('This deletes every Service, Sub-service, Package and Discount, on live too.')
    console.error('Run it again with --yes to go ahead:  npm run db:replace-catalog -- --yes')
    process.exit(1)
  }
  await migrate(db, { migrationsFolder: 'drizzle' })
  await addMissingSpaces()
  await runBatch([
    db.delete(t.packageItems),
    db.delete(t.packages),
    db.delete(t.discounts),
    db.delete(t.subServices),
    db.delete(t.services),
    ...starterInserts(),
  ])
  console.log(
    `✓ Catalog replaced: ${catalog.services.length} services, ${catalog.subServices.length} sub-services, ` +
      `${catalog.packages.length} packages, ${catalog.discounts.length} discounts.`,
  )
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: stdin, output: stdout, terminal: true })
    const write = (rl as unknown as { _writeToOutput: (s: string) => void })
    let asked = false
    write._writeToOutput = (s: string) => {
      if (!asked) { stdout.write(s); asked = true } else if (s.includes('\n')) stdout.write('\n')
    }
    rl.question(question, (answer) => { rl.close(); resolve(answer) })
  })
}

async function setPassword(emailArg: string | undefined) {
  const email = emailArg?.trim().toLowerCase()
  if (!email || !email.includes('@')) {
    console.error('Usage: npm run db:password -- owner@example.com')
    process.exit(1)
  }
  const pw = await askHidden(`New password for ${email} (12+ characters): `)
  if (pw.length < 12) {
    console.error('Too short — use at least 12 characters.')
    process.exit(1)
  }
  if ((await askHidden('Type it again: ')) !== pw) {
    console.error('The two passwords didn’t match. Nothing changed.')
    process.exit(1)
  }
  const passwordHash = await hashPassword(pw)
  const [existing] = await db.select({ id: t.admins.id }).from(t.admins).where(eq(t.admins.email, email))
  if (existing) {
    await db.update(t.admins).set({ passwordHash, failedAttempts: 0, lockedUntil: null }).where(eq(t.admins.id, existing.id))
    await db.delete(t.sessions).where(eq(t.sessions.adminId, existing.id))
    console.log(`✓ Password reset for ${email}. It’s unlocked and signed out everywhere.`)
  } else {
    await db.insert(t.admins).values({ email, passwordHash })
    console.log(`✓ Admin login created for ${email}. Sign in at /admin.`)
  }
}

const [command, arg] = process.argv.slice(2)
if (command === 'setup') await setup()
else if (command === 'password') await setPassword(arg)
else if (command === 'replace-catalog') await replaceCatalog()
else {
  console.error('Commands: setup | password <email> | replace-catalog --yes')
  process.exit(1)
}
