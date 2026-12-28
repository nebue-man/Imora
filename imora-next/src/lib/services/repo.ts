// Loads the live Catalog from the database. Without DATABASE_URL (local
// development before setup) it falls back to the placeholder file; in
// production a missing database is an error, so placeholder prices never go live.
import { asc } from 'drizzle-orm'
import { db, hasDatabase } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { catalog as placeholder } from './catalog.ts'
import type { Catalog } from './types.ts'

let warned = false

export async function loadCatalog(): Promise<Catalog> {
  if (!hasDatabase()) {
    if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is not set in production.')
    if (!warned) {
      console.warn('[imora] DATABASE_URL not set — using the placeholder catalog.')
      warned = true
    }
    return placeholder
  }

  const d = db()
  const [services, subServices, packages, items, spaces, studioPackages, discounts] = await Promise.all([
    d.select().from(t.services).orderBy(asc(t.services.sort)),
    d.select().from(t.subServices).orderBy(asc(t.subServices.sort), asc(t.subServices.name)),
    d.select().from(t.packages).orderBy(asc(t.packages.sort), asc(t.packages.name)),
    d.select().from(t.packageItems).orderBy(asc(t.packageItems.sort)),
    d.select().from(t.spaces).orderBy(asc(t.spaces.sort)),
    d.select().from(t.studioPackages).orderBy(asc(t.studioPackages.hours), asc(t.studioPackages.price), asc(t.studioPackages.name)),
    d.select().from(t.discounts),
  ])

  return {
    services: services.map(({ sort: _s, ...s }) => s),
    subServices: subServices.map(({ sort: _s, ...s }) => s),
    packages: packages.map(({ sort: _s, image, ...p }) => ({
      ...p,
      ...(image ? { image } : {}),
      items: items.filter((i) => i.packageId === p.id).map((i) => ({ subServiceId: i.subServiceId, quantity: i.quantity })),
    })),
    spaces: spaces.map(({ sort: _s, ...s }) => s),
    studioPackages,
    discounts: discounts.map(({ startsOn, endsOn, ...d }) => ({
      ...d,
      ...(startsOn ? { startsOn } : {}),
      ...(endsOn ? { endsOn } : {}),
    })),
  }
}

/** What visitors may see: visible items only. Used by the Basket's /api/catalog. */
export function publicCatalog(c: Catalog): Catalog {
  return {
    services: c.services,
    subServices: c.subServices.filter((s) => s.visible),
    packages: c.packages.filter((p) => p.visible),
    spaces: c.spaces,
    studioPackages: c.studioPackages.filter((p) => p.visible),
    discounts: c.discounts.filter((d) => d.visible),
  }
}
