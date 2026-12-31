'use client'
import Preloader from '@/components/ui/Preloader'
import Header from '@/components/shared/Header'
// Imported normally, not via next/dynamic: it's the first section and 340vh
// tall, so it must be in the page before the pinned sections below it
// (Selected work, Frames in Motion) measure their scroll positions.
import StoneSection, { type ServiceCard } from '@/components/photography/StoneSection'
import KeyFactsSection from '@/components/photography/KeyFactsSection'
import HorizontalWorkSection from '@/components/photography/HorizontalWorkSection'
import FramesInMotionSection from '@/components/photography/FramesInMotionSection'
import VideoSection from '@/components/photography/VideoSection'
import MemorySection from '@/components/photography/MemorySection'
import Footer from '@/components/shared/Footer'

const navItems = [
  { label: 'Work', href: '#work' },
  { label: 'Services', href: '#services' },
  { label: 'Video', href: '#video' },
  { label: 'Studio Hire', href: '/studio' },
  { label: 'Account', href: '/account' },
]

export default function PhotographyView({ services }: { services: ServiceCard[] }) {
  return (
    <>
      <Preloader />
      <Header navItems={navItems} ctaLabel="Let's Talk" ctaHref="#contact" />

      <div className="page-solid">
        <StoneSection services={services} />
        <KeyFactsSection />
        <HorizontalWorkSection />
        <FramesInMotionSection />
        <VideoSection />
        <MemorySection />
        <Footer
          tagline="Photography, video, podcast and audio, post-production, social media and live events — based in Sri Lanka."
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
