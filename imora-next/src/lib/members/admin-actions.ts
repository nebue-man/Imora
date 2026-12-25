'use server'
// What the Shop owner does to a Member in /admin. Server actions are public
// endpoints, so each one checks the Admin login itself. A Member's own actions
// are in actions.ts, behind their own sign-in (ADR 0002).
import { revalidatePath } from 'next/cache'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { parseAdjustment } from '@/lib/points/adjustment'
import { adjustPoints, pointsOf } from '@/lib/points/ledger'
import { pointsText } from '@/lib/rewards/rules'
import { changeMemberPhone, getMember } from './db'
import { normalizePhone } from './phone'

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
  const phone = normalizePhone(String(fd.get('phone') ?? ''))
  if (!phone) return { errors: { phone: 'Enter a phone number like 077 123 4567.' } }
  const r = await changeMemberPhone(memberId, phone)
  revalidatePath(`/admin/members/${memberId}`)
  return r.ok ? { message: r.message } : { errors: { phone: r.error } }
}
