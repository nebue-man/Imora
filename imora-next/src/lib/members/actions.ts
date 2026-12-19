'use server'
// Everything a Member's forms can do. Server actions are public endpoints, so
// each one checks its own input and, where it matters, the signed-in Member.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { APIError } from 'better-auth/api'
import { auth } from './auth'
import { parseJoin, PASSWORD_MAX, PASSWORD_MIN } from './join'
import { allowAll, clientIp } from './limit'
import { requireMember } from './session'

export type MemberFormState = { error?: string; message?: string; errors?: Record<string, string> } | undefined

const field = (fd: FormData) => (name: string) => {
  const v = fd.get(name)
  return typeof v === 'string' ? v : ''
}
const code = (e: unknown) => (e instanceof APIError ? String((e.body as { code?: string } | undefined)?.code ?? '') : '')
const message = (e: unknown) => (e instanceof APIError ? String((e.body as { message?: string } | undefined)?.message ?? '') : '')
const SOMETHING_WRONG = 'Something went wrong on our side. Please try again in a minute.'
const TOO_MANY = { error: 'Too many tries. Please wait a few minutes and try again.' }
const MINUTE = 60
const HOUR = 60 * MINUTE

export async function joinAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const parsed = parseJoin(Object.fromEntries(fd))
  if (!parsed.ok) return { errors: parsed.errors }
  const { name, email, phone, password, offers } = parsed.value
  // Each join can send an email, so it's limited per visitor and per address.
  if (!(await allowAll([`join:ip:${await clientIp()}`, 5, HOUR], [`join:email:${email}`, 3, HOUR]))) return TOO_MANY
  try {
    await auth().api.signUpEmail({
      body: { name, email, password, phone, offers, callbackURL: '/account?welcome=1' },
      headers: await headers(),
    })
  } catch (e) {
    // Our phone check (src/lib/members/auth.ts) explains itself; show it under the phone field.
    if (message(e).toLowerCase().includes('phone')) return { errors: { phone: message(e) } }
    console.error('[members] join failed', e)
    return { error: SOMETHING_WRONG }
  }
  // Same message whether or not the email already had an account, so nobody can
  // use this form to find out who is a Member.
  return { message: `Almost done. We sent a link to ${email}. Open it to confirm your email and get your Welcome reward.` }
}

export async function signInAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const f = field(fd)
  const email = f('email').trim().toLowerCase()
  if (!email || !f('password')) return { error: 'Enter your email and password.' }
  // Stops password guessing, and the resent confirm emails an unconfirmed account triggers.
  if (!(await allowAll([`signin:ip:${await clientIp()}`, 20, 10 * MINUTE], [`signin:email:${email}`, 5, 10 * MINUTE]))) return TOO_MANY
  try {
    await auth().api.signInEmail({ body: { email, password: f('password') }, headers: await headers() })
  } catch (e) {
    if (code(e) === 'EMAIL_NOT_VERIFIED') {
      return { error: 'Confirm your email first. We just sent the link again.' }
    }
    if (e instanceof APIError && (e.status === 'UNAUTHORIZED' || e.status === 'BAD_REQUEST')) {
      return { error: 'That email and password don’t match.' }
    }
    console.error('[members] sign-in failed', e)
    return { error: SOMETHING_WRONG }
  }
  redirect('/account')
}

export async function forgotPasswordAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const email = field(fd)('email').trim().toLowerCase()
  if (!email) return { errors: { email: 'Enter the email you joined with.' } }
  if (!(await allowAll([`forgot:ip:${await clientIp()}`, 10, HOUR], [`forgot:email:${email}`, 3, HOUR]))) return TOO_MANY
  try {
    await auth().api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' }, headers: await headers() })
  } catch (e) {
    console.error('[members] reset request failed', e)
    return { error: SOMETHING_WRONG }
  }
  return { message: `If ${email} has an Imora account, a link to choose a new password is on its way.` }
}

export async function resetPasswordAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const f = field(fd)
  const password = f('password')
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return { errors: { password: `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.` } }
  }
  try {
    await auth().api.resetPassword({ body: { newPassword: password, token: f('token') }, headers: await headers() })
  } catch (e) {
    if (e instanceof APIError && e.status === 'BAD_REQUEST') {
      return { error: 'This link has expired or was already used. Ask for a new one on the "Forgot your password?" page.' }
    }
    console.error('[members] reset failed', e)
    return { error: SOMETHING_WRONG }
  }
  redirect('/sign-in?reset=1')
}

export async function updateProfileAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  await requireMember()
  const f = field(fd)
  const name = f('name').trim()
  if (!name || name.length > 80) return { errors: { name: 'Enter your name (up to 80 characters).' } }
  await auth().api.updateUser({ body: { name, offers: f('offers') === 'on' }, headers: await headers() })
  return { message: 'Saved.' }
}

export async function changeEmailAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const member = await requireMember()
  const newEmail = field(fd)('email').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { errors: { email: 'Enter an email address like name@example.com.' } }
  if (newEmail === member.email) return { errors: { email: 'That’s already your email.' } }
  if (!(await allowAll([`change-email:${member.id}`, 3, HOUR]))) return TOO_MANY
  try {
    await auth().api.changeEmail({ body: { newEmail, callbackURL: '/account' }, headers: await headers() })
  } catch (e) {
    if (e instanceof APIError && e.status === 'BAD_REQUEST') return { errors: { email: 'That email can’t be used. Try another.' } }
    console.error('[members] change email failed', e)
    return { error: SOMETHING_WRONG }
  }
  return { message: `We sent a link to ${newEmail}. Your email changes once you open it.` }
}

export async function deleteAccountAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const member = await requireMember()
  const errors: Record<string, string> = {}
  // Required here: Better Auth skips the password check when it's empty and the sign-in is under a day old.
  const password = field(fd)('password')
  if (!password) errors.password = 'Enter your password.'
  if (field(fd)('confirm') !== 'DELETE') errors.confirm = 'Type DELETE to confirm.'
  if (Object.keys(errors).length) return { errors }
  if (!(await allowAll([`delete:${member.id}`, 5, 10 * MINUTE]))) return TOO_MANY
  try {
    await auth().api.deleteUser({ body: { password }, headers: await headers() })
  } catch (e) {
    if (e instanceof APIError && (e.status === 'BAD_REQUEST' || e.status === 'UNAUTHORIZED')) {
      return { errors: { password: 'That password isn’t right.' } }
    }
    console.error('[members] delete failed', e)
    return { error: SOMETHING_WRONG }
  }
  redirect('/?account-deleted=1')
}

export async function signOutAction() {
  await auth().api.signOut({ headers: await headers() })
  redirect('/')
}
