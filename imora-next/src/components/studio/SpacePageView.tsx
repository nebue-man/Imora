import Image from 'next/image'
import Link from 'next/link'
import { waHref } from '@/lib/constants'
import { Offers } from '@/components/services/Pricing'
import { MAX_DAYS_AHEAD } from '@/lib/calendar/rules'
import { COVER_POSITION, hoursText, MIN_HOURS, spaceEnquiry, theSpace, type SpacePageData, type SpaceSlug } from '@/lib/spaces'
import { formatLKR } from '@/lib/services/pricing'
import { ADDONS } from '@/lib/spaces/addons'
import HireSpace from './HireSpace'
import PodcastSetup from './PodcastSetup'
import SpaceViewerLazy from './SpaceViewerLazy'
import StudioCta from './StudioCta'

/** Spaces where a customer may really want Imora's team to run the session. */
const RUN_BY_US: Partial<Record<SpaceSlug, string>> = {
  'audio-studio': 'Want an engineer to record and mix it for you?',
  'podcast-space': 'Want our team to record and edit it for you?',
}

export default function SpacePageView({ data }: { data: SpacePageData }) {
  const { space, packages, opening, discounts } = data
  const [cover, ...photos] = space.photos
  const runByUs = RUN_BY_US[space.slug]
  const addons = ADDONS[space.slug] ?? []
  const askHref = waHref(spaceEnquiry(space))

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
            <p>{opening} The shortest hire is {hoursText(MIN_HOURS)}. Book from one day to {MAX_DAYS_AHEAD} days ahead.</p>
          </div>
          <HireSpace space={space} packages={packages} askHref={askHref} />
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

      {addons.length > 0 && (
        <section className="sp-section" id="add-ons">
          <div className="container">
            <div className="sp-head">
              <h2>Add-ons</h2>
              <p>Extras you can have with your hire.</p>
            </div>
            <ul className="sp-subs sp-addons">
              {addons.map((a) => (
                <li className="sp-sub" key={a.name}>
                  <div>
                    <h3>{a.name}</h3>
                    <p className="sp-desc">{a.description}</p>
                  </div>
                  <p className="sp-price">{formatLKR(a.price)} <small>{a.per}</small></p>
                </li>
              ))}
            </ul>
            <p className="sp-note">
              Want one of these? <a href={askHref} target="_blank" rel="noopener noreferrer" className="space-link">Ask us on WhatsApp</a> and we&rsquo;ll add it to your booking.
            </p>
          </div>
        </section>
      )}

      {photos.length > 0 && (
        <section className="sp-section" aria-label={`Photos of ${theSpace(space.name)}`}>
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

      <StudioCta title={<>Ready to hire<br />{theSpace(space.name)}?</>} href={askHref} />
    </main>
  )
}
