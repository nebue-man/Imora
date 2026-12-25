import { NextResponse } from 'next/server'
import { closeStaleBookings } from '@/lib/bookings/db'
import { currentMember } from '@/lib/members/session'
import { pointsStanding, rewardLevels } from '@/lib/rewards/db'
import type { MemberPoints } from '@/lib/rewards/rules'

// What the Basket's "Use your Points" section shows. Only ever the signed-in Member's own Points.
export const dynamic = 'force-dynamic'

export async function GET() {
  const member = await currentMember()
  let body: MemberPoints = { signedIn: false }
  if (member?.emailVerified) {
    // Frees Points held by Bookings that are due to close themselves.
    await closeStaleBookings()
    const [standing, levels] = await Promise.all([pointsStanding(member.id), rewardLevels()])
    body = { signedIn: true, ...standing, levels }
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
