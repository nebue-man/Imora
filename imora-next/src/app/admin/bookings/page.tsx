import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { closeStaleBookings, listBookings } from '@/lib/bookings/db'
import { AUTO_CLOSE_DAYS, SOURCE_LABEL, STATE_LABEL, type BookingState } from '@/lib/bookings/rules'
import { displayPhone } from '@/lib/members/phone'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'

const TABS: Array<[BookingState | 'all', string]> = [['requested', 'Requested'], ['done', 'Job done'], ['cancelled', 'Cancelled'], ['all', 'All']]
const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' })

export default async function BookingsAdminPage({ searchParams }: { searchParams: Promise<{ state?: string; q?: string }> }) {
  const admin = await requireAdmin()
  const { state: stateParam, q = '' } = await searchParams
  const state = TABS.some(([s]) => s === stateParam) ? (stateParam as BookingState | 'all') : 'requested'
  await closeStaleBookings()
  const rows = await listBookings(q ? 'all' : state, q)
  const tabHref = (s: string) => `/admin/bookings?state=${s}`

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <div className="ad-section-head">
          <h1>Bookings</h1>
          <Link href="/admin/bookings/new" className="ad-btn ad-btn-primary">+ Add by hand</Link>
        </div>
        <p className="ad-hint">
          A Booking is saved each time someone presses “Send booking on WhatsApp”; the message carries its reference (IM-…).
          Add Studio Hire and plain WhatsApp chats by hand. Requested Bookings with no activity for {AUTO_CLOSE_DAYS} days close themselves.
        </p>

        <form className="ad-search" role="search" action="/admin/bookings">
          <input name="q" defaultValue={q} placeholder="Reference, phone number or name" aria-label="Find a Booking" />
          <button type="submit" className="ad-btn">Find</button>
        </form>

        {!q && (
          <nav className="ad-tabs" aria-label="Booking state">
            {TABS.map(([s, label]) => (
              <Link key={s} href={tabHref(s)} aria-current={s === state ? 'page' : undefined}>{label}</Link>
            ))}
          </nav>
        )}
        {q && <p className="ad-hint">Results for “{q}” in every state. <Link className="ad-link" href="/admin/bookings">Clear</Link></p>}

        {rows.length === 0 ? (
          <p className="ad-hint">No Bookings here.</p>
        ) : (
          <ul className="ad-list">
            {rows.map(({ booking: b, member }) => (
              <li key={b.id} className={b.state === 'cancelled' ? 'is-hidden' : ''}>
                <Link href={`/admin/bookings/${b.id}`} className="ad-item">
                  <strong>
                    {b.ref} · {formatLKR(b.total)} <em className={`ad-badge ad-state-${b.state}`}>{STATE_LABEL[b.state]}</em>
                  </strong>
                  <span>
                    {when.format(b.createdAt)} · {SOURCE_LABEL[b.source]} ·{' '}
                    {member ? `Member: ${member.name}` : b.customerName || (b.phone ? displayPhone(b.phone) : 'No Member yet')}
                  </span>
                  <span>{b.items.map((i) => (i.quantity > 1 ? `${i.name} ×${i.quantity}` : i.name)).join(', ')}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
