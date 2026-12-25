import 'server-only'
import { desc, eq, inArray } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { pointsEntries, welcomeFingerprints } from '../db/schema.ts'
import { expirePoints } from '../rewards/db.ts'
import { welcomeFingerprints as fingerprintsOf, welcomeReward } from './welcome.ts'

export function fingerprintSecret(): string {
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
  const [emailFp] = fingerprintsOf(member, fingerprintSecret())
  const [done] = await db().select({ fp: welcomeFingerprints.fingerprint }).from(welcomeFingerprints).where(eq(welcomeFingerprints.fingerprint, emailFp))
  if (!done) await grantWelcomeReward(member)
}

/**
 * Gives the Welcome reward if neither the email nor the phone has had one before,
 * and remembers both fingerprints either way.
 */
async function grantWelcomeReward(member: { id: string; email: string; phone: string }): Promise<void> {
  const secret = fingerprintSecret()
  const candidates = fingerprintsOf(member, secret)
  const used = new Set(
    (await db().select({ fp: welcomeFingerprints.fingerprint }).from(welcomeFingerprints).where(inArray(welcomeFingerprints.fingerprint, candidates)))
      .map((r) => r.fp),
  )
  const { points, fingerprints } = welcomeReward(member, (fp) => used.has(fp), secret)

  const remember = db().insert(welcomeFingerprints).values(fingerprints.map((fingerprint) => ({ fingerprint }))).onConflictDoNothing()
  if (points === 0) {
    await remember
    return
  }
  // Before these Points restart the 12 months, or ones that already ran out would come back.
  await expirePoints(member.id)
  // One batch, so the Points and the fingerprints are saved together or not at all.
  // The unique index allows one Welcome entry per Member, so a repeated confirmation can't add a second.
  await db().batch([
    db().insert(pointsEntries).values({ memberId: member.id, kind: 'welcome', points, note: 'Welcome reward' }).onConflictDoNothing(),
    remember,
  ])
}

/** A Member's Points history, newest first. */
export async function pointsHistory(memberId: string) {
  return db()
    .select({ id: pointsEntries.id, points: pointsEntries.points, note: pointsEntries.note, createdAt: pointsEntries.createdAt })
    .from(pointsEntries)
    .where(eq(pointsEntries.memberId, memberId))
    .orderBy(desc(pointsEntries.createdAt), desc(pointsEntries.id))
}
