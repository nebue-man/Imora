import type { Metadata } from 'next'
import Link from 'next/link'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { resetPasswordAction } from '@/lib/members/actions'

export const metadata: Metadata = { title: 'Choose a new password | Imora' }

// The link in the reset email lands here with ?token=…, or ?error=INVALID_TOKEN when it's expired.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams
  if (!token || error) {
    return (
      <div className="mb-panel">
        <h1>This link has expired</h1>
        <p className="mb-lead">Password links work for one hour and only once.</p>
        <p className="mb-links"><Link href="/forgot-password">Send a new link</Link></p>
      </div>
    )
  }
  return (
    <div className="mb-panel">
      <h1>Choose a new password</h1>
      <p className="mb-lead">You’ll be signed out everywhere else.</p>
      <MemberForm action={resetPasswordAction} submitLabel="Save password" pendingLabel="Saving…">
        <input type="hidden" name="token" value={token} />
        <Field name="password" label="New password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
      </MemberForm>
    </div>
  )
}
