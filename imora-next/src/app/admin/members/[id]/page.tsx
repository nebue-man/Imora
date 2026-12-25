import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { adjustPointsAction, changePhoneAction } from '@/lib/bookings/actions'
import { bookingsForMember, closeStaleBookings, getMember } from '@/lib/bookings/db'
import { STATE_LABEL } from '@/lib/bookings/rules'
import { MAX_ADJUSTMENT } from '@/lib/bookings/validate'
import { displayPhone } from '@/lib/members/phone'
import { pointsHistory } from '@/lib/members/rewards-db'
import { pointsStanding } from '@/lib/rewards/db'
import { formatDay } from '@/lib/services/day'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { TextField } from '@/components/admin/fields'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' })

export default async function MemberAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin()
  const { id } = await params
  const member = await getMember(id)
  if (!member) notFound()
  await closeStaleBookings()
  // First, so Points that expire now are already in the history below.
  const { available, held, lastDay } = await pointsStanding(id)
  const [history, bookings] = await Promise.all([pointsHistory(id), bookingsForMember(id)])

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin/members" className="ad-back">← Members</Link></p>
        <h1>{member.name}</h1>
        <dl className="ad-facts">
          <dt>Points</dt><dd><b>{available}</b>{held > 0 && ` to use, and ${held} held for open Bookings`}{lastDay && ` · expire after ${formatDay(lastDay)}`}</dd>
          <dt>WhatsApp</dt><dd>{displayPhone(member.phone)}</dd>
          <dt>Email</dt><dd>{member.email}{!member.emailVerified && ' (not confirmed yet)'}</dd>
          <dt>Offers by email</dt><dd>{member.offers ? 'Yes' : 'No'}</dd>
          <dt>Joined</dt><dd>{day.format(member.createdAt)}</dd>
        </dl>

        <section className="ad-section" aria-labelledby="h-bookings">
          <div className="ad-section-head">
            <h2 id="h-bookings">Bookings</h2>
            <Link href={`/admin/bookings/new?member=${member.id}`} className="ad-btn">+ Add by hand</Link>
          </div>
          {bookings.length === 0 ? <p className="ad-hint">No Bookings yet.</p> : (
            <ul className="ad-list">
              {bookings.map((b) => (
                <li key={b.id} className={b.state === 'cancelled' ? 'is-hidden' : ''}>
                  <Link href={`/admin/bookings/${b.id}`} className="ad-item">
                    <strong>{b.ref} · {formatLKR(b.total)} <em className={`ad-badge ad-state-${b.state}`}>{STATE_LABEL[b.state]}</em></strong>
                    <span>{day.format(b.createdAt)} · {b.items.map((i) => i.name).join(', ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-section" aria-labelledby="h-history">
          <h2 id="h-history">Points history</h2>
          {history.length === 0 ? <p className="ad-hint">No Points yet.</p> : (
            <ul className="ad-lines">
              {history.map((e) => (
                <li key={e.id}><span>{day.format(e.createdAt)} · {e.note}</span><span>{e.points > 0 ? '+' : ''}{e.points}</span></li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-section" aria-labelledby="h-adjust">
          <h2 id="h-adjust">Add or remove Points</h2>
          <p className="ad-hint">The note shows in their Points history, so write it for them.</p>
          <ActionForm action={adjustPointsAction.bind(null, member.id)} submitLabel="Save change" inline>
            <div className="ad-row">
              <TextField name="points" label="Points" inputMode="numeric" hint={`e.g. 3 to add, -2 to remove (up to ${MAX_ADJUSTMENT.toLocaleString('en-US')}).`} />
              <TextField name="note" label="Note" hint="e.g. “Thank-you for your patience”." />
            </div>
          </ActionForm>
        </section>

        <section className="ad-section" aria-labelledby="h-phone">
          <h2 id="h-phone">Change WhatsApp number</h2>
          <p className="ad-hint">
            Only after they’ve messaged you from the new number. Members can’t change it themselves, because it links Rewards to the real WhatsApp sender.
          </p>
          <ActionForm action={changePhoneAction.bind(null, member.id)} submitLabel="Change number" inline confirm="Change this Member’s WhatsApp number?">
            <TextField name="phone" label="New WhatsApp number" inputMode="tel" />
          </ActionForm>
        </section>
      </main>
    </>
  )
}
