import { NextResponse } from 'next/server'
import { currentMember } from '@/lib/members/session'
import { pointsOf } from '@/lib/points/ledger'
import { rewardLevels } from '@/lib/rewards/db'
import type { MemberSummary } from '@/lib/rewards/rules'

// What the Basket shows a Member: "Use your Points", and who a Hold would be for. Only ever the signed-in Member's own Points.
export const dynamic = 'force-dynamic'

export async function GET() {
  const member = await currentMember()
  let body: MemberSummary = { signedIn: false }
  if (member?.emailVerified) {
    const [{ available, held }, levels] = await Promise.all([pointsOf(member.id), rewardLevels()])
    body = { signedIn: true, available, held, levels, contact: { name: member.name, phone: member.phone } }
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
