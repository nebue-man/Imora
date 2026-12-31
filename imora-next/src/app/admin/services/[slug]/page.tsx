import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hiddenByDeleting } from '@/lib/admin/catalog'
import { requireAdmin } from '@/lib/admin/session'
import { saveService } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { isServiceSlug } from '@/lib/services'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { ImageField } from '@/components/admin/ImageField'
import { TextArea } from '@/components/admin/fields'
import { RowActions } from '@/components/admin/RowActions'

export default async function ServiceAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ saved?: string }>
}) {
  const admin = await requireAdmin()
  const { slug } = await params
  const { saved } = await searchParams
  if (!isServiceSlug(slug)) notFound()
  const c = await loadCatalog()
  const service = c.services.find((s) => s.slug === slug)
  if (!service) notFound()
  const packages = c.packages.filter((p) => p.service === slug)
  const subServices = c.subServices.filter((s) => s.service === slug)

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin" className="ad-back">← Services &amp; Spaces</Link></p>
        <h1>{service.name}</h1>
        {saved && <p className="ad-note" role="status">Saved. It’s live on the site now.</p>}
        <p><a href={`/photography/${slug}`} target="_blank" rel="noopener" className="ad-link">Open the {service.name} page ↗</a></p>

        <section className="ad-section">
          <div className="ad-section-head">
            <h2>Packages</h2>
            <Link href={`/admin/packages/new?service=${slug}`} className="ad-btn ad-btn-primary">+ Add package</Link>
          </div>
          {packages.length === 0 ? <p className="ad-hint">No packages yet.</p> : (
            <ul className="ad-list">
              {packages.map((p) => (
                <li key={p.id} className={p.visible ? '' : 'is-hidden'}>
                  <Link href={`/admin/packages/${p.id}`} className="ad-item">
                    <strong>{p.name}</strong>
                    <span>{formatLKR(p.price)} · {p.items.length} item{p.items.length === 1 ? '' : 's'}</span>
                  </Link>
                  <RowActions kind="package" id={p.id} name={p.name} visible={p.visible} hides={hiddenByDeleting(c, 'package', p.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-section">
          <div className="ad-section-head">
            <h2>Sub-services</h2>
            <Link href={`/admin/sub-services/new?service=${slug}`} className="ad-btn ad-btn-primary">+ Add sub-service</Link>
          </div>
          {subServices.length === 0 ? <p className="ad-hint">No sub-services yet.</p> : (
            <ul className="ad-list">
              {subServices.map((s) => (
                <li key={s.id} className={s.visible ? '' : 'is-hidden'}>
                  <Link href={`/admin/sub-services/${s.id}`} className="ad-item">
                    <strong>{s.name}</strong>
                    <span>{formatLKR(s.price)}{s.repeatable ? ' · can add more than one' : ''}</span>
                  </Link>
                  <RowActions kind="subService" id={s.id} name={s.name} visible={s.visible} hides={hiddenByDeleting(c, 'subService', s.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-section">
          <h2>Service page and card</h2>
          <ActionForm action={saveService.bind(null, slug)}>
            <TextArea name="summary" label="Card summary" rows={2} defaultValue={service.summary} hint="One short line, up to about 40 letters. Shown on the services card on /photography." />
            <TextArea name="description" label="Page description" rows={5} defaultValue={service.description} />
            <ImageField name="coverImage" label="Cover photo" initial={service.coverImage} />
          </ActionForm>
        </section>
      </main>
    </>
  )
}
