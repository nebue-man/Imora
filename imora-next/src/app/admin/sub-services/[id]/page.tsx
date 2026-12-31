import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { saveSubService } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { isServiceSlug } from '@/lib/services'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { Checkbox, PriceField, TextArea, TextField } from '@/components/admin/fields'

export default async function SubServiceAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ service?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const c = await loadCatalog()
  const existing = id === 'new' ? null : c.subServices.find((s) => s.id === id)
  if (id !== 'new' && !existing) notFound()
  const serviceSlug = existing?.service ?? (await searchParams).service ?? ''
  if (!isServiceSlug(serviceSlug)) notFound()
  const service = c.services.find((s) => s.slug === serviceSlug)!

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href={`/admin/services/${serviceSlug}`} className="ad-back">← {service.name}</Link></p>
        <h1>{existing ? existing.name : `New ${service.name} sub-service`}</h1>
        <ActionForm action={saveSubService.bind(null, existing?.id ?? null)}>
          <input type="hidden" name="service" value={serviceSlug} />
          <TextField name="name" label="Name" defaultValue={existing?.name} />
          <TextArea name="description" label="Description" rows={3} defaultValue={existing?.description} />
          <TextArea name="inclusions" label="What’s included" rows={4} defaultValue={existing?.inclusions.join('\n')} hint="One per line." />
          <PriceField defaultValue={existing?.price} hint="For you only: visitors don’t see it. Whole rupees, e.g. 25,000." />
          <Checkbox name="repeatable" label="Can be added more than once" defaultChecked={existing?.repeatable} hint="Shows − / + buttons, e.g. extra hours or albums." />
          <Checkbox name="visible" label="Visible on the site" defaultChecked={existing?.visible ?? true} />
        </ActionForm>
      </main>
    </>
  )
}
