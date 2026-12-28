'use server'
// The Admin login and the Catalog forms; the changes themselves are in catalog.ts. Each action re-checks the login itself:
// server actions are public endpoints, so the page guard alone isn't enough.
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { studioHours } from '@/lib/calendar/db'
import { longestHire } from '@/lib/calendar/rules'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { isServiceSlug } from '@/lib/services'
import { isSpaceSlug } from '@/lib/spaces/types'
import * as catalog from './catalog'
import type { ItemKind } from './catalog'
import { logIn, logOut, requireAdmin } from './session'
import { isPhotoUrl, parseDiscount, parsePackage, parseService, parseSpace, parseStudioPackage, parseSubService } from './validate'

/** errors: per field. error: one problem with the whole form. message: success note. */
export type FormState = { errors?: Record<string, string>; error?: string; message?: string } | undefined

const field = (fd: FormData) => (name: string) => {
  const v = fd.get(name)
  return typeof v === 'string' ? v : ''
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
  const problem = await catalog.saveSubService(id, parsed.value)
  if (problem) return problem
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

  const problem = await catalog.savePackage(id, { ...parsed.value, image })
  if (problem) return problem
  redirect(`/admin/services/${parsed.value.service}?saved=1`)
}

// ── Spaces (the four are fixed; what is in them is editable) ────────────

export async function saveSpace(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  if (!isSpaceSlug(slug)) return { error: 'Unknown Space.' }
  const f = field(fd)
  const parsed = parseSpace({
    summary: f('summary'), description: f('description'), inclusions: f('inclusions'), hourlyPrice: f('hourlyPrice'),
    photos: fd.getAll('photos'), coverFocus: f('coverFocus'), uploading: f('uploading'),
  })
  if (!parsed.ok) return { errors: parsed.errors }
  return (await catalog.saveSpace(slug, parsed.value)) ?? { message: 'Saved. It’s live on the site now.' }
}

export async function saveStudioPackage(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const f = field(fd)
  const longest = longestHire(await studioHours())
  const parsed = parseStudioPackage({
    space: f('space'), name: f('name'), hours: f('hours'), inclusions: f('inclusions'), price: f('price'), visible: f('visible'),
  }, longest)
  if (!parsed.ok) return { errors: parsed.errors }
  const problem = await catalog.saveStudioPackage(id, parsed.value)
  if (problem) return problem
  redirect(`/admin/spaces/${parsed.value.space}?saved=1`)
}

// ── Discounts ────────────────────────────────────────────────────────────

export async function saveDiscount(id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const f = field(fd)
  const targetType = f('targetType')
  const parsed = parseDiscount({
    name: f('name'), kind: f('kind'), value: f('value'), targetType, targetService: f('targetService'), targetSpace: f('targetSpace'),
    targetIds: fd.getAll(`targetIds-${targetType}`).map(String),
    startsOn: f('startsOn'), endsOn: f('endsOn'), visible: f('visible'),
  })
  if (!parsed.ok) return { errors: parsed.errors }
  const problem = await catalog.saveDiscount(id, parsed.value)
  if (problem) return problem
  redirect('/admin/discounts?saved=1')
}

// ── Visible / Hidden and Delete (shared by the lists) ───────────────────

export async function setVisible(kind: ItemKind, id: string, visible: boolean): Promise<{ message?: string }> {
  await requireAdmin()
  return catalog.setVisible(kind, id, visible)
}

export async function deleteItem(kind: ItemKind, id: string): Promise<{ message?: string }> {
  await requireAdmin()
  return catalog.deleteItem(kind, id)
}
