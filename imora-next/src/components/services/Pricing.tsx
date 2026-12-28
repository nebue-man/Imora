import { formatDay } from '@/lib/services/day'
import { formatLKR, type PriceResult } from '@/lib/services/pricing'
import type { Discount } from '@/lib/services/types'

// How Service pages and Space pages show a Price and the Discounts on now.

function describeDiscount(d: Discount, hourly?: Discount | null): string {
  const amount = d.kind === 'percent' ? `${d.value}% off` : `${formatLKR(d.value)} off${d.id === hourly?.id ? ' each hour or Studio package' : ''}`
  const until = d.endsOn ? ` · until ${formatDay(d.endsOn)}` : ''
  return `${amount}${until}`
}

/** `per` is what the Price is for, e.g. "per hour". */
export function Price({ pricing, per }: { pricing: PriceResult; per?: string }) {
  const unit = per && <small>{per}</small>
  if (!pricing.discount) return <span className="sp-price">{formatLKR(pricing.final)} {unit}</span>
  return (
    <span className="sp-price">
      <s aria-label={`was ${formatLKR(pricing.original)}`}>{formatLKR(pricing.original)}</s>
      {formatLKR(pricing.final)} {unit}
      <em>{pricing.discount.name}</em>
    </span>
  )
}

/** `hourly` is the Discount on a Space's Hourly price: a fixed amount comes off every hour, so the offer says so. */
export function Offers({ discounts, hourly }: { discounts: Discount[]; hourly?: Discount | null }) {
  if (!discounts.length) return null
  return (
    <section className="sp-offers" aria-label="Current offers">
      <div className="container">
        {discounts.map((d) => (
          <div className="sp-offer" key={d.id}>
            <b>{d.name}</b>
            <span>{describeDiscount(d, hourly)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
