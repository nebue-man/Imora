'use client'
import { useState } from 'react'
import { upload } from '@vercel/blob/client'
import { FieldError } from './ActionForm'

/** Pick a photo; it uploads straight to Vercel Blob and the form keeps its link. */
export function ImageField({ name, label, initial, removable = false }: {
  name: string; label: string; initial?: string | null
  /** Optional photos can be removed; required ones can only be replaced. */
  removable?: boolean
}) {
  const [url, setUrl] = useState(initial ?? '')
  const [status, setStatus] = useState<'idle' | 'uploading' | 'error'>('idle')
  const [error, setError] = useState('')

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setStatus('uploading')
    setError('')
    try {
      const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')
      const blob = await upload(`imora/${safeName}`, file, { access: 'public', handleUploadUrl: '/api/admin/upload' })
      setUrl(blob.url)
      setStatus('idle')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <div className="ad-field">
      <span className="ad-label">{label}</span>
      <input type="hidden" name={name} value={url} />
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin preview of any uploaded URL
        <img className="ad-preview" src={url} alt="" />
      ) : (
        <p className="ad-hint">No photo yet.</p>
      )}
      <div className="ad-row">
        <label className="ad-btn">
          {status === 'uploading' ? 'Uploading…' : url ? 'Replace photo' : 'Upload photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={onPick} hidden disabled={status === 'uploading'} />
        </label>
        {url && removable && (
          <button type="button" className="ad-btn ad-btn-quiet" onClick={() => setUrl('')}>Remove photo</button>
        )}
      </div>
      {status === 'error' && <span className="ad-error">Upload failed: {error}</span>}
      <FieldError name={name} />
    </div>
  )
}
