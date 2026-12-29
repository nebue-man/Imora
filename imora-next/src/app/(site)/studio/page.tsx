import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import StudioCta from '@/components/studio/StudioCta'
import { waHref } from '@/lib/constants'
import { formatLKR } from '@/lib/services/pricing'
import { COVER_POSITION, getSpaces, SPACE_KIND } from '@/lib/spaces'

export const metadata: Metadata = {
  title: 'Studio Services: four Spaces to hire | Imora',
  description: 'Hire the Infinity Wall Studio, the Audio Recording Studio, IMORA Resonance for podcasts or IMORA Chromatic for colour backdrops, by the hour or as a package. In Sri Lanka.',
}

// Rendered on every request, so Admin edits and Discounts show up immediately.
export const dynamic = 'force-dynamic'

export default async function StudioPage() {
  const spaces = await getSpaces()
  return (
    <main>
      <section className="spaces" aria-labelledby="spaces-title">
        <h1 id="spaces-title" className="spaces-title">Studio Services</h1>
        <div className="spaces-row">
          {spaces.map((s) => (
            <Link className="space-panel" href={`/studio/${s.slug}`} key={s.slug}>
              <Image src={s.photos[0]} alt="" fill priority style={{ objectPosition: COVER_POSITION[s.coverFocus] }} sizes="(max-width: 900px) 100vw, 50vw" />
              <div className="space-panel-in">
                {SPACE_KIND[s.slug] && <span className="space-panel-kind">{SPACE_KIND[s.slug]}</span>}
                <h2>{s.name}</h2>
                <div className="space-panel-more">
                  <div>
                    <p>{s.summary}</p>
                    <p className="space-panel-price">{s.hourly.discount && <><s aria-label={`was ${formatLKR(s.hourly.original)}`}>{formatLKR(s.hourly.original)}</s>{' '}</>}{formatLKR(s.hourly.final)} per hour</p>
                  </div>
                </div>
                <span className="space-panel-go">See the Space <span aria-hidden="true">→</span></span>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <StudioCta
        title={<>Not sure which<br />Space fits?</>}
        href={waHref("Hi Imora, I'd like to hire a Space at the studio. Which one fits my shoot or recording?")}
      />
    </main>
  )
}
