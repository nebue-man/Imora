import Image from 'next/image'
import Link from 'next/link'
import AddToBasket from '@/components/basket/AddToBasket'
import type { ServicePageData } from '@/lib/services'

export default function ServicePageView({ data }: { data: ServicePageData }) {
  const { service, subServices, packages } = data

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

      {packages.length > 0 && (
        <section className="sp-section">
          <div className="container">
            <div className="sp-head">
              <h2>Packages</h2>
              <p>Bundles put together by our team, so you can book it all in one go.</p>
            </div>
            <div className="sp-packages">
              {packages.map((p) => (
                <article className="sp-package" key={p.id}>
                  <h3>{p.name}</h3>
                  <p className="sp-desc">{p.description}</p>
                  <ul className="sp-contents">
                    {p.contents.map((c) => (
                      <li key={c.name}>{c.quantity > 1 ? `${c.quantity} × ` : ''}{c.name}</li>
                    ))}
                    {p.inclusions.map((inc) => <li key={inc} className="sp-incl">{inc}</li>)}
                  </ul>
                  <div className="sp-buy">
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
            <p>Pick only the parts you need.</p>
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
                  <AddToBasket kind="subService" id={s.id} name={s.name} repeatable={s.repeatable} />
                </div>
              </li>
            ))}
          </ul>
          <p className="sp-note">Add what you need to your basket and send it to us on WhatsApp. We&rsquo;ll reply with the price.</p>
          {service.slug === 'podcast' && (
            <p className="sp-note">
              Running your own session? Hire <Link href="/studio/podcast-space" className="space-link">IMORA Resonance</Link>, our podcast studio,{' '}
              or the <Link href="/studio/audio-studio" className="space-link">Audio Recording Studio</Link>.
            </p>
          )}
        </div>
      </section>
    </main>
  )
}
