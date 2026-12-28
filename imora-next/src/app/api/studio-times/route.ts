import { NextResponse } from 'next/server'
import { studioTimes } from '@/lib/calendar/db'

// When the studio is open and which times are taken, for picking a time on a Space page
// and for offering another one in the Basket. Never who has them.
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(await studioTimes(), { headers: { 'Cache-Control': 'no-store' } })
}
