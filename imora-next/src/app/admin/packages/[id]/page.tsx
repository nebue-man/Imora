import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { savePackage } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { isServiceSlug, type SubService } from '@/lib/services'
import { formatLKR } from '@/lib/services/pricing'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm, FieldError } from '@/components/admin/ActionForm'
import { ImageField } from '@/components/admin/ImageField'
import { Checkbox, PriceField, TextArea, TextField } from '@/components/admin/fields'

export default async function PackageAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ service?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const c = await loadCatalog()
  const existing = id === 'new' ? null : c.packages.find((p) => p.id === id)
  if (id !== 'new' && !existing) notFound()
  const serviceSlug = existing?.service ?? (await searchParams).service ?? ''
  if (!isServiceSlug(serviceSlug)) notFound()
  const service = c.services.find((s) => s.slug === serviceSlug)!
  const qty = new Map(existing?.items.map((i) => [i.subServiceId, i.quantity]))

  const own = c.subServices.filter((s) => s.service === serviceSlug)
  const others = c.services
    .filter((s) => s.slug !== serviceSlug)
    .map((s) => ({ service: s, subs: c.subServices.filter((x) => x.service === s.slug) }))
    .filter((g) => g.subs.length > 0)

  const row = (s: SubService) => (
    <li key={s.id} className="ad-pick">
      <label className="ad-check">
        <input type="checkbox" name="item" value={s.id} defaultChecked={qty.has(s.id)} />
        <span>
          {s.name} <span className="ad-hint">{formatLKR(s.price)}{s.visible ? '' : ' · hidden'}</span>
        </span>
      </label>
      <label className="ad-qty">
        <span className="ad-hint">Qty</span>
        <input type="number" name={`qty-${s.id}`} min={1} step={1} defaultValue={qty.get(s.id) ?? 1} inputMode="numeric" />
      </label>
    </li>
  )

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href={`/admin/services/${serviceSlug}`} className="ad-back">← {service.name}</Link></p>
        <h1>{existing ? existing.name : `New ${service.name} package`}</h1>
        <ActionForm action={savePackage.bind(null, existing?.id ?? null)}>
          <input type="hidden" name="service" value={serviceSlug} />
          <TextField name="name" label="Name" defaultValue={existing?.name} hint={`Shown as “${existing?.name ?? 'Name'} ${service.name} package”.`} />
          <TextArea name="description" label="Description" rows={3} defaultValue={existing?.description} />

          <fieldset className="ad-field">
            <legend className="ad-label">What’s in it</legend>
            <ul className="ad-picks">{own.map(row)}</ul>
            {others.map((g) => {
              const anyTicked = g.subs.some((s) => qty.has(s.id))
              return (
                <details key={g.service.slug} open={anyTicked}>
                  <summary>From {g.service.name}</summary>
                  <ul className="ad-picks">{g.subs.map(row)}</ul>
                </details>
              )
            })}
            <FieldError name="items" />
          </fieldset>

          <TextArea name="inclusions" label="Extras that come with the package" rows={3} defaultValue={existing?.inclusions.join('\n')} hint="One per line, e.g. “Priority editing”." />
          <PriceField defaultValue={existing?.price} hint="For you only: visitors don’t see it. Whole rupees, e.g. 25,000." />
          <ImageField name="image" label="Photo (optional)" initial={existing?.image} removable />
          <Checkbox name="visible" label="Visible on the site" defaultChecked={existing?.visible ?? true} />
        </ActionForm>
      </main>
    </>
  )
}
