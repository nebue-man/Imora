// Pricing rules for Service pages. See docs/service-pages-plan.md ("Money rules").
// Only type imports here, so Node can run the tests without a bundler.
import type { Day, Discount, Package, Priceable, SubService } from './types.ts'

const grouping = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Formats a fixed LKR price, e.g. 250000 → "LKR 250,000". */
export function formatLKR(amount: number): string {
  return `LKR ${grouping.format(amount)}`
}

/**
 * "Save LKR X" for a Package: what its Sub-services would cost bought
 * separately, minus the Package price — both at the prices visitors see,
 * i.e. after each one's best active Discount. Never negative.
 */
export function packageSavings(
  pkg: Package,
  subServices: SubService[],
  discounts: Discount[] = [],
  today: Day = '',
): number {
  const separately = pkg.items.reduce((sum, item) => {
    const s = subServices.find((x) => x.id === item.subServiceId)
    if (!s) return sum
    const each = priceFor({ kind: 'subService', ...s }, discounts, today).final
    return sum + each * item.quantity
  }, 0)
  const packagePrice = priceFor({ kind: 'package', ...pkg }, discounts, today).final
  return Math.max(0, separately - packagePrice)
}

export interface PriceResult {
  original: number
  final: number
  /** The Discount applied, or null when none applies. */
  discount: Discount | null
}

/** Visible, and today falls within its optional start/end days (inclusive). */
export function isActive(d: Discount, today: Day): boolean {
  if (!d.visible) return false
  if (d.startsOn && today < d.startsOn) return false
  if (d.endsOn && today > d.endsOn) return false
  return true
}

function applies(d: Discount, item: Priceable): boolean {
  switch (d.target.type) {
    case 'everything':
      return true
    case 'service':
      // A Package follows the Service page it is on (item.service).
      return 'service' in item && d.target.service === item.service
    case 'subServices':
      return item.kind === 'subService' && d.target.ids.includes(item.id)
    case 'packages':
      return item.kind === 'package' && d.target.ids.includes(item.id)
    case 'space':
      return 'space' in item && d.target.space === item.space
    case 'studioPackages':
      return item.kind === 'studioPackage' && d.target.ids.includes(item.id)
  }
}

function reduce(price: number, d: Discount): number {
  const reduced = d.kind === 'percent' ? Math.round(price * (1 - d.value / 100)) : price - d.value
  return Math.max(0, reduced)
}

/** The price of an item, or of one hour in a Space, after its best active Discount. */
export function priceFor(item: Priceable, discounts: Discount[], today: Day): PriceResult {
  let best: PriceResult = { original: item.price, final: item.price, discount: null }
  for (const d of discounts) {
    if (!isActive(d, today) || !applies(d, item)) continue
    const final = reduce(item.price, d)
    if (final < best.final) best = { original: item.price, final, discount: d }
  }
  return best
}
