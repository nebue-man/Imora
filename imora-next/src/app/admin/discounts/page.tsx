import Link from 'next/link'
import { requireAdmin } from '@/lib/admin/session'
import { loadCatalog } from '@/lib/services/repo'
import { formatLKR, isActive } from '@/lib/services/pricing'
import { todayInColombo } from '@/lib/services/day'
import { TARGET_NOUN, type Catalog, type Discount } from '@/lib/services/types'
import { AdminBar } from '@/components/admin/AdminBar'
import { RowActions } from '@/components/admin/RowActions'
import { theSpace } from '@/lib/spaces/types'

function describe(d: Discount, c: Catalog) {
  const off = d.kind === 'percent' ? `${d.value}% off` : `${formatLKR(d.value)} off`
  const t = d.target
  const on =
    t.type === 'everything' ? 'everything'
    : t.type === 'service' ? `all of ${c.services.find((s) => s.slug === t.service)?.name ?? t.service}`
    : t.type === 'space' ? `all of ${theSpace(c.spaces.find((s) => s.slug === t.space)?.name ?? t.space)}`
    : `${t.ids.length} ${TARGET_NOUN[t.type]}${t.ids.length === 1 ? '' : 's'}`
  const when = d.startsOn && d.endsOn ? `${d.startsOn} to ${d.endsOn}` : d.startsOn ? `from ${d.startsOn}` : d.endsOn ? `until ${d.endsOn}` : 'no end date'
  return `${off} ${on} · ${when}`
}

export default async function DiscountsAdminPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const admin = await requireAdmin()
  const { saved } = await searchParams
  const c = await loadCatalog()
  const today = todayInColombo()
  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin" className="ad-back">← Services &amp; Spaces</Link></p>
        <div className="ad-section-head">
          <h1>Discounts</h1>
          <Link href="/admin/discounts/new" className="ad-btn ad-btn-primary">+ Add discount</Link>
        </div>
        {saved && <p className="ad-note" role="status">Saved. It’s live on the site now.</p>}
        <p className="ad-hint">If more than one discount fits an item, visitors get the single biggest one. Services show no prices on the site, so only discounts on studio hire (or on everything) reach visitors.</p>
        {c.discounts.length === 0 ? <p className="ad-hint">No discounts yet.</p> : (
          <ul className="ad-list">
            {c.discounts.map((d) => (
              <li key={d.id} className={d.visible ? '' : 'is-hidden'}>
                <Link href={`/admin/discounts/${d.id}`} className="ad-item">
                  <strong>{d.name} {d.visible && isActive(d, today) && <em className="ad-badge">On now</em>}</strong>
                  <span>{describe(d, c)}</span>
                </Link>
                <RowActions kind="discount" id={d.id} name={d.name} visible={d.visible} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
