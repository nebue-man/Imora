import { NextResponse, type NextRequest } from 'next/server'
import { receiveBasket } from '@/lib/bookings/receive'
import { allowAttempt, clientIp } from '@/lib/members/limit'
import { currentMember } from '@/lib/members/session'

// The Basket posts here as "Send booking on WhatsApp" opens WhatsApp, so the
// Booking is on record (Requested) with the reference that is in the message.
// With a Space in it, it posts before WhatsApp opens: its Slots are held first.
// What becomes of it is decided in lib/bookings/receive.ts.

export const dynamic = 'force-dynamic'

const STATUS = { held: 200, apart: 200, saved: 204, invalid: 400, taken: 409, tooMany: 409, prices: 409, reward: 409, confirmed: 409, details: 422 } as const

const emptyResponse = (status: number) => new NextResponse(null, { status })

/** The Origin header names this site. A missing or unreadable one ("null") doesn't. */
function fromThisSite(req: NextRequest): boolean {
  try {
    return new URL(req.headers.get('origin') ?? '').host === req.headers.get('host')
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  // Only the site itself: a page elsewhere can't post Bookings in a visitor's name.
  if (!fromThisSite(req)) return emptyResponse(403)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return emptyResponse(415)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return emptyResponse(400)
  }
  if (!(await allowAttempt(`booking:ip:${await clientIp()}`, 20, 60 * 60))) return emptyResponse(429)

  // A signed-in Member's Booking is theirs once their email is confirmed.
  const signedIn = await currentMember().catch(() => null)
  const answer = await receiveBasket(body, signedIn?.emailVerified ? signedIn : null)
  const status = STATUS[answer.kind]
  return status === 204 || status === 400 ? emptyResponse(status) : NextResponse.json(answer, { status })
}
