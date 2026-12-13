'use server'
// Everything the Admin can change. Each action re-checks the login itself:
// server actions are public endpoints, so the page guard alone isn't enough.
import { randomBytes } from 'node:crypto'
import { redirect } from 'next/navigation'
import { eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { isServiceSlug } from '@/lib/services'
import { logIn, logOut, requireAdmin } from './session'
import { isPhotoUrl, parseDiscount, parsePackage, parseService, parseSubService } from './validate'

/** errors: per field. error: one problem with the whole form. message: success note. */
export type FormState = { errors?: Record<string, string>; error?: string; message?: string } | undefined

const field = (fd: FormData) => (name: string) => {
  const v = fd.get(name)
  return typeof v === 'string' ? v : ''
}

/** A readable, unique id like "wedding-extra-hour-3fa9". */
function newId(prefix: string, name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'
  return `${prefix}-${slug}-${randomBytes(2).toString('hex')}`
}

// ── Login ────────────────────────────────────────────────────────────────

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const f = field(fd)
  const result = await logIn(f('email'), f('password'))
  if (!result.ok) return { error: result.message }
  redirect('/admin')
}

export async function logoutAction() {
  await logOut()
  redirect('/admin/login')
}

// ── Services (the six are fixed; texts and cover photo are editable) ─────

export async function saveService(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  if (!isServiceSlug(slug)) return { error: 'Unknown service.' }
  const f = field(fd)
  const parsed = parseService({ summary: f('summary'), description: f('description'), coverImage: f('coverImage') })
  if (!parsed.ok) return { errors: parsed.errors }
  await db().update(t.services).set(parsed.value).where(eq(t.services.slug, slug))
  return { message: 'Saved. It’s live on the site now.' }
}

// ── Sub-services ─────────────────────────────────────────────────────────

export async function saveSubService(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const f = field(fd)
  const parsed = parseSubService({
    service: f('service'), name: f('name'), description: f('description'), inclusions: f('inclusions'),
    price: f('price'), repeatable: f('repeatable'), visible: f('visible'),
  })
  if (!parsed.ok) return { errors: parsed.errors }
  if (id) {
    await db().update(t.subServices).set(parsed.value).where(eq(t.subServices.id, id))
  } else {
    await db().insert(t.subServices).values({ id: newId(parsed.value.service, parsed.value.name), ...parsed.value })
  }
  redirect(`/admin/services/${parsed.value.service}?saved=1`)
}

// ── Packages ─────────────────────────────────────────────────────────────

export async function savePackage(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const f = field(fd)
  // Each ticked sub-service arrives as "item" with its quantity in "qty-<id>".
  const items = fd.getAll('item').map(String).map((subServiceId) => ({ subServiceId, quantity: f(`qty-${subServiceId}`) || '1' }))
  const parsed = parsePackage({
    service: f('service'), name: f('name'), description: f('description'), inclusions: f('inclusions'),
    price: f('price'), visible: f('visible'), items,
  })
  const image = f('image').trim()
  const imageError = image && !isPhotoUrl(image) ? { image: 'Upload the photo again.' } : null
  if (!parsed.ok) return { errors: { ...parsed.errors, ...imageError } }
  if (imageError) return { errors: imageError }

  const { items: pkgItems, ...pkg } = parsed.value
  // Something may have been deleted in another tab since this form opened.
  const ids = pkgItems.map((i) => i.subServiceId)
  const found = await db().select({ id: t.subServices.id }).from(t.subServices).where(inArray(t.subServices.id, ids))
  if (found.length !== new Set(ids).size) {
    return { errors: { items: 'One of the ticked sub-services no longer exists. Reload the page and pick again.' } }
  }
  if (id && !(await db().select({ id: t.packages.id }).from(t.packages).where(eq(t.packages.id, id))).length) {
    return { error: 'This package was deleted in the meantime. Go back and add it again.' }
  }
  const row = { ...pkg, image: image || null }
  const pkgId = id ?? newId(pkg.service, pkg.name)
  // neon-http has no interactive transactions; batch runs these as one transaction.
  const d = db()
  await d.batch([
    id ? d.update(t.packages).set(row).where(eq(t.packages.id, id)) : d.insert(t.packages).values({ id: pkgId, ...row }),
    d.delete(t.packageItems).where(eq(t.packageItems.packageId, pkgId)),
    d.insert(t.packageItems).values(pkgItems.map((i, n) => ({ packageId: pkgId, ...i, sort: n }))),
  ])
  redirect(`/admin/services/${pkg.service}?saved=1`)
}

// ── Discounts ────────────────────────────────────────────────────────────

export async function saveDiscount(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const f = field(fd)
  const targetType = f('targetType')
  const parsed = parseDiscount({
    name: f('name'), kind: f('kind'), value: f('value'), targetType, targetService: f('targetService'),
    targetIds: fd.getAll(`targetIds-${targetType}`).map(String),
    startsOn: f('startsOn'), endsOn: f('endsOn'), visible: f('visible'),
  })
  if (!parsed.ok) return { errors: parsed.errors }
  const row = { ...parsed.value, startsOn: parsed.value.startsOn ?? null, endsOn: parsed.value.endsOn ?? null }
  if (id) await db().update(t.discounts).set(row).where(eq(t.discounts.id, id))
  else await db().insert(t.discounts).values({ id: newId('discount', row.name), ...row })
  redirect('/admin/discounts?saved=1')
}

// ── Visible / Hidden and Delete (shared by the lists) ───────────────────

export type ItemKind = 'subService' | 'package' | 'discount'

const tableFor = (kind: ItemKind) =>
  kind === 'subService' ? t.subServices : kind === 'package' ? t.packages : t.discounts

export async function setVisible(kind: ItemKind, id: string, visible: boolean): Promise<void> {
  await requireAdmin()
  const table = tableFor(kind)
  await db().update(table).set({ visible }).where(eq(table.id, id))
}

export async function deleteItem(kind: ItemKind, id: string): Promise<{ message?: string }> {
  await requireAdmin()
  if (kind === 'subService') {
    const inPackages = await db()
      .select({ name: t.packages.name })
      .from(t.packageItems)
      .innerJoin(t.packages, eq(t.packageItems.packageId, t.packages.id))
      .where(eq(t.packageItems.subServiceId, id))
    if (inPackages.length) {
      return { message: `It’s part of ${inPackages.map((p) => p.name).join(', ')}. Remove it from those packages first, or hide it instead.` }
    }
  }
  const table = tableFor(kind)
  await db().delete(table).where(eq(table.id, id))

  // Take it out of any Discount that named it. A Discount left pointing at
  // nothing is hidden, so the owner sees it needs new targets.
  if (kind !== 'discount') {
    const targetType = kind === 'subService' ? 'subServices' : 'packages'
    for (const d of await db().select().from(t.discounts)) {
      if (d.target.type !== targetType || !d.target.ids.includes(id)) continue
      const ids = d.target.ids.filter((x) => x !== id)
      await db().update(t.discounts)
        .set({ target: { type: targetType, ids }, ...(ids.length ? {} : { visible: false }) })
        .where(eq(t.discounts.id, d.id))
    }
  }
  return {}
}
