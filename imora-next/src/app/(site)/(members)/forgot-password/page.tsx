import type { Metadata } from 'next'
import Link from 'next/link'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { forgotPasswordAction } from '@/lib/members/actions'

export const metadata: Metadata = { title: 'Forgot your password? | Imora' }

export default function ForgotPasswordPage() {
  return (
    <div className="mb-panel">
      <h1>Forgot your password?</h1>
      <p className="mb-lead">Enter the email you joined with and we’ll send a link to choose a new one.</p>
      <MemberForm action={forgotPasswordAction} submitLabel="Send the link" pendingLabel="Sending…" hideOnSuccess>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
      </MemberForm>
      <p className="mb-links"><Link href="/sign-in">Back to sign in</Link></p>
    </div>
  )
}
