import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { joinAction } from '@/lib/members/actions'
import { currentMember } from '@/lib/members/session'
import { WELCOME_POINTS } from '@/lib/members/welcome'

export const metadata: Metadata = { title: 'Join Imora' }

export default async function JoinPage() {
  if (await currentMember()) redirect('/account')
  return (
    <div className="mb-panel">
      <h1>Join Imora</h1>
      <p className="mb-lead">
        Members collect Points for every finished job, on photography and studio hire, and use them for money off later.
        Confirm your email and you start with {WELCOME_POINTS} Points. Booking without an account still works as before.
      </p>
      <MemberForm action={joinAction} submitLabel="Join" pendingLabel="Joining…" hideOnSuccess>
        <Field name="name" label="Name" autoComplete="name" required />
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="phone" label="WhatsApp number" type="tel" autoComplete="tel" required hint="The number you book with on WhatsApp. Your Points are matched to it." />
        <Field name="password" label="Password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
        <label className="mb-check">
          <input type="checkbox" name="offers" />
          <span>Send me offers by email. You can turn this off any time.</span>
        </label>
      </MemberForm>
      <p className="mb-links">
        <span>Already a Member? <Link href="/sign-in">Sign in</Link></span>
        <Link href="/privacy">How we use your details</Link>
      </p>
    </div>
  )
}
