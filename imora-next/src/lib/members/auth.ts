import 'server-only'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/lib/db/client'
import * as t from '@/lib/db/schema'
import { approveEmailChangeText, confirmNewEmailText, resetPasswordText, sendEmail } from './email'
import { PASSWORD_MAX, PASSWORD_MIN } from './join'
import { releaseRewards } from '@/lib/points/ledger'
import { ensureWelcomeReward } from './db'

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

/** This site's address for a link in an email, from the request's Host if it is one of ours. */
export function siteOrigin(h: Headers): string {
  const host = h.get('host') ?? ''
  const ours = allowedHosts().some((a) => (a.endsWith(':*') ? host.startsWith(a.slice(0, -1)) && /^\d+$/.test(host.slice(a.length - 1)) : host === a))
  if (!ours) throw new Error(`Not one of this site's hosts: ${host}`)
  return `${onVercel ? 'https' : 'http'}://${host}`
}

/** The same link, landing on /account with a note about how far the change of email is. */
function landingOn(url: string, note: 'approved' | 'changed'): string {
  const u = new URL(url)
  u.searchParams.set('callbackURL', `/account?email=${note}`)
  return u.href
}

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
      changeEmail: {
        enabled: true,
        // The current address has to approve first, so someone who only got into the
        // account can't move it to an address of their own.
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          await sendEmail(user.email, 'Approve the new email for your Imora account', approveEmailChangeText(user.name, newEmail, landingOn(url, 'approved')))
        },
      },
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
      // Joining is ours (joining.ts): the password is chosen after the email is confirmed, never before.
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(user.email, 'Reset your Imora password', resetPasswordText(user.name, url))
      },
    },
    // Only for the second step of changing an email: the link sent to the new address.
    emailVerification: {
      sendOnSignUp: false,
      sendOnSignIn: false,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(user.email, 'Confirm your new email for Imora', confirmNewEmailText(user.name, landingOn(url, 'changed')))
      },
      // A link must never confirm an account whose password was set before: that is how
      // someone could take over an account they prepared for another person's email.
      beforeEmailVerification: async () => {
        throw new APIError('FORBIDDEN', { message: 'This link no longer works. Join again to get a new one.' })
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
