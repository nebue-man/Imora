import 'server-only'
// Saving, hiding and deleting what's in the Catalog. The Admin login and the form
// checks come first, in actions.ts and validate.ts.
import { randomBytes } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db, isStillUsed } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { Catalog, Discount, Package, SubService } from '../services/types.ts'
import type { Space, SpaceSlug, StudioPackage } from '../spaces/types.ts'

type PricedKind = 'subService' | 'package' | 'studioPackage'
export type ItemKind = PricedKind | 'discount'
/** Why nothing was saved, for the form to show; null if it was saved. */
export type Problem = { errors?: Record<string, string>; error?: string } | null

const gone = (what: string) => `This ${what} was deleted in the meantime. Go back and add it again.`

async function allExist(table: typeof t.subServices | typeof t.packages | typeof t.studioPackages, ids: string[]): Promise<boolean> {
  const found = await db().select({ id: table.id }).from(table).where(inArray(table.id, ids))
  return found.length === new Set(ids).size
}

const tickedGone = (what: string) => `One of the ticked ${what} no longer exists. Reload the page and pick again.`

/** A readable, unique id like "wedding-extra-hour-3fa9". */
function newId(prefix: string, name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'
  return `${prefix}-${slug}-${randomBytes(2).toString('hex')}`
}

export async function saveSubService(id: string | null, value: Omit<SubService, 'id'>): Promise<Problem> {
  if (id) {
    const rows = await db().update(t.subServices).set(value).where(eq(t.subServices.id, id)).returning({ id: t.subServices.id })
    return rows.length ? null : { error: gone('sub-service') }
  }
  await db().insert(t.subServices).values({ id: newId(value.service, value.name), ...value })
  return null
}

export async function savePackage(id: string | null, { items, image, ...pkg }: Omit<Package, 'id'>): Promise<Problem> {
  // Something may have been deleted in another tab since this form opened.
  if (!(await allExist(t.subServices, items.map((i) => i.subServiceId)))) return { errors: { items: tickedGone('sub-services') } }
  if (id && !(await db().select({ id: t.packages.id }).from(t.packages).where(eq(t.packages.id, id))).length) {
    return { error: gone('package') }
  }
  const row = { ...pkg, image: image || null }
  const pkgId = id ?? newId(pkg.service, pkg.name)
  // neon-http has no interactive transactions; batch runs these as one transaction.
  const d = db()
  await d.batch([
    id ? d.update(t.packages).set(row).where(eq(t.packages.id, id)) : d.insert(t.packages).values({ id: pkgId, ...row }),
    d.delete(t.packageItems).where(eq(t.packageItems.packageId, pkgId)),
    d.insert(t.packageItems).values(items.map((i, n) => ({ packageId: pkgId, ...i, sort: n }))),
  ])
  return null
}

export async function saveSpace(slug: SpaceSlug, value: Omit<Space, 'slug' | 'name'>): Promise<Problem> {
  const rows = await db().update(t.spaces).set(value).where(eq(t.spaces.slug, slug)).returning({ slug: t.spaces.slug })
  return rows.length ? null : { error: 'This Space isn’t set up in the database yet, so nothing was saved.' }
}

export async function saveStudioPackage(id: string | null, value: Omit<StudioPackage, 'id'>): Promise<Problem> {
  if (id) {
    const rows = await db().update(t.studioPackages).set(value).where(eq(t.studioPackages.id, id)).returning({ id: t.studioPackages.id })
    return rows.length ? null : { error: gone('studio package') }
  }
  await db().insert(t.studioPackages).values({ id: newId(value.space, value.name), ...value })
  return null
}

export async function saveDiscount(id: string | null, value: Omit<Discount, 'id'>): Promise<Problem> {
  const { target } = value
  if (target.type === 'subServices' && !(await allExist(t.subServices, target.ids))) return { errors: { target: tickedGone('sub-services') } }
  if (target.type === 'packages' && !(await allExist(t.packages, target.ids))) return { errors: { target: tickedGone('packages') } }
  if (target.type === 'studioPackages' && !(await allExist(t.studioPackages, target.ids))) return { errors: { target: tickedGone('studio packages') } }
  const row = { ...value, startsOn: value.startsOn ?? null, endsOn: value.endsOn ?? null }
  if (id) {
    const rows = await db().update(t.discounts).set(row).where(eq(t.discounts.id, id)).returning({ id: t.discounts.id })
    return rows.length ? null : { error: gone('discount') }
  }
  await db().insert(t.discounts).values({ id: newId('discount', row.name), ...row })
  return null
}

const tableFor = (kind: ItemKind) =>
  ({ subService: t.subServices, package: t.packages, studioPackage: t.studioPackages, discount: t.discounts })[kind]

export async function setVisible(kind: ItemKind, id: string, visible: boolean): Promise<{ message?: string }> {
  const table = tableFor(kind)
  const rows = await db().update(table).set({ visible }).where(eq(table.id, id)).returning({ id: table.id })
  return rows.length ? {} : { message: 'This was deleted in the meantime. Reload the page.' }
}

/** The kind of Discount target that lists items of this kind. */
const targetTypeFor = (kind: PricedKind) => `${kind}s` as const

/**
 * Deletes an item and takes it out of any Discount that named it, together or not at
 * all. A Discount left pointing at nothing is hidden (hiddenByDeleting says which).
 */
export async function deleteItem(kind: ItemKind, id: string): Promise<{ message?: string }> {
  const d = db()
  const table = tableFor(kind)
  const remove = d.delete(table).where(eq(table.id, id))
  if (kind === 'discount') {
    await remove
    return {}
  }
  const left = sql`(${t.discounts.target}->'ids') - ${id}::text`
  try {
    await d.batch([
      remove,
      d.update(t.discounts)
        .set({
          target: sql`jsonb_set(${t.discounts.target}, '{ids}', ${left})`,
          visible: sql`${t.discounts.visible} and jsonb_array_length(${left}) > 0`,
        })
        .where(and(sql`${t.discounts.target}->>'type' = ${targetTypeFor(kind)}`, sql`${t.discounts.target}->'ids' @> to_jsonb(${id}::text)`)),
    ])
    return {}
  } catch (e) {
    if (kind !== 'subService' || !isStillUsed(e)) throw e
  }
  const inPackages = await d
    .select({ name: t.packages.name })
    .from(t.packageItems)
    .innerJoin(t.packages, eq(t.packageItems.packageId, t.packages.id))
    .where(eq(t.packageItems.subServiceId, id))
  if (!inPackages.length) return { message: 'A package used it a moment ago. Try again.' }
  return { message: `It’s part of ${inPackages.map((p) => p.name).join(', ')}. Remove it from those packages first, or hide it instead.` }
}

/** Names of the Discounts that deleting this item would hide: visible ones that apply to it and nothing else. */
export function hiddenByDeleting(c: Pick<Catalog, 'discounts' | 'packages'>, kind: PricedKind, id: string): string[] {
  // One that's part of a Package can't be deleted.
  if (kind === 'subService' && c.packages.some((p) => p.items.some((i) => i.subServiceId === id))) return []
  return c.discounts
    .filter(({ visible, target }) => visible && target.type === targetTypeFor(kind) && 'ids' in target && target.ids.length > 0 && target.ids.every((x) => x === id))
    .map((d) => d.name)
}
