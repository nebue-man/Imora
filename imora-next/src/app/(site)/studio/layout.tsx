import Header from '@/components/shared/Header'
import Footer from '@/components/shared/Footer'
import { getSpaces } from '@/lib/spaces'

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
          colTwoLinks={getSpaces().map((s) => ({ label: s.name, href: `/studio/${s.slug}` }))}
          copyright="© 2026 Imora. All rights reserved."
          subtitle="Studio Services"
        />
      </div>
    </>
  )
}
