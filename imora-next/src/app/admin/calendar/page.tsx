import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { slotsBetween, studioHours } from '@/lib/calendar/db'
import { cellAt, hourLabel, isClosed, slotLabel, timeText, weekOf } from '@/lib/calendar/rules'
import { addDays, formatDay, isDay, todayInColombo, utcDate } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'
import { theSpace } from '@/lib/spaces/types'
import { AdminBar } from '@/components/admin/AdminBar'

const NOTES: Record<string, string> = { saved: 'Saved.', removed: 'Removed. The time is free again.' }
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** One week to pick a day from, and that day in all four Spaces, hour by hour. */
export default async function CalendarAdminPage({ searchParams }: { searchParams: Promise<{ day?: string; note?: string }> }) {
  const admin = await requireAdmin()
  const { day: asked = '', note = '' } = await searchParams
  const today = todayInColombo()
  const day = isDay(asked) ? asked : today
  const week = weekOf(day)
  const [{ spaces }, studio, slots] = await Promise.all([loadCatalog(), studioHours(), slotsBetween(week[0], week[6])])

  const onDay = slots.filter((s) => s.day === day)
  const closed = studio.closedDays.find((c) => c.day === day)
  const canAdd = !closed && day >= today
  // Wide enough for Slots from before the opening hours changed.
  const from = Math.min(studio.opens, ...onDay.map((s) => s.startHour))
  const to = Math.max(studio.closes, ...onDay.map((s) => s.endHour))
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const href = (d: string) => `/admin/calendar?day=${d}`

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <div className="ad-section-head">
          <h1>Studio calendar</h1>
          <Link href="/admin/calendar/hours" className="ad-btn">Opening hours</Link>
        </div>
        {NOTES[note] && <p className="ad-note" role="status">{NOTES[note]}</p>}
        <p className="ad-hint">
          Bookings from the site show here by themselves. Add every phone booking, repair and shoot of your own: this calendar is the only record of when a Space is free.
        </p>

        <form className="ad-search" action="/admin/calendar">
          <input type="date" name="day" defaultValue={day} aria-label="Go to a day" key={day} />
          <button type="submit" className="ad-btn">Go</button>
        </form>
        <div className="ad-section-head">
          <Link href={href(addDays(day, -7))} className="ad-link">← Week before</Link>
          {day !== today && <Link href={href(today)} className="ad-link">Today</Link>}
          <Link href={href(addDays(day, 7))} className="ad-link">Week after →</Link>
        </div>
        <nav className="ad-week" aria-label="Days of this week">
          {week.map((d) => {
            const count = slots.filter((s) => s.day === d).length
            return (
              <Link key={d} href={href(d)} aria-current={d === day ? 'date' : undefined} className={d === today ? 'is-today' : undefined}>
                <span>{weekday.format(utcDate(d))}</span>
                <strong>{Number(d.slice(8))}</strong>
                <small>{isClosed(studio, d) ? 'Closed' : count ? `${count} taken` : 'Free'}</small>
              </Link>
            )
          })}
        </nav>

        <h2>{longDay.format(utcDate(day))}</h2>
        {closed && <p className="ad-alert">The studio is closed on {formatDay(day)}{closed.note && `: ${closed.note}`}.</p>}
        {canAdd && (
          <p className="ad-row">
            <Link href={`/admin/calendar/slots/new?day=${day}`} className="ad-btn ad-btn-primary">+ Phone booking</Link>
            <Link href={`/admin/calendar/slots/new?day=${day}&state=blocked`} className="ad-btn">+ Block time</Link>
          </p>
        )}
        <table className="ad-day">
          <colgroup><col />{spaces.map((s) => <col key={s.slug} />)}</colgroup>
          <thead>
            <tr><td className="is-shut" />{spaces.map((s) => <th key={s.slug} scope="col">{s.name}</th>)}</tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h}>
                <th scope="row">{hourLabel(h)}</th>
                {spaces.map((s) => {
                  const cell = cellAt(onDay.filter((x) => x.space === s.slug), h)
                  if (cell.kind === 'rest') return null
                  if (cell.kind === 'gap') return <td key={s.slug} className="is-gap">30 min gap</td>
                  if (cell.kind === 'free') {
                    if (!canAdd || h < studio.opens || h >= studio.closes) return <td key={s.slug} className="is-shut" />
                    return (
                      <td key={s.slug}>
                        <Link className="ad-free" href={`/admin/calendar/slots/new?day=${day}&space=${s.slug}&start=${h}`} aria-label={`Add a phone booking in ${theSpace(s.name)} at ${hourLabel(h)}`}>+</Link>
                      </td>
                    )
                  }
                  const { slot } = cell
                  return (
                    <td key={s.slug} rowSpan={slot.endHour - slot.startHour} className={`is-${slot.state}`}>
                      <Link href={`/admin/calendar/slots/${slot.id}`}>
                        <strong>{slotLabel(slot)}</strong>
                        <span>{timeText(slot)}</span>
                        {slot.state === 'held' && <small>Held</small>}
                      </Link>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </main>
    </>
  )
}
