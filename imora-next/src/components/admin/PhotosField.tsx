'use client'
import { useState } from 'react'
import { FieldError } from './ActionForm'
import { PHOTO_TYPES, uploadPhoto } from './upload'

/** Several photos in order, the first being the cover. The form keeps their links. */
export function PhotosField({ name, label, initial }: { name: string; label: string; initial: string[] }) {
  const [urls, setUrls] = useState(initial)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const files = [...(input.files ?? [])]
    if (!files.length) return
    setUploading(true)
    setError('')
    try {
      for (const file of files) {
        const url = await uploadPhoto(file)
        setUrls((now) => [...now, url])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Try again.')
    } finally {
      input.value = ''
      setUploading(false)
    }
  }

  return (
    <fieldset className="ad-field">
      <legend className="ad-label">{label}</legend>
      {/* Tells the server a photo is still on its way, so a save can't leave it out. */}
      {uploading && <input type="hidden" name="uploading" value="1" />}
      {urls.length === 0 && <p className="ad-hint">No photos yet.</p>}
      <ul className="ad-photos">
        {urls.map((url, i) => (
          <li key={url}>
            <input type="hidden" name={name} value={url} />
            {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of any uploaded URL */}
            <img className="ad-preview" src={url} alt={`Photo ${i + 1}`} />
            <div className="ad-row-actions">
              {i === 0 ? <em className="ad-badge">Cover</em> : (
                <button type="button" className="ad-btn ad-btn-quiet" aria-label={`Make photo ${i + 1} the cover`} onClick={() => setUrls((now) => [url, ...now.filter((u) => u !== url)])}>Make cover</button>
              )}
              <button type="button" className="ad-btn ad-btn-quiet" aria-label={`Remove photo ${i + 1}`} onClick={() => setUrls((now) => now.filter((u) => u !== url))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="ad-row">
        <label className="ad-btn">
          {uploading ? 'Uploading…' : 'Add photos'}
          <input type="file" accept={PHOTO_TYPES} multiple onChange={onPick} hidden disabled={uploading} />
        </label>
      </div>
      <span className="ad-hint">The cover shows on the studio page and at the top of the Space page. The others show further down.</span>
      {error && <span className="ad-error">Upload failed: {error}</span>}
      <FieldError name={name} />
    </fieldset>
  )
}
