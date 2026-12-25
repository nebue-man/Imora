'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteItem, setVisible } from '@/lib/admin/actions'
import type { ItemKind } from '@/lib/admin/catalog'

interface Props {
  kind: ItemKind
  id: string
  name: string
  visible: boolean
  /** Discounts that deleting this hides, for the question. */
  hides?: string[]
}

function hidesWarning(hides: string[]): string {
  if (!hides.length) return ''
  const names = hides.map((n) => `“${n}”`).join(', ')
  if (hides.length === 1) return ` The discount ${names} only applies to this, so it will be hidden too.`
  return ` The discounts ${names} only apply to this, so they will be hidden too.`
}

/** Visible/Hidden switch and Delete (asks first; there's no undo) for one row. */
export function RowActions({ kind, id, name, visible, hides = [] }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState('')

  const toggle = () =>
    start(async () => {
      const result = await setVisible(kind, id, !visible)
      setMessage(result.message ?? '')
      if (!result.message) router.refresh()
    })

  const remove = () => {
    if (!window.confirm(`Delete “${name}”? This can’t be undone.${hidesWarning(hides)}`)) return
    start(async () => {
      const result = await deleteItem(kind, id)
      setMessage(result.message ?? '')
      if (!result.message) router.refresh()
    })
  }

  return (
    <div className="ad-row-actions">
      <button
        type="button"
        role="switch"
        aria-checked={visible}
        className={`ad-switch${visible ? ' is-on' : ''}`}
        onClick={toggle}
        disabled={pending}
      >
        {visible ? 'Visible' : 'Hidden'}
      </button>
      <button type="button" className="ad-btn ad-btn-danger" onClick={remove} disabled={pending}>Delete</button>
      {message && <p className="ad-alert" role="alert">{message}</p>}
    </div>
  )
}
