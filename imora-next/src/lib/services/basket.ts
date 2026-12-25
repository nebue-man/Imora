// The Basket: what a visitor has picked across Service pages, before sending
// it as one Booking over WhatsApp. See docs/service-pages-plan.md.
import { rewardLabel, totalAfter, type PickedReward } from '../rewards/rules.ts'
import { formatLKR, isActive, priceFor } from './pricing.ts'
import type { Catalog, Day, Discount } from './types.ts'

export type LineKind = 'subService' | 'package'

/** What the browser stores: references only, never prices. */
export interface BasketLine {
  kind: LineKind
  id: string
  quantity: number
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
  | { type: 'add'; kind: LineKind; id: string; repeatable: boolean }
  | { type: 'setQuantity'; kind: LineKind; id: string; quantity: number }
  | { type: 'remove'; kind: LineKind; id: string }
  | { type: 'clear' }
  /** Swap in a whole list, e.g. loaded from storage or pruned after a price refresh. */
  | { type: 'replace'; lines: BasketLine[] }

const same = (l: BasketLine, kind: LineKind, id: string) => l.kind === kind && l.id === id

export function basketReducer(state: BasketState, action: BasketAction): BasketState {
  switch (action.type) {
    case 'add': {
      const existing = state.lines.find((l) => same(l, action.kind, action.id))
      if (!existing) {
        return { lines: [...state.lines, { kind: action.kind, id: action.id, quantity: 1 }] }
      }
      if (!action.repeatable || action.kind === 'package') return state
      return {
        lines: state.lines.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + 1) } : l)),
      }
    }
    case 'setQuantity': {
      const quantity = clampQuantity(action.quantity)
      return {
        lines: state.lines.map((l) => (same(l, action.kind, action.id) ? { ...l, quantity } : l)),
      }
    }
    case 'remove':
      return { lines: state.lines.filter((l) => !same(l, action.kind, action.id)) }
    case 'clear':
      return { lines: [] }
    case 'replace':
      return { lines: action.lines.map((l) => ({ ...l, quantity: clampQuantity(l.quantity) })) }
  }
}

export interface ResolvedLine extends BasketLine {
  /** Display name, e.g. "Extra hour of coverage" or "Signature Wedding package". */
  name: string
  repeatable: boolean
  lineOriginal: number
  lineFinal: number
  discount: Discount | null
}

export interface ResolvedBasket {
  items: ResolvedLine[]
  total: number
  /** Saved lines that were dropped because the item is hidden or deleted. */
  dropped: number
  /** The cleaned-up lines to store back. */
  lines: BasketLine[]
}

/**
 * Prices saved Basket lines at today's prices and Discounts. Lines for hidden
 * or deleted items are dropped and counted; one-off items are kept at 1.
 */
export function resolveBasket(lines: BasketLine[], catalog: Catalog, today: Day): ResolvedBasket {
  const discounts = catalog.discounts.filter((d) => isActive(d, today))
  const items: ResolvedLine[] = []
  let dropped = 0

  for (const line of lines) {
    let name: string
    let repeatable: boolean
    let unit

    if (line.kind === 'subService') {
      const s = catalog.subServices.find((x) => x.id === line.id && x.visible)
      if (!s) { dropped++; continue }
      name = s.name
      repeatable = s.repeatable
      unit = priceFor({ kind: 'subService', ...s }, discounts, today)
    } else {
      const p = catalog.packages.find((x) => x.id === line.id && x.visible)
      if (!p) { dropped++; continue }
      const service = catalog.services.find((x) => x.slug === p.service)
      name = `${p.name} ${service?.name ?? ''} package`.replace(/\s+/g, ' ')
      repeatable = false
      unit = priceFor({ kind: 'package', ...p }, discounts, today)
    }

    const quantity = repeatable ? clampQuantity(line.quantity) : 1
    items.push({
      kind: line.kind, id: line.id, quantity, name, repeatable,
      lineOriginal: unit.original * quantity,
      lineFinal: unit.final * quantity,
      discount: unit.discount,
    })
  }

  return {
    items,
    total: items.reduce((sum, i) => sum + i.lineFinal, 0),
    dropped,
    lines: items.map(({ kind, id, quantity }) => ({ kind, id, quantity })),
  }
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
    const base = `• ${i.name}${qty} — ${formatLKR(i.lineOriginal)}`
    return i.discount ? `${base} (${discountLabel(i.discount)}: ${formatLKR(i.lineFinal)})` : base
  })
  if (reward) rows.push(`Reward (${rewardLabel(reward)}): −${formatLKR(reward.off)}`)
  const lines = ["Hi Imora, I'd like to book:", ...rows, `Total: ${formatLKR(totalAfter(basket.total, reward))}`, 'Preferred date: ___']
  if (ref) lines.push(`Booking ref: ${ref}`)
  return lines.join('\n')
}
