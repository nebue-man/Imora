import { NextResponse } from 'next/server'
import { currentMember } from '@/lib/members/session'
import { pointsOf } from '@/lib/points/ledger'
import { rewardLevels } from '@/lib/rewards/db'
import type { MemberPoints } from '@/lib/rewards/rules'

// What the Basket's "Use your Points" section shows. Only ever the signed-in Member's own Points.
export const dynamic = 'force-dynamic'

export async function GET() {
  const member = await currentMember()
  let body: MemberPoints = { signedIn: false }
  if (member?.emailVerified) {
    const [{ available, held }, levels] = await Promise.all([pointsOf(member.id), rewardLevels()])
    body = { signedIn: true, available, held, levels }
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
