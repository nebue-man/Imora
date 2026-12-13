// Admin login rules: password hashing and the lockout policy.
// Pure logic only (no database), so it can be unit-tested with node:test.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const KEY_LEN = 64

/** Stored as "scrypt$<salt hex>$<hash hex>". */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scrypt(password, salt, KEY_LEN)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false
  const expected = Buffer.from(hashHex, 'hex')
  if (expected.length !== KEY_LEN) return false
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), KEY_LEN)
  return timingSafeEqual(actual, expected)
}

export const MAX_FAILED_ATTEMPTS = 5
export const LOCK_MINUTES = 15
export const SESSION_DAYS = 7

/** Per-account login state, stored with the admin account. */
export interface LoginState {
  failedAttempts: number
  lockedUntil: Date | null
}

export function canTryLogin(s: LoginState, now: Date): { allowed: boolean; retryAt?: Date } {
  if (s.lockedUntil && now < s.lockedUntil) return { allowed: false, retryAt: s.lockedUntil }
  return { allowed: true }
}

/** Counts a wrong password. The 5th in a row locks the account for 15 minutes and resets the count. */
export function afterFailedLogin(s: LoginState, now: Date): LoginState {
  const failedAttempts = s.failedAttempts + 1
  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    return { failedAttempts: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) }
  }
  return { failedAttempts, lockedUntil: null }
}

export function afterSuccessfulLogin(): LoginState {
  return { failedAttempts: 0, lockedUntil: null }
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60_000)
}
