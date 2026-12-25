import 'server-only'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { headers } from 'next/headers'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { confirmEmailText, resetPasswordText, sendEmail } from './email'
import { PASSWORD_MAX, PASSWORD_MIN } from './join'
import { normalizePhone } from './phone'
import { releaseRewards } from '@/lib/points/ledger'
import { ensureWelcomeReward } from './rewards-db'

// Member sign-in (ADR 0002). Entirely separate from the Admin's own login:
// different tables, different cookie, so a Member can never reach /admin.

const onVercel = Boolean(process.env.VERCEL)

/**
 * The site's own hosts. Any other Host header is refused. On Vercel: this deployment,
 * its branch URL and the production URL, plus SITE_HOSTS (comma-separated, for a
 * custom domain such as "imora.studio,www.imora.studio"). Off Vercel: localhost on any port.
 */
function allowedHosts(): string[] {
  const extra = (process.env.SITE_HOSTS ?? '').split(',').map((h) => h.trim())
  const hosts = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, ...extra]
  if (!onVercel) hosts.push('localhost:*', '127.0.0.1:*')
  return hosts.filter((h): h is string => Boolean(h))
}

/** An unconfirmed sign-up older than this (the confirm link has expired) no longer holds its phone number. */
const STALE_UNCONFIRMED_MS = 60 * 60 * 1000

function createAuth() {
  return betterAuth({
    appName: 'Imora',
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: {
      allowedHosts: allowedHosts(),
      protocol: onVercel ? 'https' : 'http',
    },
    database: drizzleAdapter(db(), {
      provider: 'pg',
      // neon-http has no interactive transactions.
      transaction: false,
      schema: {
        members: t.members,
        memberSessions: t.memberSessions,
        memberAccounts: t.memberAccounts,
        memberVerifications: t.memberVerifications,
        memberRateLimits: t.memberRateLimits,
      },
    }),
    user: {
      modelName: 'members',
      additionalFields: {
        phone: { type: 'string', required: true, unique: true, input: true },
        offers: { type: 'boolean', required: false, defaultValue: false, input: true },
      },
      changeEmail: { enabled: true },
      deleteUser: {
        enabled: true,
        // Points history goes with the account (cascade); the Welcome fingerprints stay, by design.
        // Points held for a Reward go too, so open Bookings return to their price without it.
        beforeDelete: async (user) => releaseRewards(user.id),
      },
    },
    session: { modelName: 'memberSessions' },
    account: { modelName: 'memberAccounts' },
    verification: { modelName: 'memberVerifications' },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      revokeSessionsOnPasswordReset: true,
      // Joining again with an unconfirmed email: send the confirm link again, so the
      // "we sent a link" message stays true. Confirmed Members get nothing (they can
      // use "Forgot your password?"), so the form never reveals who has an account.
      onExistingUserSignUp: async ({ user }, request) => {
        if (!user.emailVerified) {
          // The link is built from this request's host, so its headers must come along.
          await auth().api.sendVerificationEmail({
            body: { email: user.email, callbackURL: '/account?welcome=1' },
            headers: request?.headers ?? (await headers()),
          })
        }
      },
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(user.email, 'Reset your Imora password', resetPasswordText(user.name, url))
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(user.email, 'Confirm your email for Imora', confirmEmailText(user.name, url))
      },
      afterEmailVerification: async (user) => {
        const member = user as typeof user & { phone: string }
        // Never let a reward problem break confirming or signing in: the email is already
        // marked confirmed at this point. /account retries (ensureWelcomeReward).
        try {
          await ensureWelcomeReward({ id: member.id, email: member.email, phone: member.phone })
        } catch (e) {
          console.error('[members] Welcome reward failed; /account will retry', e)
        }
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Every sign-up path stores the phone in one form, and one phone means one Member.
          before: async (user) => {
            const phone = normalizePhone(String(user.phone ?? ''))
            if (!phone) throw new APIError('BAD_REQUEST', { message: 'Enter a phone number like 077 123 4567.' })
            const [taken] = await db()
              .select({ id: t.members.id, emailVerified: t.members.emailVerified, createdAt: t.members.createdAt })
              .from(t.members)
              .where(eq(t.members.phone, phone))
            if (taken) {
              // Someone may have typed this number and never confirmed. Once their link
              // has expired, that sign-up is dropped so the number's real owner can join.
              const stale = !taken.emailVerified && Date.now() - taken.createdAt.getTime() > STALE_UNCONFIRMED_MS
              if (!stale) throw new APIError('BAD_REQUEST', { message: 'That phone number already has an Imora account. Sign in instead.' })
              await db().delete(t.members).where(and(eq(t.members.id, taken.id), eq(t.members.emailVerified, false)))
            }
            return { data: { ...user, phone } }
          },
        },
        update: {
          // Members can't change their own phone: it ties Rewards to the real WhatsApp
          // sender, so only the Shop owner changes it (directly in /admin, not through here).
          // Refused outright: Better Auth merges a hook's returned data into the update,
          // so leaving `phone` out of the result would not remove it.
          before: async (data) => {
            if ('phone' in data) {
              throw new APIError('FORBIDDEN', { message: 'To change your WhatsApp number, message us on WhatsApp from the new number.' })
            }
          },
        },
      },
    },
    // Our forms (src/lib/members/actions.ts) are the only way to do these, so their
    // checks and attempt limits can't be skipped by calling /api/auth directly.
    // Server-side auth().api calls aren't affected. The links in emails
    // (/verify-email, /reset-password/:token) stay open.
    disabledPaths: [
      '/sign-up/email',
      '/sign-in/email',
      '/request-password-reset',
      '/reset-password',
      '/change-password',
      '/update-user',
      '/change-email',
      '/delete-user',
      '/send-verification-email',
    ],
    rateLimit: { enabled: true, storage: 'database', modelName: 'memberRateLimits' },
    advanced: { cookiePrefix: 'imora-member' },
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  })
}

let instance: ReturnType<typeof createAuth> | null = null

/** The Member sign-in service. Created on first use, like the database connection. */
export function auth() {
  instance ??= createAuth()
  return instance
}
