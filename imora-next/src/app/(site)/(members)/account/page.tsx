import type { Metadata } from 'next'
import Link from 'next/link'
import { Field, MemberForm } from '@/components/members/MemberForm'
import { changeEmailAction, deleteAccountAction, signOutAction, updateProfileAction } from '@/lib/members/actions'
import { ensureWelcomeReward } from '@/lib/members/db'
import { requireMember } from '@/lib/members/session'
import { displayPhone } from '@/lib/members/phone'
import { bookingsForMember } from '@/lib/bookings/db'
import { totalText } from '@/lib/bookings/record'
import { SLOTS_LABEL, slotsStatus, STATE_LABEL } from '@/lib/bookings/rules'
import { whenText } from '@/lib/calendar/rules'
import { rewardLevels } from '@/lib/rewards/db'
import { pointsText, rewardLabel, rewardProgress } from '@/lib/rewards/rules'
import { POINTS_LAST_MONTHS } from '@/lib/points/expiry'
import { pointsOf } from '@/lib/points/ledger'
import { formatDay } from '@/lib/services/day'
import { formatLKR } from '@/lib/services/pricing'

export const metadata: Metadata = { title: 'My account | Imora' }
export const dynamic = 'force-dynamic'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Colombo' })

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string; email?: string; error?: string }> }) {
  const member = await requireMember()
  // Catches a Welcome reward whose first try failed at confirmation. Does nothing once decided.
  await ensureWelcomeReward(member).catch((e) => console.error('[members] Welcome reward retry failed', e))
  const [{ available, held, lastDay, history }, bookings, levels, { welcome, email: emailStep, error: linkError }] = await Promise.all([
    pointsOf(member.id), bookingsForMember(member.id), rewardLevels(), searchParams,
  ])
  const { usable, next } = rewardProgress(levels, available)
  const now = new Date()
  const holding = bookings.filter((b) => b.state === 'requested' && b.reward)

  return (
    <div className="mb-wide">
      <h1>Hello, {member.name.split(' ')[0]}</h1>
      {welcome && <p className="mb-note" role="status" style={{ marginBottom: 24 }}>Your email is confirmed. Welcome to Imora.</p>}
      {emailStep && linkError && <p className="mb-alert" role="alert" style={{ marginBottom: 24 }}>That link has expired or was already used, so your email hasn’t changed. You can start again under “Change email”.</p>}
      {emailStep === 'approved' && !linkError && <p className="mb-note" role="status" style={{ marginBottom: 24 }}>Approved. Now open the link we sent to your new address.</p>}
      {emailStep === 'changed' && !linkError && <p className="mb-note" role="status" style={{ marginBottom: 24 }}>Your account now uses {member.email}.</p>}

      <div className="mb-points" aria-label="Points balance">
        <b>{available}</b>
        <span>
          {available === 1 ? 'Point' : 'Points'} to use{held > 0 && `, and ${held} held for Bookings you’ve sent`}. Every finished job adds more.
          {lastDay && <> Use them by <strong>{formatDay(lastDay)}</strong>, or finish another job by then to keep them longer.</>}
        </span>
      </div>

      {levels.length > 0 && (
        <section className="mb-section" aria-labelledby="h-rewards">
          <h2 id="h-rewards">Rewards</h2>
          <p className="mb-lead">
            {usable.length > 0 && 'You have enough for a Reward. Pick it under “Use your Points” in the Basket, or keep saving. '}
            {next && `${pointsText(next.missing)} more for ${next.level.percent}% off.`}
          </p>
          <ul className="mb-history">
            {levels.map((l) => (
              <li key={l.id}>
                <span>{rewardLabel(l)} <small className="mb-ref">up to {formatLKR(l.maxOff)}</small></span>
                <span>{l.points <= available ? 'Ready to use' : `${pointsText(l.points - available)} to go`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-section" aria-labelledby="h-bookings">
        <h2 id="h-bookings">Your Bookings</h2>
        {bookings.length === 0 ? (
          <p className="mb-lead">Nothing yet. Bookings you send from the Basket while signed in show here.</p>
        ) : (
          <ul className="mb-history">
            {bookings.map((b) => {
              const time = slotsStatus(b.state, b.slots, now)
              return (
              <li key={b.id}>
                <span>
                  {b.items.map((i) => (i.quantity > 1 ? `${i.name} ×${i.quantity}` : i.name)).join(', ')}
                  <small className="mb-ref"> · {[b.ref, totalText(b)].filter(Boolean).join(' · ')}{b.reward && ` with ${b.reward.percent}% Reward`}</small>
                  {b.slots.length > 0 && b.state !== 'cancelled' && <small className="mb-ref"> · {b.slots.map(whenText).join('; ')}</small>}
                </span>
                <span>
                  <time dateTime={b.createdAt.toISOString()}>{day.format(b.createdAt)}</time> · {time ? SLOTS_LABEL[time] : STATE_LABEL[b.state]}
                </span>
              </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="mb-section" aria-labelledby="h-history">
        <h2 id="h-history">Points history</h2>
        <p className="mb-lead">Points last {POINTS_LAST_MONTHS} months after your latest finished job, or after Points were last added if that’s later. Points held for a Booking don’t expire.</p>
        {history.length === 0 && holding.length === 0 ? (
          <p className="mb-lead">No Points yet. Your first finished job will show here.</p>
        ) : (
          <ul className="mb-history">
            {holding.map((b) => (
              <li key={`held-${b.id}`}>
                <span>Held for {b.reward!.percent}% off, {b.ref}</span>
                <span>{b.reward!.points} held</span>
              </li>
            ))}
            {history.map((e) => (
              <li key={e.id}>
                <span>{e.note}</span>
                <span>
                  <time dateTime={e.createdAt.toISOString()}>{day.format(e.createdAt)}</time> · {e.points > 0 ? '+' : ''}{e.points}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-section" aria-labelledby="h-details">
        <h2 id="h-details">Your details</h2>
        <dl className="mb-facts">
          <dt>Email</dt><dd>{member.email}</dd>
          <dt>WhatsApp number</dt><dd>{displayPhone(member.phone)}</dd>
        </dl>
        <p className="mb-lead">To change your WhatsApp number, message us on WhatsApp from the new number.</p>
        <MemberForm action={updateProfileAction} submitLabel="Save details" pendingLabel="Saving…">
          <Field name="name" label="Name" autoComplete="name" defaultValue={member.name} required />
          <label className="mb-check">
            <input type="checkbox" name="offers" defaultChecked={member.offers} />
            <span>Send me offers by email.</span>
          </label>
        </MemberForm>
      </section>

      <section className="mb-section" aria-labelledby="h-email">
        <h2 id="h-email">Change email</h2>
        <p className="mb-lead">We’ll ask your current address to approve it first.</p>
        <MemberForm action={changeEmailAction} submitLabel="Send confirmation" pendingLabel="Sending…">
          <Field id="new-email" name="email" label="New email" type="email" autoComplete="email" required />
          <Field id="email-password" name="password" label="Your password" type="password" autoComplete="current-password" required />
        </MemberForm>
      </section>

      <section className="mb-section">
        <form action={signOutAction}>
          <button type="submit" className="mb-btn mb-btn-danger" style={{ borderColor: 'var(--line)', color: 'var(--cream)' }}>Sign out</button>
        </form>
      </section>

      <section className="mb-section mb-danger" aria-labelledby="h-delete">
        <h2 id="h-delete">Delete my account</h2>
        <p className="mb-lead">
          This removes your details and Points for good, including any Reward on a Booking that isn’t finished yet. It can’t be undone. <Link className="mb-inline" href="/privacy">What we keep afterwards</Link>.
        </p>
        <MemberForm action={deleteAccountAction} submitLabel="Delete my account" pendingLabel="Deleting…" danger>
          <Field name="password" label="Your password" type="password" autoComplete="current-password" required />
          <Field name="confirm" label="Type DELETE to confirm" autoComplete="off" required />
        </MemberForm>
      </section>
    </div>
  )
}
