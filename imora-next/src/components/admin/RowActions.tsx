'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteItem, setVisible, type ItemKind } from '@/lib/admin/actions'

/** Visible/Hidden switch and Delete (asks first; there's no undo) for one row. */
export function RowActions({ kind, id, name, visible }: { kind: ItemKind; id: string; name: string; visible: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState('')

  const toggle = () =>
    start(async () => {
      await setVisible(kind, id, !visible)
      router.refresh()
    })

  const remove = () => {
    if (!window.confirm(`Delete “${name}”? This can’t be undone.`)) return
    start(async () => {
      const result = await deleteItem(kind, id)
      if (result.message) setMessage(result.message)
      else router.refresh()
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
