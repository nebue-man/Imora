import Link from 'next/link'
import { logoutAction } from '@/lib/admin/actions'

/** Top bar for signed-in Admin pages. */
export function AdminBar({ email }: { email: string }) {
  return (
    <div className="ad-bar">
      <Link href="/admin" className="ad-brand">Imora Admin</Link>
      <nav className="ad-nav">
        <Link href="/admin/bookings">Bookings</Link>
        <Link href="/admin/calendar">Calendar</Link>
        <Link href="/admin/members">Members</Link>
        <Link href="/admin">Services &amp; Spaces</Link>
        <Link href="/admin/discounts">Discounts</Link>
        <Link href="/admin/rewards">Rewards</Link>
        <a href="/photography" target="_blank" rel="noopener">View site ↗</a>
      </nav>
      <form action={logoutAction} className="ad-logout">
        <span className="ad-who">{email}</span>
        <button type="submit" className="ad-btn ad-btn-quiet">Log out</button>
      </form>
    </div>
  )
}
