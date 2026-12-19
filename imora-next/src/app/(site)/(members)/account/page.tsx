import type { Metadata } from 'next'
import Link from 'next/link'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { changeEmailAction, deleteAccountAction, signOutAction, updateProfileAction } from '@/lib/members/actions'
import { ensureWelcomeReward, pointsBalance, pointsHistory } from '@/lib/members/rewards-db'
import { requireMember } from '@/lib/members/session'

export const metadata: Metadata = { title: 'My account | Imora' }
export const dynamic = 'force-dynamic'

const showPhone = (p: string) => (p.startsWith('94') && p.length === 11 ? `+94 ${p.slice(2, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : `+${p}`)
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' })

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const member = await requireMember()
  // Catches a Welcome reward whose first try failed at confirmation. Does nothing once decided.
  await ensureWelcomeReward(member).catch((e) => console.error('[members] Welcome reward retry failed', e))
  const [balance, history, { welcome }] = await Promise.all([pointsBalance(member.id), pointsHistory(member.id), searchParams])

  return (
    <div className="mb-wide">
      <h1>Hello, {member.name.split(' ')[0]}</h1>
      {welcome && <p className="mb-note" role="status" style={{ marginBottom: 24 }}>Your email is confirmed. Welcome to Imora.</p>}

      <div className="mb-points" aria-label="Points balance">
        <b>{balance}</b>
        <span>{balance === 1 ? 'Point' : 'Points'}. Every finished job adds more, and Points become money off a later Booking.</span>
      </div>

      <section className="mb-section" aria-labelledby="h-history">
        <h2 id="h-history">Points history</h2>
        {history.length === 0 ? (
          <p className="mb-lead">No Points yet. Your first finished job will show here.</p>
        ) : (
          <ul className="mb-history">
            {history.map((e) => (
              <li key={e.id}>
                <span>{e.note}</span>
                <span>
                  <time dateTime={e.createdAt.toISOString()}>{day.format(e.createdAt)}</time> · {e.points > 0 ? '+' : ''}{e.points}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-section" aria-labelledby="h-details">
        <h2 id="h-details">Your details</h2>
        <dl className="mb-facts">
          <dt>Email</dt><dd>{member.email}</dd>
          <dt>WhatsApp number</dt><dd>{showPhone(member.phone)}</dd>
        </dl>
        <p className="mb-lead">To change your WhatsApp number, message us on WhatsApp from the new number.</p>
        <MemberForm action={updateProfileAction} submitLabel="Save details" pendingLabel="Saving…">
          <Field name="name" label="Name" autoComplete="name" defaultValue={member.name} required />
          <label className="mb-check">
            <input type="checkbox" name="offers" defaultChecked={member.offers} />
            <span>Send me offers by email.</span>
          </label>
        </MemberForm>
      </section>

      <section className="mb-section" aria-labelledby="h-email">
        <h2 id="h-email">Change email</h2>
        <MemberForm action={changeEmailAction} submitLabel="Send confirmation" pendingLabel="Sending…">
          <Field name="email" label="New email" type="email" autoComplete="email" required />
        </MemberForm>
      </section>

      <section className="mb-section">
        <form action={signOutAction}>
          <button type="submit" className="mb-btn mb-btn-danger" style={{ borderColor: 'var(--line)', color: 'var(--cream)' }}>Sign out</button>
        </form>
      </section>

      <section className="mb-section mb-danger" aria-labelledby="h-delete">
        <h2 id="h-delete">Delete my account</h2>
        <p className="mb-lead">
          This removes your details and Points for good. It can’t be undone. <Link className="mb-inline" href="/privacy">What we keep afterwards</Link>.
        </p>
        <MemberForm action={deleteAccountAction} submitLabel="Delete my account" pendingLabel="Deleting…" danger>
          <Field name="password" label="Your password" type="password" autoComplete="current-password" required />
          <Field name="confirm" label="Type DELETE to confirm" autoComplete="off" required />
        </MemberForm>
      </section>
    </div>
  )
}
