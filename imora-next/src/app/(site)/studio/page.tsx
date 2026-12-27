import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import StudioCta from '@/components/studio/StudioCta'
import { waHref } from '@/lib/constants'
import { formatLKR } from '@/lib/services/pricing'
import { getSpaces } from '@/lib/spaces'

export const metadata: Metadata = {
  title: 'Studio Services: four Spaces to hire | Imora',
  description: 'Hire the Infinity Room, Audio Studio, Podcast Space or Color Wall at Imora in Sri Lanka, by the hour or as a package.',
}

export default function StudioPage() {
  return (
    <main>
      <section className="spaces" aria-labelledby="spaces-title">
        <h1 id="spaces-title" className="spaces-title">Studio Services</h1>
        <div className="spaces-row">
          {getSpaces().map((s) => (
            <Link className="space-panel" href={`/studio/${s.slug}`} key={s.slug}>
              <Image src={s.coverImage} alt="" fill priority style={{ objectPosition: s.coverFocus }} sizes="(max-width: 900px) 100vw, 50vw" />
              <div className="space-panel-in">
                <h2>{s.name}</h2>
                <div className="space-panel-more">
                  <div>
                    <p>{s.summary}</p>
                    <p className="space-panel-price">{formatLKR(s.hourlyPrice)} per hour</p>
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
