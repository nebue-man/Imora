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
      <MemberForm action={joinAction} submitLabel="Send the link" pendingLabel="Sending…" hideOnSuccess>
        <Field name="email" label="Email" type="email" autoComplete="email" required hint="We’ll send a link to finish joining." />
      </MemberForm>
      <p className="mb-links">
        <span>Already a Member? <Link href="/sign-in">Sign in</Link></span>
        <Link href="/privacy">How we use your details</Link>
      </p>
    </div>
  )
}
