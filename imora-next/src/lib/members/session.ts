import 'server-only'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from './auth'

export type Member = { id: string; name: string; email: string; phone: string; offers: boolean; emailVerified: boolean }

/** The signed-in Member, or null. */
export async function currentMember(): Promise<Member | null> {
  const session = await auth().api.getSession({ headers: await headers() })
  if (!session) return null
  const u = session.user as typeof session.user & { phone: string; offers: boolean }
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, offers: u.offers, emailVerified: u.emailVerified }
}

/** For Member-only pages and actions: the Member, or a redirect to sign in. */
export async function requireMember(): Promise<Member> {
  const member = await currentMember()
  if (!member) redirect('/sign-in')
  return member
}
