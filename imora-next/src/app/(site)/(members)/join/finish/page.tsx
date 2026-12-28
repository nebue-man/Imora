import type { Metadata } from 'next'
import Link from 'next/link'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { finishJoinAction } from '@/lib/members/actions'
import { emailOfJoinLink } from '@/lib/members/joining'

export const metadata: Metadata = { title: 'Finish joining | Imora', referrer: 'no-referrer' }

// The link in the join email. Opening it changes nothing, so mail scanners that follow links can't use it up.
export default async function FinishJoinPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  const email = typeof token === 'string' ? await emailOfJoinLink(token) : null
  if (!email) {
    return (
      <div className="mb-panel">
        <h1>This link has expired</h1>
        <p className="mb-lead">Join links work for one hour and only once.</p>
        <p className="mb-links">
          <Link href="/join">Send a new link</Link>
          <Link href="/sign-in">Sign in</Link>
        </p>
      </div>
    )
  }
  return (
    <div className="mb-panel">
      <h1>Finish joining</h1>
      <p className="mb-lead">This account will use <strong>{email}</strong>. If that isn’t your email, close this page.</p>
      <MemberForm action={finishJoinAction} submitLabel="Join" pendingLabel="Joining…">
        <input type="hidden" name="token" value={token} />
        <Field name="name" label="Name" autoComplete="name" required />
        <Field name="phone" label="WhatsApp number" type="tel" autoComplete="tel" required hint="The number you book with on WhatsApp. Your Points are matched to it." />
        <Field name="password" label="Password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
        <label className="mb-check">
          <input type="checkbox" name="offers" />
          <span>Send me offers by email. You can turn this off any time.</span>
        </label>
      </MemberForm>
      <p className="mb-links"><Link href="/privacy">How we use your details</Link></p>
    </div>
  )
}
