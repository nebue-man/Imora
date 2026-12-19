import 'server-only'
import { Resend } from 'resend'

// The site sends exactly two kinds of email: confirm-email and reset-password
// (docs/members-points-plan.md). They go through Resend when RESEND_API_KEY and
// EMAIL_FROM are set. Without them, outside production, the email is printed to
// the dev server's console instead, so the flows can be tried before Resend exists.

let client: Resend | null = null

export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!key || !from) {
    if (process.env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY and EMAIL_FROM must be set to send Member emails.')
    console.info(`\n[imora] Email not sent (no RESEND_API_KEY). To: ${to}\nSubject: ${subject}\n\n${text}\n`)
    return
  }
  client ??= new Resend(key)
  const { error } = await client.emails.send({ from, to, subject, text })
  if (error) throw new Error(`Email to ${to} failed: ${error.message}`)
}

export const confirmEmailText = (name: string, url: string) =>
  `Hi ${name},\n\nConfirm your email address to finish joining Imora:\n${url}\n\nThe link works for one hour. If you didn't join Imora, ignore this email.\n\nImora`

export const resetPasswordText = (name: string, url: string) =>
  `Hi ${name},\n\nUse this link to choose a new password for your Imora account:\n${url}\n\nThe link works for one hour. If you didn't ask for this, ignore this email; your password stays the same.\n\nImora`
