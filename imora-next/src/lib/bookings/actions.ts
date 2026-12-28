'use server'
// The Shop owner's Booking actions in /admin. Server actions are
// public endpoints, so each one checks the Admin login itself.
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { getMember } from '@/lib/members/db'
import { applyRewardToBooking, removeReward } from '@/lib/points/ledger'
import { attachMember, cancelBookingById, createBooking, detachMember, keepOpen, markBookingDone } from './db'
import type { ChangeResult } from './rules'
import { confirmBooking } from './slots'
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

export async function confirmAction(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  return afterChange(id, await confirmBooking(id))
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
