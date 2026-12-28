import Image from 'next/image'
import Link from 'next/link'
import { waHref } from '@/lib/constants'
import { Offers, Price } from '@/components/services/Pricing'
import { COVER_POSITION, MIN_HOURS, spaceEnquiry, type SpacePageData, type SpaceSlug } from '@/lib/spaces'
import PodcastSetup from './PodcastSetup'
import SpaceViewerLazy from './SpaceViewerLazy'
import StudioCta from './StudioCta'

/** Spaces where a customer may really want Imora's team to run the session. */
const RUN_BY_US: Partial<Record<SpaceSlug, string>> = {
  'audio-studio': 'Want an engineer to record and mix it for you?',
  'podcast-space': 'Want our team to record and edit it for you?',
}

function AskLink({ href, about }: { href: string; about: string }) {
  return (
    <a className="btn space-ask" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Ask on WhatsApp about ${about}`}>
      Ask on WhatsApp
    </a>
  )
}

export default function SpacePageView({ data }: { data: SpacePageData }) {
  const { space, packages, opening, discounts } = data
  const [cover, ...photos] = space.photos
  const runByUs = RUN_BY_US[space.slug]

  return (
    <main className="sp">
      <section className="sp-hero">
        <Image src={cover} alt="" fill priority sizes="100vw" className="sp-hero-img" style={{ objectPosition: COVER_POSITION[space.coverFocus] }} />
        <div className="sp-hero-scrim space-scrim" />
        <div className="container sp-hero-in">
          <Link href="/studio" className="sp-back">&larr; All Spaces</Link>
          <h1>{space.name}</h1>
          <p>{space.description}</p>
        </div>
      </section>

      <Offers discounts={discounts} hourly={space.hourly.discount} />

      <section className="sp-section">
        <div className="container">
          <div className="sp-head">
            <h2>Hire it</h2>
            <p>{opening} The shortest hire is {MIN_HOURS} hours.</p>
          </div>
          <div className="sp-packages">
            <article className="sp-package">
              <h3>By the hour</h3>
              <p className="sp-desc">Pick your own hours.{space.inclusions.length > 0 && ' These come with every hire:'}</p>
              <ul className="sp-contents">
                {space.inclusions.map((inc) => <li key={inc}>{inc}</li>)}
              </ul>
              <div className="sp-buy">
                <Price pricing={space.hourly} per="per hour" />
                <AskLink href={waHref(spaceEnquiry(space))} about={`${space.name} by the hour`} />
              </div>
            </article>
            {packages.map((p) => (
              <article className="sp-package" key={p.id}>
                <h3>{p.name}</h3>
                <p className="sp-desc">{p.hours} hours, with everything in an hourly hire{p.inclusions.length > 0 ? ', plus:' : '.'}</p>
                <ul className="sp-contents">
                  {p.inclusions.map((inc) => <li key={inc}>{inc}</li>)}
                </ul>
                <div className="sp-buy">
                  <Price pricing={p.pricing} />
                  <AskLink href={waHref(spaceEnquiry(space, p))} about={`the ${space.name} ${p.name} package`} />
                </div>
              </article>
            ))}
          </div>
          <p className="sp-note">
            All prices are in Sri Lankan rupees and are final, with no extra tax. We&rsquo;ll confirm your time on WhatsApp.
          </p>
          {runByUs && (
            <p className="sp-note">
              {runByUs} <Link href="/photography/podcast" className="space-link">See Podcast &amp; Audio Production</Link>
            </p>
          )}
        </div>
      </section>

      {photos.length > 0 && (
        <section className="sp-section" aria-label={`Photos of the ${space.name}`}>
          <div className="container sp-photos">
            {photos.map((url, i) => (
              <div className="sp-photo" key={url}>
                <Image src={url} alt={`${space.name}, photo ${i + 2}`} fill sizes="(max-width: 900px) 100vw, 50vw" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="sp-section room">
        <div className="container">
          <div className="room-head">
            <h2>Look around.</h2>
            <p>Drag to turn, scroll to zoom. This is a simple 3D model, not a photo of the Space.</p>
          </div>
          <SpaceViewerLazy slug={space.slug} />
        </div>
      </section>

      {space.slug === 'podcast-space' && <PodcastSetup />}

      <StudioCta title={<>Ready to hire<br />the {space.name}?</>} href={waHref(spaceEnquiry(space))} />
    </main>
  )
}
