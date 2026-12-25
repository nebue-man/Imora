import 'server-only'
import { asc } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import type { RewardLevel } from './rules.ts'

/** The Rewards on offer, smallest first. Using one is in points/ledger.ts. */
export async function rewardLevels(): Promise<RewardLevel[]> {
  return db().select().from(t.rewardLevels).orderBy(asc(t.rewardLevels.points))
}
