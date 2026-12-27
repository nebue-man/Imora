import Image from 'next/image'
import Link from 'next/link'
import AddToBasket from '@/components/basket/AddToBasket'
import { formatDay } from '@/lib/services/day'
import { formatLKR, type PriceResult } from '@/lib/services/pricing'
import type { Discount } from '@/lib/services/types'
import type { ServicePageData } from '@/lib/services'

function describeDiscount(d: Discount): string {
  const amount = d.kind === 'percent' ? `${d.value}% off` : `${formatLKR(d.value)} off`
  const until = d.endsOn ? ` · until ${formatDay(d.endsOn)}` : ''
  return `${amount}${until}`
}

function Price({ pricing }: { pricing: PriceResult }) {
  if (!pricing.discount) return <span className="sp-price">{formatLKR(pricing.final)}</span>
  return (
    <span className="sp-price">
      <s aria-label={`was ${formatLKR(pricing.original)}`}>{formatLKR(pricing.original)}</s>
      {formatLKR(pricing.final)}
      <em>{pricing.discount.name}</em>
    </span>
  )
}

export default function ServicePageView({ data }: { data: ServicePageData }) {
  const { service, subServices, packages, discounts } = data

  return (
    <main className="sp">
      <section className="sp-hero">
        <Image src={service.coverImage} alt="" fill priority sizes="100vw" className="sp-hero-img" />
        <div className="sp-hero-scrim" />
        <div className="container sp-hero-in">
          <Link href="/photography#services" className="sp-back">&larr; All services</Link>
          <h1>{service.name}</h1>
          <p>{service.description}</p>
        </div>
      </section>

      {discounts.length > 0 && (
        <section className="sp-offers" aria-label="Current offers">
          <div className="container">
            {discounts.map((d) => (
              <div className="sp-offer" key={d.id}>
                <b>{d.name}</b>
                <span>{describeDiscount(d)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {packages.length > 0 && (
        <section className="sp-section">
          <div className="container">
            <div className="sp-head">
              <h2>Packages</h2>
              <p>Bundles put together by our team. Cheaper than booking each part on its own.</p>
            </div>
            <div className="sp-packages">
              {packages.map((p) => (
                <article className="sp-package" key={p.id}>
                  <div className="sp-package-top">
                    <h3>{p.name}</h3>
                    {p.savings > 0 && <span className="sp-save">Save {formatLKR(p.savings)}</span>}
                  </div>
                  <p className="sp-desc">{p.description}</p>
                  <ul className="sp-contents">
                    {p.contents.map((c) => (
                      <li key={c.name}>{c.quantity > 1 ? `${c.quantity} × ` : ''}{c.name}</li>
                    ))}
                    {p.inclusions.map((inc) => <li key={inc} className="sp-incl">{inc}</li>)}
                  </ul>
                  <div className="sp-buy">
                    <Price pricing={p.pricing} />
                    <AddToBasket kind="package" id={p.id} name={`${p.name} ${service.name} package`} repeatable={false} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="sp-section">
        <div className="container">
          <div className="sp-head">
            <h2>Book individually</h2>
            <p>Every part of the service on its own, at a fixed price.</p>
          </div>
          <ul className="sp-subs">
            {subServices.map((s) => (
              <li className="sp-sub" key={s.id}>
                <div>
                  <h3>{s.name}</h3>
                  <p className="sp-desc">{s.description}</p>
                  {s.inclusions.length > 0 && (
                    <p className="sp-incls">Includes: {s.inclusions.join(' · ')}</p>
                  )}
                </div>
                <div className="sp-buy">
                  <Price pricing={s.pricing} />
                  <AddToBasket kind="subService" id={s.id} name={s.name} repeatable={s.repeatable} />
                </div>
              </li>
            ))}
          </ul>
          <p className="sp-note">All prices are in Sri Lankan rupees and are final — no extra tax.</p>
          {service.slug === 'podcast' && (
            <p className="sp-note">
              Running your own session? Hire the <Link href="/studio/podcast-space" className="space-link">Podcast Space</Link>{' '}
              or the <Link href="/studio/audio-studio" className="space-link">Audio Studio</Link>.
            </p>
          )}
        </div>
      </section>
    </main>
  )
}
