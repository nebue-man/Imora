import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { closeDayAction, reopenDayAction, saveOpeningHoursAction } from '@/lib/calendar/actions'
import { slotsThatDontFit, studioHours } from '@/lib/calendar/db'
import { hourLabel, longestHire, slotLabel, timeText } from '@/lib/calendar/rules'
import { formatDay, todayInColombo } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'
import { hoursText } from '@/lib/spaces/types'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { SelectField, TextField } from '@/components/admin/fields'

const hours = Array.from({ length: 25 }, (_, h) => ({ value: h, label: h === 24 ? 'midnight (end of the day)' : hourLabel(h) }))

export default async function OpeningHoursAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const admin = await requireAdmin()
  const { saved } = await searchParams
  const today = todayInColombo()
  const [studio, catalog] = await Promise.all([studioHours(), loadCatalog()])
  const misfits = await slotsThatDontFit(studio, today)
  const tooLong = catalog.studioPackages.filter((p) => p.visible && p.hours > longestHire(studio))
  const spaceName = (slug: string) => catalog.spaces.find((s) => s.slug === slug)?.name ?? slug
  const closedDays = studio.closedDays.filter((c) => c.day >= today)

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin/calendar" className="ad-back">← Studio calendar</Link></p>
        <h1>Opening hours</h1>
        {saved && <p className="ad-note" role="status">Saved. It’s live on the site now.</p>}
        {misfits.length > 0 && (
          <div className="ad-alert">
            <p>These are still in the calendar, but the studio isn’t open then. Move or remove them, and tell the customer:</p>
            <ul>
              {misfits.map((s) => (
                <li key={s.id}>
                  <Link className="ad-link" href={`/admin/calendar/slots/${s.id}`}>{formatDay(s.day)}, {timeText(s)}: {slotLabel(s)}, {spaceName(s.space)}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {tooLong.length > 0 && (
          <div className="ad-alert">
            <p>These studio packages are longer than an opening day, so nobody can book them:</p>
            <ul>
              {tooLong.map((p) => (
                <li key={p.id}><Link className="ad-link" href={`/admin/studio-packages/${p.id}`}>{p.name}, {hoursText(p.hours)}, {spaceName(p.space)}</Link></li>
              ))}
            </ul>
          </div>
        )}

        <section className="ad-section" aria-labelledby="h-hours">
          <h2 id="h-hours">Every day, all four Spaces</h2>
          <ActionForm action={saveOpeningHoursAction} inline>
            <div className="ad-row">
              <SelectField name="opens" label="Opens" defaultValue={studio.opens} options={hours.slice(0, -1)} />
              <SelectField name="closes" label="Closes" defaultValue={studio.closes} options={hours.slice(1)} />
            </div>
          </ActionForm>
        </section>

        <section className="ad-section" aria-labelledby="h-closed">
          <h2 id="h-closed">Closed days</h2>
          {closedDays.length === 0 ? <p className="ad-hint">No closed days ahead.</p> : (
            <ul className="ad-list">
              {closedDays.map((c) => (
                <li key={c.day}>
                  <span className="ad-item"><strong>{formatDay(c.day)}</strong>{c.note && <span>{c.note}</span>}</span>
                  <ActionForm action={reopenDayAction.bind(null, c.day)} submitLabel="Open again" inline />
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={closeDayAction} submitLabel="Close this day" inline>
            <div className="ad-row">
              <TextField name="day" label="Day" type="date" />
              <TextField name="note" label="Why? (optional)" hint="Only you see this." />
            </div>
          </ActionForm>
        </section>
      </main>
    </>
  )
}
