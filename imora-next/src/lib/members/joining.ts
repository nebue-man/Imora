import 'server-only'
// Joining: an email address first, and nothing else until its owner opens the link we send.
// Nothing about a person is stored before that, so nobody can prepare an account for
// someone else's email, with a password they know, and wait for the real owner to confirm it.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, eq, gt, like, or } from 'drizzle-orm'
import { db, isUniqueViolation } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { JoinDetails } from './join.ts'

const LINK_MS = 60 * 60 * 1000

// Only a hash is stored, so reading the table doesn't give anyone a working link.
const identifier = (token: string) => `join:${createHash('sha256').update(token).digest('hex')}`

/** Starts joining for this email. Returns the token for its link, or null if the email already has an account. */
export async function startJoin(email: string): Promise<string | null> {
  const token = randomBytes(32).toString('base64url')
  const [member] = await db().select({ id: t.members.id }).from(t.members).where(and(eq(t.members.email, email), eq(t.members.emailVerified, true)))
  if (member) return null
  await db().insert(t.memberVerifications).values({ id: randomUUID(), identifier: identifier(token), value: email, expiresAt: new Date(Date.now() + LINK_MS) })
  return token
}

/** The email a join link proves, or null if the link is wrong, used or over an hour old. */
export async function emailOfJoinLink(token: string): Promise<string | null> {
  if (!token) return null
  const [row] = await db()
    .select({ email: t.memberVerifications.value })
    .from(t.memberVerifications)
    .where(and(eq(t.memberVerifications.identifier, identifier(token)), gt(t.memberVerifications.expiresAt, new Date())))
  return row?.email ?? null
}

export type Joined =
  | { ok: true; member: { id: string; email: string; phone: string } }
  | { ok: false; reason: 'link' | 'email' | 'phone' }

/** Creates the Member, confirmed from the start, and ends every join link for that email. */
export async function finishJoin(token: string, details: Omit<JoinDetails, 'password'>, passwordHash: string): Promise<Joined> {
  const email = await emailOfJoinLink(token)
  if (!email) return { ok: false, reason: 'link' }
  const { name, phone, offers } = details

  const taken = async (): Promise<Joined | null> => {
    const rows = await db()
      .select({ email: t.members.email })
      .from(t.members)
      .where(and(eq(t.members.emailVerified, true), or(eq(t.members.email, email), eq(t.members.phone, phone))))
    if (!rows.length) return null
    return { ok: false, reason: rows.some((r) => r.email === email) ? 'email' : 'phone' }
  }
  const already = await taken()
  if (already) return already

  const id = randomUUID()
  const d = db()
  try {
    // Together, so there is never a Member without a password, or a link that still works.
    await d.batch([
      // Joining no longer makes unconfirmed Members. Any left from before give way, password and all.
      d.delete(t.members).where(and(eq(t.members.emailVerified, false), or(eq(t.members.email, email), eq(t.members.phone, phone)))),
      d.insert(t.members).values({ id, name, email, phone, offers, emailVerified: true }),
      d.insert(t.memberAccounts).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: passwordHash }),
      d.delete(t.memberVerifications).where(and(like(t.memberVerifications.identifier, 'join:%'), eq(t.memberVerifications.value, email))),
    ])
  } catch (e) {
    // The unique constraints, if the email or phone was taken a moment ago.
    if (isUniqueViolation(e)) return (await taken()) ?? { ok: false, reason: 'link' }
    throw e
  }
  return { ok: true, member: { id, email, phone } }
}
