'use client'
import { useState } from 'react'
import type { DiscountTarget, ServiceSlug } from '@/lib/services/types'
import { FieldError } from './ActionForm'

type Option = { id: string; label: string; group: string }

/** "Applies to": everything, a whole service, chosen sub-services, or chosen packages. */
export function DiscountTargetField({ initial, services, subServices, packages }: {
  initial?: DiscountTarget
  services: { slug: ServiceSlug; name: string }[]
  subServices: Option[]
  packages: Option[]
}) {
  const [type, setType] = useState<DiscountTarget['type']>(initial?.type ?? 'service')
  const picked = new Set(initial && 'ids' in initial ? initial.ids : [])

  const picker = (kind: 'subServices' | 'packages', options: Option[]) => (
    <div hidden={type !== kind}>
      {[...new Set(options.map((o) => o.group))].map((group) => (
        <fieldset key={group} className="ad-subgroup">
          <legend className="ad-hint">{group}</legend>
          {options.filter((o) => o.group === group).map((o) => (
            <label key={o.id} className="ad-check">
              <input type="checkbox" name={`targetIds-${kind}`} value={o.id} defaultChecked={initial?.type === kind && picked.has(o.id)} />
              <span>{o.label}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  )

  return (
    <fieldset className="ad-field">
      <legend className="ad-label">Applies to</legend>
      <div className="ad-segment">
        {([['everything', 'Everything'], ['service', 'A whole service'], ['subServices', 'Some sub-services'], ['packages', 'Some packages']] as const).map(([v, label]) => (
          <label key={v} className="ad-check">
            <input type="radio" name="targetType" value={v} checked={type === v} onChange={() => setType(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div hidden={type !== 'everything'}>
        <span className="ad-hint">A sale on every service. A fixed amount comes off each item, not off the whole basket.</span>
      </div>
      <div hidden={type !== 'service'}>
        <select name="targetService" defaultValue={initial?.type === 'service' ? initial.service : services[0]?.slug}>
          {services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
        <span className="ad-hint">Covers its sub-services and packages.</span>
      </div>
      {picker('subServices', subServices)}
      {picker('packages', packages)}
      <FieldError name="target" />
    </fieldset>
  )
}
