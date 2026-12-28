import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/session'
import { saveStudioPackage } from '@/lib/admin/actions'
import { loadCatalog } from '@/lib/services/repo'
import { studioHours } from '@/lib/calendar/db'
import { longestHire } from '@/lib/calendar/rules'
import { MIN_HOURS } from '@/lib/spaces/types'
import { AdminBar } from '@/components/admin/AdminBar'
import { ActionForm } from '@/components/admin/ActionForm'
import { Checkbox, PriceField, TextArea, TextField } from '@/components/admin/fields'

export default async function StudioPackageAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ space?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const [c, studio] = await Promise.all([loadCatalog(), studioHours()])
  const existing = id === 'new' ? null : c.studioPackages.find((p) => p.id === id)
  if (id !== 'new' && !existing) notFound()
  const slug = existing?.space ?? (await searchParams).space
  const space = c.spaces.find((s) => s.slug === slug)
  if (!space) notFound()

  return (
    <>
      <AdminBar email={admin.email} />
      <main className="ad-main">
        <p><Link href={`/admin/spaces/${space.slug}`} className="ad-back">← {space.name}</Link></p>
        <h1>{existing ? existing.name : `New ${space.name} studio package`}</h1>
        <ActionForm action={saveStudioPackage.bind(null, existing?.id ?? null)}>
          <input type="hidden" name="space" value={space.slug} />
          <TextField name="name" label="Name" defaultValue={existing?.name} hint="E.g. “Half day”." />
          <TextField name="hours" label="Hours" inputMode="numeric" defaultValue={existing?.hours} hint={`Whole hours, from ${MIN_HOURS} to ${longestHire(studio)}, the length of an opening day.`} />
          <TextArea name="inclusions" label="What it adds" rows={4} defaultValue={existing?.inclusions.join('\n')} hint="One per line, on top of what comes with every hire." />
          <PriceField defaultValue={existing?.price} />
          <Checkbox name="visible" label="Visible on the site" defaultChecked={existing?.visible ?? true} />
        </ActionForm>
      </main>
    </>
  )
}
