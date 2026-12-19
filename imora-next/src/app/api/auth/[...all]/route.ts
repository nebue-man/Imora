// Better Auth's endpoints for Members: the links in confirm-email and
// reset-password emails land here, as do sign-in calls. See src/lib/members/auth.ts.
import { auth } from '@/lib/members/auth'

export const GET = (req: Request) => auth().handler(req)
export const POST = (req: Request) => auth().handler(req)
