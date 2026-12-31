import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { attachAction, cancelAction, confirmAction, detachAction, keepOpenAction, markDoneAction, removeRewardAction, addRewardAction } from '@/lib/bookings/actions'
import { getBooking } from '@/lib/bookings/db'
import { totalText } from '@/lib/bookings/record'
import { AUTO_CLOSE_DAYS, closesOn, POINTS_PER_JOB, SLOTS_LABEL, slotStatus, slotsStatus, SOURCE_LABEL, STATE_LABEL } from '@/lib/bookings/rules'
import { removeFromBookingAction } from '@/lib/calendar/actions'
import { whenText } from '@/lib/calendar/rules'
import { findMembers } from '@/lib/members/db'
import { displayPhone } from '@/lib/members/phone'
import { pointsOf } from '@/lib/points/ledger'
import { rewardLevels } from '@/lib/rewards/db'
import { pointsText, rewardLabel, rewardProgress } from '@/lib/rewards/rules'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { Checkbox, TextField } from '@/components/admin/fields'

const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Colombo' })
const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo' })

export default async function BookingAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ note?: string; saved?: string; find?: string }>
}) {
  const admin = await requireAdmin()
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id < 1) notFound()
  const { note, saved, find } = await searchParams
  const row = await getBooking(id)
  if (!row) notFound()
  const { booking: b, member, pointsEarned, slots } = row
  const now = new Date()
  const standingOfSlots = slotsStatus(b.state, slots, now)
  const itemOf = (slotNo: number | null) => b.items.find((i) => i.slotNo === slotNo)?.name
  const lastSession = slots.filter((s) => s.state === 'confirmed').at(-1)?.day
  // Members to attach: whatever the owner searched for, else whoever has this Booking's number.
  const lookFor = find ?? (member ? '' : b.phone ?? '')
  const candidates = !member && lookFor ? await findMembers(lookFor, 10) : []

  // A Reward is a percentage off, so it needs an item with a price.
  const noPrice = totalText(b) === null
  const canAddReward = b.state === 'requested' && member && !b.reward && !noPrice
  const [standing, levels] = canAddReward ? await Promise.all([pointsOf(member.id), rewardLevels()]) : [null, []]
  const usable = standing ? rewardProgress(levels, standing.available).usable : []

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin/bookings" className="ad-back">← Bookings</Link></p>
        <h1>
          {b.ref} <em className={`ad-badge ad-state-${b.state}`}>{STATE_LABEL[b.state]}</em>
        </h1>
        {saved && <p className="ad-note" role="status">Booking added.</p>}
        {note && <p className="ad-note" role="status">{note.slice(0, 200)}</p>}

        <dl className="ad-facts">
          <dt>Saved</dt><dd>{when.format(b.createdAt)} · {SOURCE_LABEL[b.source]}</dd>
          {b.customerName && <><dt>Name</dt><dd>{b.customerName}</dd></>}
          <dt>WhatsApp</dt><dd>{b.phone ? displayPhone(b.phone) : 'Not known yet'}</dd>
          {b.doneAt && <><dt>Job done</dt><dd>{when.format(b.doneAt)}{pointsEarned !== null && ` · ${pointsEarned} Point${pointsEarned === 1 ? '' : 's'} given`}</dd></>}
          {b.cancelledAt && (
            <><dt>Cancelled</dt><dd>{when.format(b.cancelledAt)}{b.closedAutomatically && ` · closed itself after ${AUTO_CLOSE_DAYS} quiet days`}</dd></>
          )}
        </dl>

        <ul className="ad-lines">
          {b.items.map((i, n) => (
            <li key={n}>
              <span>{i.name}{i.quantity > 1 && ` ×${i.quantity}`}{i.discount && <em> · {i.discount}</em>}</span>
              <span>{i.discount && i.original !== null && <s>{formatLKR(i.original)}</s>} {i.final === null ? 'Price to agree' : formatLKR(i.final)}</span>
            </li>
          ))}
          {b.reward && <li><span>Reward: {rewardLabel(b.reward)}</span><span>−{formatLKR(b.reward.off)}</span></li>}
          <li className="ad-lines-total"><span>Total</span><span>{totalText(b) ?? 'Price to agree'}</span></li>
        </ul>

        {slots.length > 0 && (
          <section className="ad-section" aria-labelledby="h-time">
            <h2 id="h-time">Studio time{standingOfSlots && <em className={`ad-badge ad-slots-${standingOfSlots}`}>{SLOTS_LABEL[standingOfSlots]}</em>}</h2>
            <ul className="ad-list">
              {slots.map((s) => (
                <li key={s.id}>
                  <span className="ad-item">
                    <strong>{whenText(s)}</strong>
                    <span>
                      {itemOf(s.slotNo)}
                      {b.state === 'requested' && {
                        confirmed: ' · Confirmed',
                        held: ` · held until ${s.expiresAt && when.format(s.expiresAt)}`,
                        ranOut: ' · Hold ran out, so others can book it',
                      }[slotStatus(s, now)]}
                    </span>
                  </span>
                  {b.state === 'requested' && (
                    <span className="ad-row">
                      <Link href={`/admin/calendar/slots/${s.id}`} className="ad-btn">Move</Link>
                      {b.items.length > 1 && (
                        <ActionForm action={removeFromBookingAction.bind(null, s.id, b.id)} submitLabel="Remove" inline danger confirm={`Remove ${itemOf(s.slotNo)}, ${whenText(s)} from this Booking? The time becomes free and the total goes down.`} />
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {standingOfSlots && standingOfSlots !== 'confirmed' && (
              <>
                <p className="ad-hint">
                  {standingOfSlots === 'held'
                    ? 'Confirm once you’ve agreed it on WhatsApp. If you don’t, the time becomes free when the Hold ends.'
                    : 'You can still Confirm it if nobody else has taken the time.'}
                </p>
                <ActionForm action={confirmAction.bind(null, b.id)} submitLabel={slots.length > 1 ? 'Confirm these times' : 'Confirm this time'} inline />
              </>
            )}
          </section>
        )}

        <section className="ad-section" aria-labelledby="h-member">
          <h2 id="h-member">Member</h2>
          {member ? (
            <>
              <p>
                <Link className="ad-link" href={`/admin/members/${member.id}`}>{member.name}</Link> · {member.email} · {displayPhone(member.phone)}
              </p>
              {b.phone && b.phone !== member.phone && (
                <p className="ad-alert">This Booking’s WhatsApp number isn’t the Member’s number. Check it’s really them.</p>
              )}
              {b.state === 'requested' && (
                <ActionForm action={detachAction.bind(null, b.id)} submitLabel="Detach from this Member" inline danger />
              )}
            </>
          ) : (
            <>
              <p className="ad-hint">
                {b.state === 'done'
                  ? 'Attaching now gives no Points: Points only come from Job done.'
                  : 'Attach the Member before marking Job done, so they get the Points. Search by the WhatsApp number the message came from.'}
              </p>
              <form className="ad-search" role="search">
                <input name="find" defaultValue={lookFor} placeholder="Phone number, email or name" aria-label="Find a Member" />
                <button type="submit" className="ad-btn">Find</button>
              </form>
              {lookFor && candidates.length === 0 && <p className="ad-hint">No Member matches “{lookFor}”.</p>}
              {candidates.length > 0 && (
                <ul className="ad-list">
                  {candidates.map((m) => (
                    <li key={m.id}>
                      <span className="ad-item">
                        <strong>{m.name}</strong>
                        <span>{displayPhone(m.phone)} · {m.email}{!m.emailVerified && ' · email not confirmed'}</span>
                      </span>
                      <ActionForm action={attachAction.bind(null, b.id)} submitLabel="Attach" inline>
                        <input type="hidden" name="memberId" value={m.id} />
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {b.state === 'requested' && (b.reward || member) && (
          <section className="ad-section" aria-labelledby="h-reward">
            <h2 id="h-reward">Reward</h2>
            {b.reward ? (
              <>
                <p className="ad-hint">
                  {pointsText(b.reward.points)} {b.reward.points === 1 ? 'is' : 'are'} held for this Booking: spent at Job done, or free again if it’s Cancelled (unless they would have expired by now).
                  Removing the Reward puts the total back to {formatLKR(b.total + b.reward.off)}.
                </p>
                <ActionForm action={removeRewardAction.bind(null, b.id)} submitLabel="Remove Reward" inline danger />
              </>
            ) : noPrice ? (
              <p className="ad-hint">
                This Booking has no price yet, so a Reward has nothing to come off. If they want to use one, <Link href="/admin/bookings/new" className="ad-link">add a Booking by hand</Link> with the agreed price, use the Reward there, and cancel this one.
              </p>
            ) : (
              <>
                <p className="ad-hint">
                  {member!.name} has {pointsText(standing!.available)} to use{standing!.held > 0 && ` (${standing!.held} more held for other Bookings)`}.
                  {usable.length === 0 ? ' Not enough for a Reward yet.' : ' Add a Reward only if they ask for it. It comes off the total above.'}
                  {b.source === 'basket' && ' If their WhatsApp message shows a Reward but this Booking doesn’t, their Points were already in use or the Reward had changed. Settle the price with them.'}
                </p>
                {usable.map((l) => (
                  <ActionForm key={l.id} action={addRewardAction.bind(null, b.id, l.id)} submitLabel={`Use ${rewardLabel(l)}`} inline />
                ))}
              </>
            )}
          </section>
        )}

        {b.state === 'requested' && (
          <>
            <section className="ad-section" aria-labelledby="h-done">
              <h2 id="h-done">Job done</h2>
              <p className="ad-hint">
                {member
                  ? `Tick this once the work is delivered. ${member.name} gets the Points below.`
                  : 'No Member is attached, so marking Job done now gives no Points.'}
              </p>
              <ActionForm action={markDoneAction.bind(null, b.id)} submitLabel="Mark Job done" inline confirm="Mark this Booking Job done? This can’t be undone.">
                {member && (
                  <TextField name="points" label="Points for this job" inputMode="numeric" hint={`Leave empty for the usual ${POINTS_PER_JOB}.`} />
                )}
                {b.reward && (
                  <Checkbox
                    name="senderConfirmed"
                    label={`The WhatsApp message came from ${member ? displayPhone(member.phone) : 'the Member’s number'}`}
                    hint="A Reward only counts from the Member’s own number. If it came from another number, remove the Reward first."
                  />
                )}
              </ActionForm>
            </section>
            <section className="ad-section" aria-labelledby="h-open">
              <h2 id="h-open">Keep open</h2>
              <p className="ad-hint">
                With no activity, this Booking closes itself on {day.format(closesOn(b.updatedAt, lastSession))}.
                For work booked further ahead, press this to count today as activity.
              </p>
              <ActionForm action={keepOpenAction.bind(null, b.id)} submitLabel={`Keep open another ${AUTO_CLOSE_DAYS} days`} inline />
            </section>
            <section className="ad-section" aria-labelledby="h-cancel">
              <h2 id="h-cancel">Cancel</h2>
              <ActionForm action={cancelAction.bind(null, b.id)} submitLabel="Cancel this Booking" inline danger confirm={`Cancel this Booking? ${slots.length ? 'Its studio time becomes free. ' : ''}This can’t be undone.`} />
            </section>
          </>
        )}
      </main>
    </>
  )
}
