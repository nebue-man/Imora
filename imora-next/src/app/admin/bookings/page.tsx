import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { listBookings } from '@/lib/bookings/db'
import { totalText } from '@/lib/bookings/record'
import { AUTO_CLOSE_DAYS, SLOTS_LABEL, slotsStatus, SOURCE_LABEL, STATE_LABEL, type BookingState } from '@/lib/bookings/rules'
import { whenText } from '@/lib/calendar/rules'
import { HOLD_HOURS } from '@/lib/calendar/times'
import { displayPhone } from '@/lib/members/phone'
import { AdminBar } from '@/components/admin/AdminBar'

const TABS: Array<[BookingState | 'all', string]> = [['requested', 'Requested'], ['done', 'Job done'], ['cancelled', 'Cancelled'], ['all', 'All']]
const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' })

export default async function BookingsAdminPage({ searchParams }: { searchParams: Promise<{ state?: string; q?: string }> }) {
  const admin = await requireAdmin()
  const { state: stateParam, q = '' } = await searchParams
  const state = TABS.some(([s]) => s === stateParam) ? (stateParam as BookingState | 'all') : 'requested'
  const rows = await listBookings(q ? 'all' : state, q)
  const now = new Date()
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
          A Booking is saved each time someone sends their Basket; the WhatsApp message carries its reference (IM-…).
          Studio time is held for {HOLD_HOURS} hours, so Confirm it before then. Add plain WhatsApp chats by hand, and phone bookings for a Space in the <Link href="/admin/calendar" className="ad-link">Calendar</Link>.{' '}
          Requested Bookings with no activity for {AUTO_CLOSE_DAYS} days close themselves.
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
            {rows.map(({ booking: b, member, slots }) => {
              const time = slotsStatus(b.state, slots, now)
              return (
              <li key={b.id} className={b.state === 'cancelled' ? 'is-hidden' : ''}>
                <Link href={`/admin/bookings/${b.id}`} className="ad-item">
                  <strong>
                    {b.ref} · {totalText(b) ?? 'Price to agree'} <em className={`ad-badge ad-state-${b.state}`}>{STATE_LABEL[b.state]}</em>
                    {time && <em className={`ad-badge ad-slots-${time}`}>{SLOTS_LABEL[time]}</em>}
                  </strong>
                  <span>
                    {when.format(b.createdAt)} · {SOURCE_LABEL[b.source]} ·{' '}
                    {member ? `Member: ${member.name}` : b.customerName || (b.phone ? displayPhone(b.phone) : 'No Member yet')}
                  </span>
                  <span>{b.items.map((i) => (i.quantity > 1 ? `${i.name} ×${i.quantity}` : i.name)).join(', ')}</span>
                  {slots.length > 0 && <span>{slots.map(whenText).join(' · ')}</span>}
                </Link>
              </li>
              )
            })}
          </ul>
        )}
      </main>
    </>
  )
}
