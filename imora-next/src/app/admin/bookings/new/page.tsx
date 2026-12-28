import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { addBookingByHand } from '@/lib/bookings/actions'
import { getMember } from '@/lib/members/db'
import { displayPhone } from '@/lib/members/phone'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { TextField } from '@/components/admin/fields'

/** Studio Hire, or work agreed in a plain WhatsApp chat. Opened from a Member's page, it is theirs from the start. */
export default async function NewBookingPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  const admin = await requireAdmin()
  const { member: memberId } = await searchParams
  const member = memberId ? await getMember(memberId) : null

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href={member ? `/admin/members/${member.id}` : '/admin/bookings'} className="ad-back">← {member ? member.name : 'Bookings'}</Link></p>
        <h1>Add a Booking by hand</h1>
        <p className="ad-hint">For Studio Hire and work agreed in a WhatsApp chat. It starts as Requested, like any other Booking. A Booking doesn’t keep the time: for Studio Hire, also add it to the <Link href="/admin/calendar" className="ad-link">Calendar</Link>.</p>
        {member && <p className="ad-note">For {member.name} ({displayPhone(member.phone)}).</p>}
        <ActionForm action={addBookingByHand} submitLabel="Add Booking">
          {member && <input type="hidden" name="memberId" value={member.id} />}
          <TextField name="work" label="The work" hint="e.g. “Studio Hire, 4 hours” or “Podcast edit, 2 episodes”." />
          <TextField name="total" label="Agreed price (LKR)" inputMode="numeric" />
          {!member && (
            <div className="ad-row">
              <TextField name="phone" label="WhatsApp number (optional)" inputMode="tel" hint="Used to find their Member account." />
              <TextField name="name" label="Name (optional)" />
            </div>
          )}
        </ActionForm>
      </main>
    </>
  )
}
