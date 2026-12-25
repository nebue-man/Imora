'use server'
// The Shop owner's Reward levels in /admin. Server actions are public
// endpoints, so each one checks the Admin login itself.
import { eq } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/session'
import { parseRewardLevel } from '@/lib/admin/validate'
import { db, isUniqueViolation } from '@/lib/db/client'
import { rewardLevels } from '@/lib/db/schema'

export async function saveRewardLevel(id: number | null, _prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = parseRewardLevel(Object.fromEntries(fd))
  if (!parsed.ok) return { errors: parsed.errors }
  try {
    if (id) {
      const rows = await db().update(rewardLevels).set(parsed.value).where(eq(rewardLevels.id, id)).returning({ id: rewardLevels.id })
      if (!rows.length) return { error: 'This Reward was deleted in the meantime. Reload the page.' }
    } else {
      await db().insert(rewardLevels).values(parsed.value)
    }
  } catch (e) {
    if (isUniqueViolation(e)) return { errors: { points: 'Another Reward already uses that number of Points.' } }
    throw e
  }
  redirect('/admin/rewards?saved=1')
}

export async function deleteRewardLevel(id: number, _prev: FormState, _fd: FormData): Promise<FormState> {
  await requireAdmin()
  await db().delete(rewardLevels).where(eq(rewardLevels.id, id))
  redirect('/admin/rewards?deleted=1')
}
