import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hiddenByDeleting } from '@/lib/admin/catalog'
import { requireAdmin } from '@/lib/admin/session'
import { saveSpace } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm, FieldError } from '@/components/admin/ActionForm'
import { PhotosField } from '@/components/admin/PhotosField'
import { PriceField, TextArea } from '@/components/admin/fields'
import { RowActions } from '@/components/admin/RowActions'

export default async function SpaceAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ saved?: string }>
}) {
  const admin = await requireAdmin()
  const { slug } = await params
  const { saved } = await searchParams
  const c = await loadCatalog()
  const space = c.spaces.find((s) => s.slug === slug)
  if (!space) notFound()
  const packages = c.studioPackages.filter((p) => p.space === slug)

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin" className="ad-back">← Services &amp; Spaces</Link></p>
        <h1>{space.name}</h1>
        {saved && <p className="ad-note" role="status">Saved. It’s live on the site now.</p>}
        <p><a href={`/studio/${slug}`} target="_blank" rel="noopener" className="ad-link">Open the {space.name} page ↗</a></p>

        <section className="ad-section">
          <div className="ad-section-head">
            <h2>Studio packages</h2>
            <Link href={`/admin/studio-packages/new?space=${slug}`} className="ad-btn ad-btn-primary">+ Add studio package</Link>
          </div>
          {packages.length === 0 ? <p className="ad-hint">No studio packages yet.</p> : (
            <ul className="ad-list">
              {packages.map((p) => (
                <li key={p.id} className={p.visible ? '' : 'is-hidden'}>
                  <Link href={`/admin/studio-packages/${p.id}`} className="ad-item">
                    <strong>{p.name}</strong>
                    <span>{formatLKR(p.price)} · {p.hours} hours</span>
                  </Link>
                  <RowActions kind="studioPackage" id={p.id} name={p.name} visible={p.visible} hides={hiddenByDeleting(c, 'studioPackage', p.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ad-section">
          <h2>Hourly price and page</h2>
          <ActionForm action={saveSpace.bind(null, slug)}>
            <PriceField name="hourlyPrice" label="Price per hour (LKR, tax included)" defaultValue={space.hourlyPrice} />
            <TextArea name="inclusions" label="What comes with every hire" rows={5} defaultValue={space.inclusions.join('\n')} hint="One per line, e.g. “Wi-Fi”." />
            <TextArea name="summary" label="Short summary" rows={2} defaultValue={space.summary} hint="Shown on the studio page, /studio." />
            <TextArea name="description" label="Page description" rows={4} defaultValue={space.description} />
            <PhotosField name="photos" label="Photos" initial={space.photos} />
            <fieldset className="ad-field">
              <legend className="ad-label">Part of the cover to keep</legend>
              <div className="ad-segment">
                {([['left', 'Left'], ['center', 'Middle'], ['right', 'Right']] as const).map(([v, label]) => (
                  <label key={v} className="ad-check">
                    <input type="radio" name="coverFocus" value={v} defaultChecked={space.coverFocus === v} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <span className="ad-hint">The studio page and phones cut the sides off wide photos.</span>
              <FieldError name="coverFocus" />
            </fieldset>
          </ActionForm>
        </section>
      </main>
    </>
  )
}
