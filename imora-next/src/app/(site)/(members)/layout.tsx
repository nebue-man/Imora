import type { Metadata } from 'next'
import Header from '@/components/shared/Header'
import './members.css'

// Join, sign-in, password and account pages. Kept out of search results;
// the privacy page sets its own metadata so it can be found.
export const metadata: Metadata = { robots: { index: false, follow: false } }

const navItems = [
  { label: 'Photography', href: '/photography' },
  { label: 'Studio Hire', href: '/studio' },
]

export default function MembersLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header navItems={navItems} ctaLabel="My account" ctaHref="/account" />
      <main className="mb-page page-solid">{children}</main>
    </>
  )
}
