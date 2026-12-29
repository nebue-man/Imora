'use server'
// The Shop owner's Studio calendar in /admin. Server actions are public endpoints,
// so each one checks the Admin login itself.
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { bookByPhone, moveSlot, removeSlotFromBooking } from '@/lib/bookings/slots'
import { parsePrice, PRICE_ERROR } from '@/lib/bookings/validate'
import { todayInColombo } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'
import type { Day } from '@/lib/services/types'
import { hoursText } from '@/lib/spaces/types'
import { closeDay, getSlot, removeSlot, reopenDay, saveOpeningHours, saveSlot, studioHours } from './db'
import { parseClosedDay, parseMove, parseOpeningHours, parseSlot, type SlotDetails } from './rules'

export async function saveSlotAction(id: number | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const [studio, current] = await Promise.all([studioHours(), id ? getSlot(id) : null])
  const parsed = parseSlot(Object.fromEntries(fd), studio, todayInColombo(), current ?? undefined)
  if (current?.bookingId) return { error: 'This belongs to a Booking now. Reload the page.' }
  if (!parsed.ok) return { errors: parsed.errors }
  const typedPrice = id === null && parsed.value.state === 'confirmed' ? String(fd.get('price') ?? '').trim() : ''
  const price = typedPrice ? parsePrice(typedPrice) : null
  if (typedPrice && price === null) return { errors: { price: PRICE_ERROR } }
  const problem = price === null ? await saveSlot(id, parsed.value) : await bookWithPrice(parsed.value, price)
  if (problem) return problem
  redirect(`/admin/calendar?day=${parsed.value.day}&note=saved`)
}

/** With a price, a phone booking is also a Booking, named the way the Basket names one. */
async function bookWithPrice(slot: SlotDetails, price: number) {
  const space = (await loadCatalog()).spaces.find((s) => s.slug === slot.space)
  return bookByPhone(slot, { name: `${space?.name ?? 'Studio Hire'}, ${hoursText(slot.endHour - slot.startHour)}` }, price)
}

const toBooking = (id: number, message: string) => redirect(`/admin/bookings/${id}?note=${encodeURIComponent(message)}`)

export async function moveSlotAction(id: number, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const [studio, slot] = await Promise.all([studioHours(), getSlot(id)])
  if (!slot?.bookingId) return { error: 'This is no longer in the calendar. Go back and look again.' }
  const parsed = parseMove(Object.fromEntries(fd), slot, studio, todayInColombo())
  if (!parsed.ok) return { errors: parsed.errors }
  const moved = await moveSlot({ ...slot, bookingId: slot.bookingId }, parsed.value)
  if (!moved.ok) return { error: moved.error }
  return toBooking(slot.bookingId, moved.message)
}

export async function removeFromBookingAction(id: number, bookingId: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  const removed = await removeSlotFromBooking(id)
  if (!removed.ok) return { error: removed.error }
  return toBooking(bookingId, removed.message)
}

export async function removeSlotAction(id: number, day: Day, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  await removeSlot(id)
  redirect(`/admin/calendar?day=${day}&note=removed`)
}

export async function saveOpeningHoursAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = parseOpeningHours(Object.fromEntries(fd))
  if (!parsed.ok) return { errors: parsed.errors }
  await saveOpeningHours(parsed.value)
  redirect('/admin/calendar/hours?saved=1')
}

export async function closeDayAction(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = parseClosedDay(Object.fromEntries(fd), todayInColombo())
  if (!parsed.ok) return { errors: parsed.errors }
  await closeDay(parsed.value)
  redirect('/admin/calendar/hours?saved=1')
}

export async function reopenDayAction(day: Day, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  await reopenDay(day)
  redirect('/admin/calendar/hours?saved=1')
}
