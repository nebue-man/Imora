// The Basket: what a visitor has picked across Service and Space pages, before sending
// it as one Booking over WhatsApp. See docs/service-pages-plan.md and studio-spaces-plan.md.
import { whenText, type SlotTime } from '../calendar/rules.ts'
import { rewardLabel, totalAfter, type PickedReward } from '../rewards/rules.ts'
import { hoursText } from '../spaces/types.ts'
import { isDay } from './day.ts'
import { formatLKR, isActive, priceFor, type PriceResult } from './pricing.ts'
import type { BasketCatalog, Day, Discount, Priceable } from './types.ts'

export type LineKind = Priceable['kind']

/** When a Space is hired, on its Basket line. */
export type LineTime = Pick<SlotTime, 'day' | 'startHour' | 'endHour'>

/** What the browser stores: references only, never prices. */
export interface BasketLine {
  kind: LineKind
  /** For a Space by the hour, the Space's own slug. */
  id: string
  quantity: number
  /** Only for a Space, by the hour or as a Studio package: each time is its own line. */
  time?: LineTime
}

/** Tells the lines of a Basket apart. */
export const lineKey = ({ kind, id, time }: Pick<BasketLine, 'kind' | 'id' | 'time'>) => [kind, id, ...(time ? [time.day, time.startHour] : [])].join(':')

const isHour = (h: unknown) => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 24

function asTime(input: unknown): LineTime | null {
  const { day, startHour, endHour } = (input ?? {}) as LineTime
  if (typeof day !== 'string' || !isDay(day) || !isHour(startHour) || !isHour(endHour) || endHour <= startHour) return null
  return { day, startHour, endHour }
}

/** A line from the browser's storage or a request, or null if it isn't one. The quantity is for the caller to check. */
export function asLine(input: unknown): BasketLine | null {
  if (!input || typeof input !== 'object') return null
  const { kind, id, quantity, time } = input as BasketLine
  if (typeof id !== 'string' || typeof quantity !== 'number') return null
  if (kind === 'subService' || kind === 'package') return { kind, id, quantity }
  const when = asTime(time)
  return (kind === 'spaceHour' || kind === 'studioPackage') && when ? { kind, id, quantity: 1, time: when } : null
}

/** The most of one item in a Basket. The server refuses more, so the browser stops here too. */
export const MAX_QUANTITY = 999

const clampQuantity = (n: number) => Math.min(MAX_QUANTITY, Math.max(1, Math.floor(n)))

/**
 * What a typed or pasted quantity means, and the text the box should then show. An empty
 * box or 0 is no quantity yet; `capped` says it was over the limit. "1.5" is 1, not 15.
 */
export function typedQuantity(input: string): { text: string; quantity: number | null; capped: boolean } {
  const digits = input.replace(/[,\s]/g, '').match(/\d+/)?.[0] ?? ''
  const n = Number(digits)
  if (n === 0) return { text: digits && '0', quantity: null, capped: false }
  const quantity = clampQuantity(n)
  return { text: String(quantity), quantity, capped: n > MAX_QUANTITY }
}

export interface BasketState {
  lines: BasketLine[]
}

export type BasketAction =
  | { type: 'add'; kind: LineKind; id: string; repeatable: boolean; time?: LineTime }
  | { type: 'setQuantity'; key: string; quantity: number }
  | { type: 'setTime'; key: string; time: LineTime }
  | { type: 'remove'; key: string }
  | { type: 'clear' }
  /** Swap in a whole list, e.g. loaded from storage or pruned after a price refresh. */
  | { type: 'replace'; lines: BasketLine[] }

export function basketReducer(state: BasketState, action: BasketAction): BasketState {
  switch (action.type) {
    case 'add': {
      const { kind, id, time } = action
      const existing = state.lines.find((l) => lineKey(l) === lineKey(action))
      if (!existing) return { lines: [...state.lines, { kind, id, quantity: 1, ...(time && { time }) }] }
      if (!action.repeatable || kind !== 'subService') return state
      return {
        lines: state.lines.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + 1) } : l)),
      }
    }
    case 'setQuantity': {
      const quantity = clampQuantity(action.quantity)
      return {
        lines: state.lines.map((l) => (lineKey(l) === action.key ? { ...l, quantity } : l)),
      }
    }
    case 'setTime':
      return { lines: state.lines.map((l) => (lineKey(l) === action.key ? { ...l, time: action.time } : l)) }
    case 'remove':
      return { lines: state.lines.filter((l) => lineKey(l) !== action.key) }
    case 'clear':
      return { lines: [] }
    case 'replace':
      return { lines: action.lines.map((l) => ({ ...l, quantity: clampQuantity(l.quantity) })) }
  }
}

export interface ResolvedLine extends BasketLine {
  key: string
  /** Display name, e.g. "Extra hour of coverage" or "Signature Wedding package". */
  name: string
  repeatable: boolean
  /** The Space and time to keep, for a line that hires one. */
  slot: SlotTime | null
  /** Null for a Sub-service or Package: those have no Price on the site. */
  lineOriginal: number | null
  lineFinal: number | null
  discount: Discount | null
}

export interface ResolvedBasket {
  items: ResolvedLine[]
  /** Of the items that have a Price. */
  total: number
  /** Saved lines that were dropped because the item is hidden or deleted. */
  dropped: number
  /** The cleaned-up lines to store back. */
  lines: BasketLine[]
}

/**
 * Prices the Spaces in a saved Basket at today's prices and Discounts; Services have no
 * Price here, it is agreed on WhatsApp. Lines for hidden
 * or deleted items, and for days gone by, are dropped and counted; one-off items
 * are kept at 1. Whether a Space is still free then is up to the calendar.
 */
export function resolveBasket(lines: BasketLine[], catalog: BasketCatalog, today: Day): ResolvedBasket {
  const discounts = catalog.discounts.filter((d) => isActive(d, today))
  const items: ResolvedLine[] = []
  let dropped = 0

  for (const line of lines) {
    let name: string
    let repeatable = false
    let unit: PriceResult | null = null
    let hours = 1
    let slot: SlotTime | null = null

    if (line.kind === 'subService') {
      const s = catalog.subServices.find((x) => x.id === line.id && x.visible)
      if (!s) { dropped++; continue }
      name = s.name
      repeatable = s.repeatable
    } else if (line.kind === 'package') {
      const p = catalog.packages.find((x) => x.id === line.id && x.visible)
      if (!p) { dropped++; continue }
      const service = catalog.services.find((x) => x.slug === p.service)
      name = `${p.name} ${service?.name ?? ''} package`.replace(/\s+/g, ' ')
    } else {
      const { time } = line
      const pkg = line.kind === 'studioPackage' ? catalog.studioPackages.find((x) => x.id === line.id && x.visible) : null
      const space = catalog.spaces.find((x) => x.slug === (pkg?.space ?? line.id))
      const length = time ? time.endHour - time.startHour : 0
      // A Studio package whose hours the owner has changed is not the one that was picked.
      if (!time || time.day < today || !space || (line.kind === 'studioPackage' && pkg?.hours !== length)) { dropped++; continue }
      slot = { space: space.slug, ...time }
      if (pkg) {
        name = `${space.name}, ${pkg.name} package`
        unit = priceFor({ kind: 'studioPackage', ...pkg }, discounts, today)
      } else {
        name = `${space.name}, ${hoursText(length)}`
        unit = priceFor({ kind: 'spaceHour', space: space.slug, price: space.hourlyPrice }, discounts, today)
        hours = length
      }
    }

    const quantity = repeatable ? clampQuantity(line.quantity) : 1
    items.push({
      kind: line.kind, id: line.id, quantity, ...(line.time && { time: line.time }), key: lineKey(line), name, repeatable, slot,
      lineOriginal: unit && unit.original * hours,
      lineFinal: unit && unit.final * hours,
      discount: unit?.discount ?? null,
    })
  }

  return {
    items,
    total: items.reduce((sum, i) => sum + (i.lineFinal ?? 0), 0),
    dropped,
    lines: items.map(({ kind, id, quantity, time }) => ({ kind, id, quantity, ...(time && { time }) })),
  }
}

/** Which of a Basket's items have a Price: its Spaces do, its Services don't. */
export function pricedPart({ items }: Pick<ResolvedBasket, 'items'>): 'all' | 'some' | 'none' {
  const priced = items.filter((i) => i.lineFinal !== null).length
  return priced === 0 ? 'none' : priced === items.length ? 'all' : 'some'
}

/** How a Discount reads to visitors, e.g. "Early-bird −10%". */
export function discountLabel(d: Discount): string {
  return d.kind === 'percent' ? `${d.name} −${d.value}%` : `${d.name} −${formatLKR(d.value)}`
}

/**
 * The WhatsApp message for a Booking. The visitor can still edit it before sending.
 * `ref` is the saved Booking's reference, so the Shop owner can find it in /admin.
 */
export function bookingMessage(basket: ResolvedBasket, ref?: string, reward?: PickedReward | null): string {
  const rows = basket.items.map((i) => {
    const qty = i.quantity > 1 ? ` ×${i.quantity}` : ''
    const base = `• ${i.name}${qty}${i.slot ? `, ${whenText(i.slot)}` : ''}${i.lineOriginal === null ? '' : ` — ${formatLKR(i.lineOriginal)}`}`
    return i.discount && i.lineFinal !== null ? `${base} (${discountLabel(i.discount)}: ${formatLKR(i.lineFinal)})` : base
  })
  if (reward) rows.push(`Reward (${rewardLabel(reward)}): −${formatLKR(reward.off)}`)
  const lines = ["Hi Imora, I'd like to book:", ...rows]
  const part = pricedPart(basket)
  if (part !== 'none') lines.push(`${part === 'all' ? 'Total' : 'Studio total'}: ${formatLKR(totalAfter(basket.total, reward))}`)
  // A Space already has its time.
  if (basket.items.some((i) => !i.slot)) lines.push('Preferred date: ___')
  if (ref) lines.push(`Booking ref: ${ref}`)
  return lines.join('\n')
}
