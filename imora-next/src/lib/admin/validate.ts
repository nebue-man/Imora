// Checks what the shop owner types into Admin forms and turns it into clean
// catalog values, with a plain-English message per bad field.
import type { RewardLevel } from '../rewards/rules.ts'
import { isServiceSlug as isSlug, type Discount, type Package, type ServiceSlug, type SubService } from '../services/types.ts'

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> }

type Input = Record<string, unknown>

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const checked = (v: unknown) => v === 'on' || v === 'true' || v === true
const lines = (v: unknown) => str(v).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))

/** Whole LKR above zero. Commas allowed ("185,000"). */
export function parsePrice(raw: unknown): Parsed<number> {
  const s = str(raw).replace(/,/g, '')
  if (!/^\d+$/.test(s)) return { ok: false, errors: { price: 'Enter a whole amount in LKR, e.g. 25,000.' } }
  const n = Number(s)
  if (n <= 0) return { ok: false, errors: { price: 'The price must be more than 0.' } }
  return { ok: true, value: n }
}

/** A whole percentage from 1 to 100, or null. */
function parsePercent(raw: unknown): number | null {
  const n = /^\d+$/.test(str(raw)) ? Number(str(raw)) : 0
  return n >= 1 && n <= 100 ? n : null
}
const BAD_PERCENT = 'A percentage must be a whole number from 1 to 100.'

function requireName(input: Input, errors: Record<string, string>): string {
  const name = str(input.name)
  if (!name) errors.name = 'Give it a name.'
  else if (name.length > 120) errors.name = 'Keep the name under 120 characters.'
  return name
}

function requireService(input: Input, errors: Record<string, string>): ServiceSlug {
  const service = str(input.service)
  if (!isSlug(service)) errors.service = 'Choose one of the six services.'
  return service as ServiceSlug
}

export function parseSubService(input: Input): Parsed<Omit<SubService, 'id'>> {
  const errors: Record<string, string> = {}
  const service = requireService(input, errors)
  const name = requireName(input, errors)
  const price = parsePrice(input.price)
  if (!price.ok) Object.assign(errors, price.errors)
  if (Object.keys(errors).length || !price.ok) return { ok: false, errors }
  return {
    ok: true,
    value: {
      service, name, description: str(input.description), inclusions: lines(input.inclusions),
      price: price.value, repeatable: checked(input.repeatable), visible: checked(input.visible),
    },
  }
}

export function parsePackage(
  input: Input & { items?: { subServiceId: unknown; quantity: unknown }[] },
): Parsed<Omit<Package, 'id' | 'image'>> {
  const errors: Record<string, string> = {}
  const service = requireService(input, errors)
  const name = requireName(input, errors)
  const price = parsePrice(input.price)
  if (!price.ok) Object.assign(errors, price.errors)

  const items = (input.items ?? []).map((i) => ({ subServiceId: str(i.subServiceId), quantity: Number(str(i.quantity)) }))
  if (items.length === 0) errors.items = 'Pick at least one sub-service for the package.'
  else if (items.some((i) => !i.subServiceId || !Number.isInteger(i.quantity) || i.quantity < 1)) {
    errors.items = 'Each item needs a whole quantity of 1 or more.'
  }

  if (Object.keys(errors).length || !price.ok) return { ok: false, errors }
  return {
    ok: true,
    value: {
      service, name, description: str(input.description), inclusions: lines(input.inclusions),
      items, price: price.value, visible: checked(input.visible),
    },
  }
}

export function parseDiscount(input: Input & { targetIds?: unknown[] }): Parsed<Omit<Discount, 'id'>> {
  const errors: Record<string, string> = {}
  const name = requireName(input, errors)

  const kind = str(input.kind)
  let value = 0
  if (kind !== 'percent' && kind !== 'amount') {
    errors.kind = 'Choose percentage or fixed amount.'
  } else if (kind === 'percent') {
    const percent = parsePercent(input.value)
    if (percent) value = percent
    else errors.value = BAD_PERCENT
  } else {
    const amount = parsePrice(input.value)
    if (amount.ok) value = amount.value
    else errors.value = 'Enter a whole LKR amount above 0.'
  }

  let target: Discount['target'] | null = null
  const targetType = str(input.targetType)
  if (targetType === 'everything') {
    target = { type: 'everything' }
  } else if (targetType === 'service') {
    const service = str(input.targetService)
    if (isSlug(service)) target = { type: 'service', service }
    else errors.target = 'Choose which service this applies to.'
  } else if (targetType === 'subServices' || targetType === 'packages') {
    const ids = (input.targetIds ?? []).map(str).filter(Boolean)
    if (ids.length) target = { type: targetType, ids }
    else errors.target = `Pick at least one ${targetType === 'packages' ? 'package' : 'sub-service'}.`
  } else {
    errors.target = 'Choose what this discount applies to.'
  }

  const startsOn = str(input.startsOn)
  const endsOn = str(input.endsOn)
  if (startsOn && !isDay(startsOn)) errors.startsOn = 'Use a valid date.'
  if (endsOn && !isDay(endsOn)) errors.endsOn = 'Use a valid date.'
  if (startsOn && endsOn && isDay(startsOn) && isDay(endsOn) && endsOn < startsOn) {
    errors.endsOn = 'The end date can’t be before the start date.'
  }

  if (Object.keys(errors).length || !target) return { ok: false, errors }
  return {
    ok: true,
    value: {
      name, kind: kind as Discount['kind'], value, target,
      ...(startsOn ? { startsOn } : {}), ...(endsOn ? { endsOn } : {}),
      visible: checked(input.visible),
    },
  }
}

/** A Reward level: this many Points give this percentage off, up to a maximum in LKR. */
export function parseRewardLevel(input: Input): Parsed<Omit<RewardLevel, 'id'>> {
  const errors: Record<string, string> = {}
  const points = Number(str(input.points))
  if (!Number.isInteger(points) || points < 1 || points > 1000) errors.points = 'Enter a whole number of Points from 1 to 1,000.'
  const percent = parsePercent(input.percent)
  if (!percent) errors.percent = BAD_PERCENT
  const maxOff = parsePrice(input.maxOff)
  if (!maxOff.ok) errors.maxOff = 'Enter a whole LKR amount above 0.'
  if (Object.keys(errors).length || !maxOff.ok || !percent) return { ok: false, errors }
  return { ok: true, value: { points, percent, maxOff: maxOff.value } }
}

/** Photos must be https links on a host next.config.ts lets the site display:
 *  Vercel Blob (owner uploads) or Unsplash (the starter photos). Keep the two lists in step. */
export function isPhotoUrl(v: string): boolean {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && (u.hostname === 'images.unsplash.com' || u.hostname.endsWith('.public.blob.vercel-storage.com'))
  } catch {
    return false
  }
}

/** The six Services are fixed; the owner edits their texts and cover photo. */
export function parseService(input: Input): Parsed<{ summary: string; description: string; coverImage: string }> {
  const errors: Record<string, string> = {}
  const summary = str(input.summary)
  const description = str(input.description)
  const coverImage = str(input.coverImage)
  if (!summary) errors.summary = 'Write a short summary for the card.'
  if (!description) errors.description = 'Write a description for the service page.'
  if (!isPhotoUrl(coverImage)) errors.coverImage = 'Upload a cover photo.'
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { summary, description, coverImage } }
}
