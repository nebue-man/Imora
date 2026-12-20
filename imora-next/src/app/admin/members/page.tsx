import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { findMembers } from '@/lib/bookings/db'
import { displayPhone } from '@/lib/members/phone'
import { AdminBar } from '@/components/admin/AdminBar'

export default async function MembersAdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const admin = await requireAdmin()
  const { q = '' } = await searchParams
  const members = await findMembers(q)

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <h1>Members</h1>
        <p className="ad-hint">Customers who joined with an account. Find one by WhatsApp number, email or name.</p>
        <form className="ad-search" role="search" action="/admin/members">
          <input name="q" defaultValue={q} placeholder="Phone number, email or name" aria-label="Find a Member" />
          <button type="submit" className="ad-btn">Find</button>
        </form>
        {!q && <p className="ad-hint">Newest first.</p>}
        {members.length === 0 ? (
          <p className="ad-hint">{q ? `No Member matches “${q}”.` : 'No Members yet.'}</p>
        ) : (
          <ul className="ad-list">
            {members.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/members/${m.id}`} className="ad-item">
                  <strong>{m.name}</strong>
                  <span>{displayPhone(m.phone)} · {m.email}{!m.emailVerified && ' · email not confirmed'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
