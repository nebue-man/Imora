import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { attachAction, cancelAction, detachAction, keepOpenAction, markDoneAction } from '@/lib/bookings/actions'
import { closeStaleBookings, findMembers, getBooking } from '@/lib/bookings/db'
import { AUTO_CLOSE_DAYS, closesOn, POINTS_PER_JOB, SOURCE_LABEL, STATE_LABEL } from '@/lib/bookings/rules'
import { displayPhone } from '@/lib/members/phone'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { TextField } from '@/components/admin/fields'

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Colombo' })
const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo' })

export default async function BookingAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ note?: string; saved?: string; find?: string }>
}) {
  const admin = await requireAdmin()
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id < 1) notFound()
  const { note, saved, find } = await searchParams
  await closeStaleBookings()
  const row = await getBooking(id)
  if (!row) notFound()
  const { booking: b, member, pointsEarned } = row
  // Members to attach: whatever the owner searched for, else whoever has this Booking's number.
  const lookFor = find ?? (member ? '' : b.phone ?? '')
  const candidates = !member && lookFor ? await findMembers(lookFor, 10) : []

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin/bookings" className="ad-back">← Bookings</Link></p>
        <h1>
          {b.ref} <em className={`ad-badge ad-state-${b.state}`}>{STATE_LABEL[b.state]}</em>
        </h1>
        {saved && <p className="ad-note" role="status">Booking added.</p>}
        {note && <p className="ad-note" role="status">{note.slice(0, 200)}</p>}

        <dl className="ad-facts">
          <dt>Saved</dt><dd>{when.format(b.createdAt)} · {SOURCE_LABEL[b.source]}</dd>
          {b.customerName && <><dt>Name</dt><dd>{b.customerName}</dd></>}
          <dt>WhatsApp</dt><dd>{b.phone ? displayPhone(b.phone) : 'Not known yet'}</dd>
          {b.doneAt && <><dt>Job done</dt><dd>{when.format(b.doneAt)}{pointsEarned !== null && ` · ${pointsEarned} Point${pointsEarned === 1 ? '' : 's'} given`}</dd></>}
          {b.cancelledAt && (
            <><dt>Cancelled</dt><dd>{when.format(b.cancelledAt)}{b.closedAutomatically && ` · closed itself after ${AUTO_CLOSE_DAYS} quiet days`}</dd></>
          )}
        </dl>

        <ul className="ad-lines">
          {b.items.map((i, n) => (
            <li key={n}>
              <span>{i.name}{i.quantity > 1 && ` ×${i.quantity}`}{i.discount && <em> · {i.discount}</em>}</span>
              <span>{i.discount && <s>{formatLKR(i.original)}</s>} {formatLKR(i.final)}</span>
            </li>
          ))}
          <li className="ad-lines-total"><span>Total</span><span>{formatLKR(b.total)}</span></li>
        </ul>

        <section className="ad-section" aria-labelledby="h-member">
          <h2 id="h-member">Member</h2>
          {member ? (
            <>
              <p>
                <Link className="ad-link" href={`/admin/members/${member.id}`}>{member.name}</Link> · {member.email} · {displayPhone(member.phone)}
              </p>
              {b.phone && b.phone !== member.phone && (
                <p className="ad-alert">This Booking’s WhatsApp number isn’t the Member’s number. Check it’s really them.</p>
              )}
              {b.state === 'requested' && (
                <ActionForm action={detachAction.bind(null, b.id)} submitLabel="Detach from this Member" inline danger />
              )}
            </>
          ) : (
            <>
              <p className="ad-hint">
                {b.state === 'done'
                  ? 'Attaching now gives no Points: Points only come from Job done.'
                  : 'Attach the Member before marking Job done, so they get the Points. Search by the WhatsApp number the message came from.'}
              </p>
              <form className="ad-search" role="search">
                <input name="find" defaultValue={lookFor} placeholder="Phone number, email or name" aria-label="Find a Member" />
                <button type="submit" className="ad-btn">Find</button>
              </form>
              {lookFor && candidates.length === 0 && <p className="ad-hint">No Member matches “{lookFor}”.</p>}
              {candidates.length > 0 && (
                <ul className="ad-list">
                  {candidates.map((m) => (
                    <li key={m.id}>
                      <span className="ad-item">
                        <strong>{m.name}</strong>
                        <span>{displayPhone(m.phone)} · {m.email}{!m.emailVerified && ' · email not confirmed'}</span>
                      </span>
                      <ActionForm action={attachAction.bind(null, b.id)} submitLabel="Attach" inline>
                        <input type="hidden" name="memberId" value={m.id} />
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {b.state === 'requested' && (
          <>
            <section className="ad-section" aria-labelledby="h-done">
              <h2 id="h-done">Job done</h2>
              <p className="ad-hint">
                {member
                  ? `Tick this once the work is delivered. ${member.name} gets the Points below.`
                  : 'No Member is attached, so marking Job done now gives no Points.'}
              </p>
              <ActionForm action={markDoneAction.bind(null, b.id)} submitLabel="Mark Job done" inline confirm="Mark this Booking Job done? This can’t be undone.">
                {member && (
                  <TextField name="points" label="Points for this job" inputMode="numeric" hint={`Leave empty for the usual ${POINTS_PER_JOB}.`} />
                )}
              </ActionForm>
            </section>
            <section className="ad-section" aria-labelledby="h-open">
              <h2 id="h-open">Keep open</h2>
              <p className="ad-hint">
                With no activity, this Booking closes itself on {day.format(closesOn(b.updatedAt))}.
                For work booked further ahead, press this to count today as activity.
              </p>
              <ActionForm action={keepOpenAction.bind(null, b.id)} submitLabel={`Keep open another ${AUTO_CLOSE_DAYS} days`} inline />
            </section>
            <section className="ad-section" aria-labelledby="h-cancel">
              <h2 id="h-cancel">Cancel</h2>
              <ActionForm action={cancelAction.bind(null, b.id)} submitLabel="Cancel this Booking" inline danger confirm="Cancel this Booking? This can’t be undone." />
            </section>
          </>
        )}
      </main>
    </>
  )
}
