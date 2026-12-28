import 'server-only'
import { Resend } from 'resend'

// The site only sends emails about a Member's own account: joining, changing the email
// and resetting the password (docs/members-points-plan.md). They go through Resend when RESEND_API_KEY and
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

export const joinText = (url: string) =>
  `Hello,\n\nOpen this link to confirm your email address and finish joining Imora:\n${url}\n\nThe link works for one hour. If you didn't ask to join Imora, ignore this email; no account is made.\n\nImora`

export const alreadyMemberText = (url: string) =>
  `Hello,\n\nSomeone, probably you, asked to join Imora with this email address. You already have an account, so sign in here:\n${url}\n\nIf you've forgotten your password, you can choose a new one on that page. If this wasn't you, ignore this email.\n\nImora`

export const approveEmailChangeText = (name: string, newEmail: string, url: string) =>
  `Hi ${name},\n\nSomeone signed in to your Imora account asked to change its email address to ${newEmail}.\n\nIf that was you, open this link to approve it. We'll then send a last link to the new address:\n${url}\n\nThe link works for one hour. If it wasn't you, don't open it, and choose a new password with "Forgot your password?" on the sign-in page.\n\nImora`

export const confirmNewEmailText = (name: string, url: string) =>
  `Hi ${name},\n\nOpen this link to use this email address for your Imora account:\n${url}\n\nThe link works for one hour. If you didn't ask for this, ignore this email.\n\nImora`

export const resetPasswordText = (name: string, url: string) =>
  `Hi ${name},\n\nUse this link to choose a new password for your Imora account:\n${url}\n\nThe link works for one hour. If you didn't ask for this, ignore this email; your password stays the same.\n\nImora`
