import 'server-only'
// Members in the database: finding them, changing their phone number and the Welcome
// reward. Signing in and out is Better Auth's (auth.ts); Points are in points/ledger.ts.
import { desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { db, escapeLike, isUniqueViolation } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { ChangeResult } from '../bookings/rules.ts'
import { giveWelcomePoints } from '../points/ledger.ts'
import { normalizePhone } from './phone.ts'
import { welcomeFingerprints, welcomeReward } from './welcome.ts'

/** Members whose phone, email or name matches. Phone numbers match however they are written. */
export async function findMembers(q: string, limit = 50) {
  const query = q.trim()
  const fields = { id: t.members.id, name: t.members.name, email: t.members.email, phone: t.members.phone, emailVerified: t.members.emailVerified }
  if (!query) return db().select(fields).from(t.members).orderBy(desc(t.members.createdAt)).limit(limit)
  const phone = normalizePhone(query)
  const digits = query.replace(/\D/g, '')
  return db()
    .select(fields)
    .from(t.members)
    .where(
      or(
        phone ? eq(t.members.phone, phone) : undefined,
        digits.length >= 4 ? ilike(t.members.phone, `%${digits}%`) : undefined,
        ilike(t.members.email, `%${escapeLike(query)}%`),
        ilike(t.members.name, `%${escapeLike(query)}%`),
      ),
    )
    .orderBy(desc(t.members.createdAt))
    .limit(limit)
}

export async function getMember(id: string) {
  const [m] = await db()
    .select({ id: t.members.id, name: t.members.name, email: t.members.email, phone: t.members.phone, emailVerified: t.members.emailVerified, offers: t.members.offers, createdAt: t.members.createdAt })
    .from(t.members)
    .where(eq(t.members.id, id))
  return m ?? null
}

/**
 * The Shop owner changes a Member's WhatsApp number. One number, one Member.
 * The new number's Welcome fingerprint is stored with it, so it can never earn
 * a Welcome reward later (for example after this Member deletes their account).
 */
export async function changeMemberPhone(memberId: string, phone: string): Promise<ChangeResult> {
  const [taken] = await db().select({ id: t.members.id }).from(t.members).where(eq(t.members.phone, phone))
  if (taken && taken.id !== memberId) return { ok: false, error: 'Another Member already has that number.' }
  const [, phoneFingerprint] = welcomeFingerprints({ email: '', phone }, fingerprintSecret())
  try {
    const d = db()
    const [rows] = await d.batch([
      d.update(t.members).set({ phone, updatedAt: new Date() }).where(eq(t.members.id, memberId)).returning({ id: t.members.id }),
      d.insert(t.welcomeFingerprints).values({ fingerprint: phoneFingerprint }).onConflictDoNothing(),
    ])
    return rows.length ? { ok: true, message: 'Phone number changed.' } : { ok: false, error: 'That Member no longer exists.' }
  } catch (e) {
    // The unique constraint, if another Member took the number a moment ago.
    if (isUniqueViolation(e)) return { ok: false, error: 'Another Member already has that number.' }
    throw e
  }
}

function fingerprintSecret(): string {
  const secret = process.env.MEMBER_FINGERPRINT_SECRET
  if (!secret || secret.length < 32) throw new Error('MEMBER_FINGERPRINT_SECRET must be set (32+ characters).')
  return secret
}

/**
 * Runs the Welcome reward decision once per confirmed email address: after a
 * confirmation, and again on /account in case that first run failed. A stored
 * email fingerprint means the decision already happened, so this does nothing.
 */
export async function ensureWelcomeReward(member: { id: string; email: string; phone: string }): Promise<void> {
  const [emailFp] = welcomeFingerprints(member, fingerprintSecret())
  const [done] = await db().select({ fp: t.welcomeFingerprints.fingerprint }).from(t.welcomeFingerprints).where(eq(t.welcomeFingerprints.fingerprint, emailFp))
  if (!done) await grantWelcomeReward(member)
}

/**
 * Gives the Welcome reward if neither the email nor the phone has had one before,
 * and remembers both fingerprints either way.
 */
async function grantWelcomeReward(member: { id: string; email: string; phone: string }): Promise<void> {
  const secret = fingerprintSecret()
  const candidates = welcomeFingerprints(member, secret)
  const used = new Set(
    (await db().select({ fp: t.welcomeFingerprints.fingerprint }).from(t.welcomeFingerprints).where(inArray(t.welcomeFingerprints.fingerprint, candidates)))
      .map((r) => r.fp),
  )
  const { points, fingerprints } = welcomeReward(member, (fp) => used.has(fp), secret)

  const remember = db().insert(t.welcomeFingerprints).values(fingerprints.map((fingerprint) => ({ fingerprint }))).onConflictDoNothing()
  if (points === 0) {
    await remember
    return
  }
  // Together, so the Points and the fingerprints are saved or neither is.
  await giveWelcomePoints(member.id, points, remember)
}
