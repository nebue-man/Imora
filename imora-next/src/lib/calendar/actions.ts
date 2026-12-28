'use server'
// The Shop owner's Studio calendar in /admin. Server actions are public endpoints,
// so each one checks the Admin login itself.
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { todayInColombo } from '@/lib/services/day'
import type { Day } from '@/lib/services/types'
import { closeDay, getSlot, removeSlot, reopenDay, saveOpeningHours, saveSlot, studioHours } from './db'
import { parseClosedDay, parseOpeningHours, parseSlot } from './rules'

export async function saveSlotAction(id: number | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const [studio, current] = await Promise.all([studioHours(), id ? getSlot(id) : null])
  const parsed = parseSlot(Object.fromEntries(fd), studio, todayInColombo(), current ?? undefined)
  if (!parsed.ok) return { errors: parsed.errors }
  const problem = await saveSlot(id, parsed.value)
  if (problem) return problem
  redirect(`/admin/calendar?day=${parsed.value.day}&note=saved`)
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
