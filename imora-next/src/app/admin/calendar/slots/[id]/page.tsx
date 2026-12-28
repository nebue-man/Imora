import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { removeSlotAction, saveSlotAction } from '@/lib/calendar/actions'
import { getSlot, studioHours } from '@/lib/calendar/db'
import { hourLabel, slotLabel } from '@/lib/calendar/rules'
import { displayPhone } from '@/lib/members/phone'
import { formatDay, isDay, todayInColombo } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'
import { MIN_HOURS } from '@/lib/spaces/types'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm, FieldError } from '@/components/admin/ActionForm'
import { SelectField, TextField } from '@/components/admin/fields'

/** A phone booking or blocked time: add one, move it, or remove it. */
export default async function SlotAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ day?: string; space?: string; start?: string; state?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const asked = await searchParams
  if (id !== 'new' && !/^[1-9]\d{0,8}$/.test(id)) notFound()
  const [{ spaces }, studio, existing] = await Promise.all([loadCatalog(), studioHours(), id === 'new' ? null : getSlot(Number(id))])
  if (id !== 'new' && !existing) notFound()

  const state = existing?.state ?? (asked.state === 'blocked' ? 'blocked' : 'confirmed')
  const day = existing?.day ?? (asked.day && isDay(asked.day) ? asked.day : todayInColombo())
  const shortest = state === 'blocked' ? 1 : MIN_HOURS
  const askedStart = /^\d{1,2}$/.test(asked.start ?? '') ? Number(asked.start) : studio.opens
  // Tapping the last hour of the day still gives a hire that is long enough.
  const start = existing?.startHour ?? Math.min(askedStart, studio.closes - shortest)
  const end = existing?.endHour ?? start + shortest
  // A Slot from before the opening hours changed keeps its own times in the lists.
  const first = Math.min(studio.opens, existing?.startHour ?? 24)
  const last = Math.max(studio.closes, existing?.endHour ?? 0)
  const hours = Array.from({ length: last - first + 1 }, (_, i) => ({ value: first + i, label: hourLabel(first + i) }))

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href={`/admin/calendar?day=${day}`} className="ad-back">← {formatDay(day)}</Link></p>
        <h1>{existing ? slotLabel(existing) : state === 'blocked' ? 'Block time' : 'Add a phone booking'}</h1>
        <p className="ad-hint">
          {state === 'blocked'
            ? 'For repairs, cleaning or your own shoots. Nobody can book this time. If you need time to clear up afterwards, block that too.'
            : 'This keeps the time. To record the price or give Points, add a Booking by hand under Bookings as well.'}
        </p>
        <ActionForm action={saveSlotAction.bind(null, existing?.id ?? null)}>
          <input type="hidden" name="state" value={state} />
          <FieldError name="state" />
          <SelectField name="space" label="Space" defaultValue={existing?.space ?? asked.space} options={spaces.map((s) => ({ value: s.slug, label: s.name }))} />
          <TextField name="day" label="Day" type="date" defaultValue={day} />
          <div className="ad-row">
            <SelectField name="startHour" label="From" defaultValue={start} options={hours.slice(0, -1)} />
            <SelectField name="endHour" label="Until" defaultValue={end} options={hours.slice(1)} hint={state === 'blocked' ? undefined : `At least ${MIN_HOURS} hours.`} />
          </div>
          {state === 'confirmed' && (
            <div className="ad-row">
              <TextField name="customerName" label="Name" defaultValue={existing?.customerName} />
              <TextField name="phone" label="WhatsApp number (optional)" inputMode="tel" defaultValue={existing?.phone ? displayPhone(existing.phone) : ''} />
            </div>
          )}
          <TextField name="note" label={state === 'blocked' ? 'What for? (optional)' : 'Note (optional)'} defaultValue={existing?.note} hint="Only you see this." />
        </ActionForm>
        {existing && (
          <section className="ad-section">
            <ActionForm
              action={removeSlotAction.bind(null, existing.id, existing.day)}
              submitLabel="Remove from the calendar"
              inline
              danger
              confirm={`Remove “${slotLabel(existing)}” from the calendar? The time becomes free. This can’t be undone.`}
            />
          </section>
        )}
      </main>
    </>
  )
}
