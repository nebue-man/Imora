// The Welcome reward: Points for joining, earned once per email and once per
// phone number, ever (see GLOSSARY.md). To keep "ever" true after a Member
// deletes their account, we keep one-way fingerprints of the email and phone
// rather than the details themselves. Without the secret they can't be
// turned back into an email or a number.
import { createHmac } from 'node:crypto'

/** Placeholder until the shop owner sets the real number in /admin. */
export const WELCOME_POINTS = 2

const fingerprint = (secret: string, kind: 'email' | 'phone', value: string) =>
  createHmac('sha256', secret).update(`${kind}:${value}`).digest('hex')

/** [email fingerprint, phone fingerprint]. `phone` must already be normalised (see phone.ts). */
export function welcomeFingerprints(member: { email: string; phone: string }, secret: string): [string, string] {
  return [fingerprint(secret, 'email', member.email.trim().toLowerCase()), fingerprint(secret, 'phone', member.phone)]
}

/**
 * Whether a Member who just confirmed their email gets the Welcome reward.
 * Both fingerprints are always returned to be stored, so an email or phone
 * seen here can never earn it later either.
 */
export function welcomeReward(
  member: { email: string; phone: string },
  isUsed: (fingerprint: string) => boolean,
  secret: string,
): { points: number; fingerprints: [string, string] } {
  const fingerprints = welcomeFingerprints(member, secret)
  return { points: fingerprints.some(isUsed) ? 0 : WELCOME_POINTS, fingerprints }
}
