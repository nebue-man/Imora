'use client'
import dynamic from 'next/dynamic'
import Preloader from '@/components/ui/Preloader'
import Header from '@/components/shared/Header'
import KeyFactsSection from '@/components/photography/KeyFactsSection'
import HorizontalWorkSection from '@/components/photography/HorizontalWorkSection'
import FramesInMotionSection from '@/components/photography/FramesInMotionSection'
import VideoSection from '@/components/photography/VideoSection'
import CtaSection from '@/components/photography/CtaSection'
import Footer from '@/components/shared/Footer'

const StoneSection = dynamic(
  () => import('@/components/photography/StoneSection'),
  { ssr: false }
)

const navItems = [
  { label: 'Work', href: '#work' },
  { label: 'Services', href: '#services' },
  { label: 'Video', href: '#video' },
  { label: 'Studio Hire', href: '/studio' },
]

export default function PhotographyPage() {
  return (
    <>
      <Preloader />
      <Header navItems={navItems} ctaLabel="Let's Talk" ctaHref="#contact" />

      <div className="page-solid">
        <StoneSection />
        <KeyFactsSection />
        <HorizontalWorkSection />
        <FramesInMotionSection />
        <VideoSection />
        <CtaSection />
        <Footer
          tagline="Photography and film for weddings, portraits, product, events and brands — based in India, shooting worldwide."
          colTwoTitle="Work"
          colTwoLinks={[
            { label: 'What We Shoot', href: '#work' },
            { label: 'Services', href: '#services' },
            { label: 'Videography', href: '#video' },
          ]}
          copyright="© 2026 Imora Photography Studio. All rights reserved."
          subtitle="Photography & Videography"
        />
      </div>
    </>
  )
}
