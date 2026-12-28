import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { loadCatalog } from '@/lib/services/repo'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'

export default async function AdminHome() {
  const admin = await requireAdmin()
  const c = await loadCatalog()
  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <h1>Services</h1>
        <p className="ad-hint">Pick a service to edit its page, packages and sub-services. Changes go live as soon as you save.</p>
        <ul className="ad-cards">
          {c.services.map((s) => {
            const subs = c.subServices.filter((x) => x.service === s.slug)
            const pkgs = c.packages.filter((x) => x.service === s.slug)
            return (
              <li key={s.slug}>
                <Link href={`/admin/services/${s.slug}`} className="ad-card">
                  <strong>{s.name}</strong>
                  <span>{pkgs.length} package{pkgs.length === 1 ? '' : 's'} · {subs.length} sub-service{subs.length === 1 ? '' : 's'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <h2>Spaces</h2>
        <p className="ad-hint">Pick a Space to edit its page, photos, hourly price and studio packages.</p>
        <ul className="ad-cards">
          {c.spaces.map((s) => {
            const pkgs = c.studioPackages.filter((x) => x.space === s.slug)
            return (
              <li key={s.slug}>
                <Link href={`/admin/spaces/${s.slug}`} className="ad-card">
                  <strong>{s.name}</strong>
                  <span>{formatLKR(s.hourlyPrice)} per hour · {pkgs.length} studio package{pkgs.length === 1 ? '' : 's'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <p><Link href="/admin/discounts" className="ad-btn">Manage discounts →</Link></p>
      </main>
    </>
  )
}
