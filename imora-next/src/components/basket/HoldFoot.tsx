'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { HoldStanding } from '@/lib/bookings/send'
import type { HoldProblem, SessionView } from '@/lib/bookings/session'
import type { Contact } from '@/lib/bookings/validate'
import { whenText } from '@/lib/calendar/rules'
import { HOLD_HOURS, MAX_HOLDS } from '@/lib/calendar/times'
import { displayPhone } from '@/lib/members/phone'

const when = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Colombo' })

const MESSAGE: Record<HoldProblem['kind'], string> = {
  taken: 'Someone just took one of your times. Pick another one above, then hold it.',
  tooMany: `One WhatsApp number can hold ${MAX_HOLDS} times at once. Remove one, or wait until we’ve confirmed the ones you have.`,
  prices: 'Prices have changed. Check the new total, then hold your time.',
  reward: 'That Reward can’t be used any more. Check the new total, then hold your time.',
  failed: 'We couldn’t reach our calendar, so we don’t know if your time is held. Check your connection and try again. It won’t be booked twice.',
  tooOften: 'That’s a lot of tries from your connection. Wait an hour, or message us on WhatsApp.',
  details: 'Check your name and number.',
}

/** What became of the Booking this Basket was sent as before. */
const BEFORE: Partial<Record<HoldStanding['state'], string>> = {
  held: 'You changed your basket. Hold it again to keep the new version. We keep the old one until then.',
  ranOut: 'Your hold ran out, so the time is open to others again. You can hold it once more if it’s still free.',
  closed: 'That booking was cancelled. If you still want the time, you can hold it again.',
}

interface Props {
  /** The Member's own name and number; visitors type theirs. */
  member: Contact | null
  before: HoldStanding['state'] | null
  busy: SessionView['busy']
  problem: HoldProblem | null
  /** Typing after a refusal, so its message can go. */
  onType: () => void
  onHold: (contact: Contact) => void
}

/** The end of a Basket that hires a Space: who it is for, and the button that holds the time. */
export function HoldFoot({ member, before, busy, problem, onType, onHold }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const errors = problem?.kind === 'details' ? problem.errors : {}
  const field = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    set(e.target.value)
    if (problem?.kind === 'details') onType()
  }
  return (
    <form
      className="bk-hold"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) onHold(member ?? { name, phone })
      }}
    >
      {member ? (
        <p className="bk-small">For {member.name}, {displayPhone(member.phone)}.</p>
      ) : (
        <>
          <label className="bk-field">
            <span>Your name</span>
            <input value={name} onChange={field(setName)} autoComplete="name" maxLength={80} aria-invalid={!!errors.name} aria-describedby={errors.name && 'bk-name-error'} />
            {errors.name && <em id="bk-name-error">{errors.name}</em>}
          </label>
          <label className="bk-field">
            <span>WhatsApp number</span>
            <input value={phone} onChange={field(setPhone)} type="tel" autoComplete="tel" aria-invalid={!!errors.phone} aria-describedby={errors.phone && 'bk-phone-error'} />
            {errors.phone && <em id="bk-phone-error">{errors.phone}</em>}
          </label>
        </>
      )}
      {problem && <p className="bk-unsaved" role="alert">{MESSAGE[problem.kind]}</p>}
      {busy === 'checking' && <p className="bk-small" role="status">Checking if your time is held…</p>}
      {before && BEFORE[before] && !problem && busy !== 'checking' && <p className="bk-unsaved" role="status">{BEFORE[before]}</p>}
      <button type="submit" className="bk-send" disabled={busy !== null}>{busy === 'holding' ? 'Holding…' : 'Hold my time'}</button>
      <p className="bk-small">
        We keep it for you for {HOLD_HOURS} hours while we agree it on WhatsApp. Nothing is charged here. <Link href="/privacy">What we store</Link>
      </p>
    </form>
  )
}

interface HeldProps {
  standing: HoldStanding
  /** Its time is up and we couldn't ask how it stands. */
  unsure: boolean
  href: string
  onNew: () => void
}

/** After the Hold: which times and until when, and the way on to WhatsApp. */
export function HeldFoot({ standing, unsure, href, onNew }: HeldProps) {
  if (standing.state !== 'held' && standing.state !== 'confirmed') return null
  const times = standing.times.map(whenText).join('; ')
  return (
    <div className="bk-hold">
      <p className="bk-held" role="status">
        {standing.state === 'confirmed' ? (
          <><strong>Confirmed: {times}.</strong> To change it, message us on WhatsApp.</>
        ) : unsure ? (
          <><strong>We held {times} until {when.format(new Date(standing.until))}.</strong> We couldn&rsquo;t check if it&rsquo;s confirmed. Ask us on WhatsApp.</>
        ) : (
          <><strong>Held for you until {when.format(new Date(standing.until))}:</strong> {times}. Now send us the message on WhatsApp, so we can confirm it.</>
        )}
      </p>
      <a className="bk-send" href={href} target="_blank" rel="noopener noreferrer">Open WhatsApp ↗</a>
      <button type="button" className="bk-clear" onClick={onNew}>Start a new basket</button>
    </div>
  )
}
