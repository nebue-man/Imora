import { NextResponse, type NextRequest } from 'next/server'
import { isBookingRef } from '@/lib/bookings/record'
import { holdStanding } from '@/lib/bookings/slots'

// Whether a Hold still stands, for the browser that took it: the owner may have Confirmed,
// moved or Cancelled it since. Only its times: no name, number or price.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('ref') ?? ''
  if (!isBookingRef(ref)) return new NextResponse(null, { status: 400 })
  return NextResponse.json(await holdStanding(ref), { headers: { 'Cache-Control': 'no-store' } })
}
