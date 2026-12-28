'use server'
// Everything a Member's forms can do. Server actions are public endpoints, so
// each one checks its own input and, where it matters, the signed-in Member.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { APIError } from 'better-auth/api'
import { hashPassword } from 'better-auth/crypto'
import { auth, siteOrigin } from './auth'
import { ensureWelcomeReward } from './db'
import { alreadyMemberText, joinText, sendEmail } from './email'
import { parseEmail, parseJoin, PASSWORD_MAX, PASSWORD_MIN } from './join'
import { finishJoin, startJoin } from './joining'
import { allowAll, clientIp } from './limit'
import { requireMember } from './session'

export type MemberFormState = { error?: string; message?: string; errors?: Record<string, string> } | undefined

const field = (fd: FormData) => (name: string) => {
  const v = fd.get(name)
  return typeof v === 'string' ? v : ''
}
const code = (e: unknown) => (e instanceof APIError ? String((e.body as { code?: string } | undefined)?.code ?? '') : '')
const EMAIL_LIKE = 'Enter an email address like name@example.com.'
const SOMETHING_WRONG = 'Something went wrong on our side. Please try again in a minute.'
const TOO_MANY = { error: 'Too many tries. Please wait a few minutes and try again.' }
const MINUTE = 60
const HOUR = 60 * MINUTE

/** Step 1 of joining: only an email address, which gets a link. */
export async function joinAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const email = parseEmail(field(fd)('email'))
  if (!email) return { errors: { email: EMAIL_LIKE } }
  // Each join sends an email, so it's limited per visitor and per address.
  if (!(await allowAll([`join:ip:${await clientIp()}`, 5, HOUR], [`join:email:${email}`, 3, HOUR]))) return TOO_MANY
  try {
    const origin = siteOrigin(await headers())
    const token = await startJoin(email)
    // Someone who already has an account is told so by email only: the answer here is
    // the same, so nobody can use this form to find out who is a Member.
    if (token) await sendEmail(email, 'Finish joining Imora', joinText(`${origin}/join/finish?token=${token}`))
    else await sendEmail(email, 'You already have an Imora account', alreadyMemberText(`${origin}/sign-in`))
  } catch (e) {
    console.error('[members] join failed', e)
    return { error: SOMETHING_WRONG }
  }
  return { message: `We sent an email to ${email}. Open the link in it to choose your password and finish joining.` }
}

/** Step 2: whoever opened that link gives their details and chooses the password. */
export async function finishJoinAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const parsed = parseJoin(Object.fromEntries(fd))
  if (!parsed.ok) return { errors: parsed.errors }
  if (!(await allowAll([`join-finish:ip:${await clientIp()}`, 20, HOUR]))) return TOO_MANY
  const { password, ...details } = parsed.value
  try {
    const joined = await finishJoin(field(fd)('token'), details, await hashPassword(password))
    if (!joined.ok) {
      if (joined.reason === 'phone') return { errors: { phone: 'That phone number already has an Imora account. Sign in instead.' } }
      if (joined.reason === 'email') return { error: 'This email already has an Imora account. Sign in instead.' }
      return { error: 'This link has expired or was already used. Enter your email on the Join page to get a new one.' }
    }
    // Never let a reward problem break joining. /account retries.
    await ensureWelcomeReward(joined.member).catch((e) => console.error('[members] Welcome reward failed; /account will retry', e))
    await auth().api.signInEmail({ body: { email: joined.member.email, password }, headers: await headers() })
  } catch (e) {
    console.error('[members] finishing a join failed', e)
    return { error: SOMETHING_WRONG }
  }
  redirect('/account?welcome=1')
}

export async function signInAction(_prev: MemberFormState, fd: FormData): Promise<MemberFormState> {
  const f = field(fd)
  const email = f('email').trim().toLowerCase()
  if (!email || !f('password')) return { error: 'Enter your email and password.' }
  // Stops password guessing.
  if (!(await allowAll([`signin:ip:${await clientIp()}`, 20, 10 * MINUTE], [`signin:email:${email}`, 5, 10 * MINUTE]))) return TOO_MANY
  try {
    await auth().api.signInEmail({ body: { email, password: f('password') }, headers: await headers() })
  } catch (e) {
    if (code(e) === 'EMAIL_NOT_VERIFIED') {
      return { error: 'This account was never confirmed. Join again with the same email to finish.' }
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
  const newEmail = parseEmail(field(fd)('email'))
  const password = field(fd)('password')
  if (!newEmail) return { errors: { email: EMAIL_LIKE } }
  if (newEmail === member.email) return { errors: { email: 'That’s already your email.' } }
  if (!password) return { errors: { password: 'Enter your password.' } }
  if (!(await allowAll([`change-email-password:${member.id}`, 5, 10 * MINUTE]))) return TOO_MANY
  try {
    await auth().api.verifyPassword({ body: { password }, headers: await headers() })
  } catch (e) {
    if (e instanceof APIError && e.status === 'BAD_REQUEST') return { errors: { password: 'That password isn’t right.' } }
    console.error('[members] password check failed', e)
    return { error: SOMETHING_WRONG }
  }
  if (!(await allowAll([`change-email:${member.id}`, 3, HOUR]))) return TOO_MANY
  try {
    await auth().api.changeEmail({ body: { newEmail, callbackURL: '/account' }, headers: await headers() })
  } catch (e) {
    if (e instanceof APIError && e.status === 'BAD_REQUEST') return { errors: { email: 'That email can’t be used. Try another.' } }
    console.error('[members] change email failed', e)
    return { error: SOMETHING_WRONG }
  }
  return { message: `We sent a link to ${member.email}. Open it to approve the change, and we’ll send a second link to ${newEmail}. Your email changes once you open that one.` }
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
