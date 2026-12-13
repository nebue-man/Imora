import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { and, eq, gt, isNull, lt, lte, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { admins, sessions } from '@/lib/db/schema'
import {
  afterFailedLogin, afterSuccessfulLogin, canTryLogin, hashPassword, LOCK_MINUTES, MAX_FAILED_ATTEMPTS,
  sessionExpiry, verifyPassword,
} from './auth'

const COOKIE = 'imora_admin'
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = hashPassword('not-a-real-password')

export type LoginResult = { ok: true } | { ok: false; message: string }

export async function logIn(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase()
  const now = new Date()
  const [admin] = await db().select().from(admins).where(eq(admins.email, email))

  if (!admin) {
    await verifyPassword(password, await DUMMY_HASH)
    return { ok: false, message: 'That email and password don’t match.' }
  }

  const locked = (until: Date): LoginResult => {
    const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000))
    return { ok: false, message: `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` }
  }
  const gate = canTryLogin({ failedAttempts: admin.failedAttempts, lockedUntil: admin.lockedUntil }, now)
  if (!gate.allowed) return locked(gate.retryAt!)

  // Take one of the five tries in a single database step BEFORE checking the
  // password, so many guesses sent at once can't all slip past the count.
  const [slot] = await db()
    .update(admins)
    .set({ failedAttempts: sql`${admins.failedAttempts} + 1`, lockedUntil: null })
    .where(and(eq(admins.id, admin.id), or(isNull(admins.lockedUntil), lte(admins.lockedUntil, now))))
    .returning({ attempt: admins.failedAttempts })
  if (!slot) return locked(new Date(now.getTime() + LOCK_MINUTES * 60_000)) // locked by a request a moment ago

  const lockNow = async () => {
    const next = afterFailedLogin({ failedAttempts: MAX_FAILED_ATTEMPTS - 1, lockedUntil: null }, now)
    await db().update(admins).set(next).where(eq(admins.id, admin.id))
    return locked(next.lockedUntil!)
  }
  if (slot.attempt > MAX_FAILED_ATTEMPTS) return lockNow() // over the limit: refuse without checking

  if (!(await verifyPassword(password, admin.passwordHash))) {
    if (slot.attempt >= MAX_FAILED_ATTEMPTS) return lockNow()
    return { ok: false, message: 'That email and password don’t match.' }
  }

  await db().update(admins).set(afterSuccessfulLogin()).where(eq(admins.id, admin.id))
  const token = randomBytes(32).toString('base64url')
  const expiresAt = sessionExpiry(now)
  await db().delete(sessions).where(lt(sessions.expiresAt, now)) // tidy up old sessions
  await db().insert(sessions).values({ tokenHash: sha256(token), adminId: admin.id, expiresAt })
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
  return { ok: true }
}

/** The signed-in admin, or null. */
export async function currentAdmin(): Promise<{ id: number; email: string } | null> {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const [row] = await db()
    .select({ id: admins.id, email: admins.email })
    .from(sessions)
    .innerJoin(admins, eq(sessions.adminId, admins.id))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
  return row ?? null
}

/** Use at the top of every Admin page and server action. */
export async function requireAdmin() {
  const admin = await currentAdmin()
  if (!admin) redirect('/admin/login')
  return admin
}

export async function logOut() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await db().delete(sessions).where(eq(sessions.tokenHash, sha256(token)))
  jar.delete(COOKIE)
}
