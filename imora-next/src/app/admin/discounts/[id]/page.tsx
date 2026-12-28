import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { saveDiscount } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm, FieldError } from '@/components/admin/ActionForm'
import { Checkbox, TextField } from '@/components/admin/fields'
import { DiscountTargetField } from '@/components/admin/DiscountTargetField'

export default async function DiscountAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin()
  const { id } = await params
  const c = await loadCatalog()
  const existing = id === 'new' ? null : c.discounts.find((d) => d.id === id)
  if (id !== 'new' && !existing) notFound()
  const serviceName = (slug: string) => c.services.find((s) => s.slug === slug)?.name ?? slug

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href="/admin/discounts" className="ad-back">← Discounts</Link></p>
        <h1>{existing ? existing.name : 'New discount'}</h1>
        <ActionForm action={saveDiscount.bind(null, existing?.id ?? null)}>
          <TextField name="name" label="Name" defaultValue={existing?.name} hint="Visitors see this, e.g. “Early-bird”." />
          <fieldset className="ad-field">
            <legend className="ad-label">Discount</legend>
            <div className="ad-segment">
              <label className="ad-check"><input type="radio" name="kind" value="percent" defaultChecked={(existing?.kind ?? 'percent') === 'percent'} /><span>Percentage off</span></label>
              <label className="ad-check"><input type="radio" name="kind" value="amount" defaultChecked={existing?.kind === 'amount'} /><span>Fixed amount off (LKR)</span></label>
            </div>
            <input name="value" inputMode="numeric" defaultValue={existing ? (existing.kind === 'amount' ? existing.value.toLocaleString('en-US') : existing.value) : ''} aria-label="How much off" />
            <span className="ad-hint">A percentage from 1 to 100, or whole rupees.</span>
            <FieldError name="value" />
            <FieldError name="kind" />
          </fieldset>
          <DiscountTargetField
            initial={existing?.target}
            services={c.services.map((s) => ({ slug: s.slug, name: s.name }))}
            subServices={c.subServices.map((s) => ({ id: s.id, label: s.name, group: serviceName(s.service) }))}
            packages={c.packages.map((p) => ({ id: p.id, label: p.name, group: serviceName(p.service) }))}
            spaces={c.spaces.map((s) => ({ slug: s.slug, name: s.name }))}
            studioPackages={c.spaces.flatMap((s) => c.studioPackages.filter((p) => p.space === s.slug).map((p) => ({ id: p.id, label: p.name, group: s.name })))}
          />
          <div className="ad-row">
            <TextField name="startsOn" label="Starts (optional)" type="date" defaultValue={existing?.startsOn} />
            <TextField name="endsOn" label="Ends (optional)" type="date" defaultValue={existing?.endsOn} hint="Last day it applies." />
          </div>
          <Checkbox name="visible" label="Visible on the site" defaultChecked={existing?.visible ?? true} />
        </ActionForm>
      </main>
    </>
  )
}
