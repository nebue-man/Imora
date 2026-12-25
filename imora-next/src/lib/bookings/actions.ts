'use server'
// The Shop owner's Booking and Member actions in /admin. Server actions are
// public endpoints, so each one checks the Admin login itself.
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { normalizePhone } from '@/lib/members/phone'
import { parseAdjustment } from '@/lib/points/adjustment'
import { adjustPoints, applyRewardToBooking, pointsOf, removeReward } from '@/lib/points/ledger'
import { pointsText } from '@/lib/rewards/rules'
import {
  attachMember, cancelBookingById, changeMemberPhone, createBooking, detachMember, getMember, keepOpen, markBookingDone,
} from './db'
import type { ChangeResult } from './rules'
import { parseHandBooking } from './validate'

const field = (fd: FormData) => (name: string) => {
  const v = fd.get(name)
  return typeof v === 'string' ? v : ''
}
/** On success, back to the Booking with a note (its forms change with its state); on failure, the error in place. */
function afterChange(id: number, r: ChangeResult): FormState {
  if (!r.ok) return { error: r.error }
  revalidatePath('/admin/bookings')
  redirect(`/admin/bookings/${id}?note=${encodeURIComponent(r.message)}`)
}

export async function addBookingByHand(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = parseHandBooking(Object.fromEntries(fd))
  if (!parsed.ok) return { errors: parsed.errors }
  const memberId = field(fd)('memberId')
  const member = memberId ? await getMember(memberId) : null
  if (memberId && !member) return { error: 'That Member no longer exists.' }
  const created = await createBooking({
    source: 'admin',
    ...parsed.value,
    memberId: member?.id ?? null,
    phone: parsed.value.phone ?? member?.phone ?? null,
    customerName: parsed.value.customerName || member?.name || '',
  })
  redirect(`/admin/bookings/${created!.id}?saved=1`)
}

export async function markDoneAction(id: number, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await markBookingDone(id, field(fd)('points'), field(fd)('senderConfirmed') === 'on'))
}

export async function cancelAction(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await cancelBookingById(id))
}

export async function attachAction(id: number, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const memberId = field(fd)('memberId')
  if (!memberId) return { error: 'Pick a Member first.' }
  return afterChange(id, await attachMember(id, memberId))
}

export async function addRewardAction(id: number, levelId: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await applyRewardToBooking(id, levelId))
}

export async function removeRewardAction(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await removeReward(id))
}

export async function keepOpenAction(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await keepOpen(id))
}

export async function detachAction(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await detachMember(id))
}

export async function adjustPointsAction(memberId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  if (!(await getMember(memberId))) return { error: 'That Member no longer exists.' }
  const parsed = parseAdjustment(Object.fromEntries(fd), (await pointsOf(memberId)).available)
  if (!parsed.ok) return { errors: parsed.errors }
  if (!(await adjustPoints(memberId, parsed.value.points, parsed.value.note))) {
    return { errors: { points: 'Their balance changed a moment ago. Reload the page and try again.' } }
  }
  revalidatePath(`/admin/members/${memberId}`)
  return { message: `${parsed.value.points > 0 ? 'Added' : 'Removed'} ${pointsText(Math.abs(parsed.value.points))}.` }
}

export async function changePhoneAction(memberId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const phone = normalizePhone(field(fd)('phone'))
  if (!phone) return { errors: { phone: 'Enter a phone number like 077 123 4567.' } }
  const r = await changeMemberPhone(memberId, phone)
  revalidatePath(`/admin/members/${memberId}`)
  return r.ok ? { message: r.message } : { errors: { phone: r.error } }
}
