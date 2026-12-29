import Header from '@/components/shared/Header'
import Footer from '@/components/shared/Footer'

const navItems = [
  { label: 'All Spaces', href: '/studio' },
  { label: 'Photo & Video', href: '/photography' },
  { label: 'Account', href: '/account' },
]

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header navItems={navItems} ctaLabel="Hire a Space" ctaHref="#contact" />
      <div className="page-solid">
        {children}
        <Footer
          tagline="Studio Services: four Spaces to hire for photos, video, audio and podcasts. Based in Sri Lanka."
          colTwoTitle="Spaces"
          colTwoLinks={[
            { label: 'Infinity Wall Studio', href: '/studio/infinity-room' },
            { label: 'Audio Recording Studio', href: '/studio/audio-studio' },
            { label: 'IMORA Resonance', href: '/studio/podcast-space' },
            { label: 'IMORA Chromatic', href: '/studio/color-wall' },
          ]}
          copyright="© 2026 Imora. All rights reserved."
          subtitle="Studio Services"
        />
      </div>
    </>
  )
}
