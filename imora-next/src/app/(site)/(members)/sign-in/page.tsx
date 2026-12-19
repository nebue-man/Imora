import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { signInAction } from '@/lib/members/actions'
import { currentMember } from '@/lib/members/session'

export const metadata: Metadata = { title: 'Sign in | Imora' }

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await currentMember()) redirect('/account')
  const { reset } = await searchParams
  return (
    <div className="mb-panel">
      <h1>Sign in</h1>
      <p className="mb-lead">See your Points and Bookings.</p>
      {reset && <p className="mb-note" role="status" style={{ marginBottom: 20 }}>Your password is changed. Sign in with the new one.</p>}
      <MemberForm action={signInAction} submitLabel="Sign in" pendingLabel="Signing in…">
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required />
      </MemberForm>
      <p className="mb-links">
        <Link href="/forgot-password">Forgot your password?</Link>
        <span>New here? <Link href="/join">Join Imora</Link></span>
      </p>
    </div>
  )
}
