import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Header from '@/components/shared/Header'
import Footer from '@/components/shared/Footer'
import CtaSection from '@/components/photography/CtaSection'
import ServicePageView from '@/components/services/ServicePageView'
import { getServicePage, isServiceSlug } from '@/lib/services'

// Rendered on every request, so a Discount disappears the moment it ends
// (Colombo time) and, from Stage 3, Admin edits show up immediately.
// Unknown slugs are a 404 (see isServiceSlug below).
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ service: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service } = await params
  if (!isServiceSlug(service)) return {}
  const data = await getServicePage(service)
  if (!data) return {}
  return {
    title: `${data.service.name} — packages & services | Imora`,
    description: data.service.description,
  }
}

const navItems = [
  { label: 'Work', href: '/photography#work' },
  { label: 'Services', href: '/photography#services' },
  { label: 'Video', href: '/photography#video' },
  { label: 'Studio Hire', href: '/studio' },
  { label: 'Account', href: '/account' },
]

export default async function ServicePage({ params }: Props) {
  const { service } = await params
  if (!isServiceSlug(service)) notFound()
  const data = await getServicePage(service)
  if (!data) notFound()

  return (
    <>
      <Header navItems={navItems} ctaLabel="Let's Talk" ctaHref="#contact" />
      <div className="page-solid">
        <ServicePageView data={data} />
        <CtaSection />
        <Footer
          tagline="Photography, video, podcast and audio, post-production, social media and live events — based in Sri Lanka."
          colTwoTitle="Services"
          colTwoLinks={[
            { label: 'All services', href: '/photography#services' },
            { label: 'Selected work', href: '/photography#work' },
            { label: 'Video Production', href: '/photography/video' },
          ]}
          copyright="© 2026 Imora Photography Studio. All rights reserved."
          subtitle="Photography & Videography"
        />
      </div>
    </>
  )
}
