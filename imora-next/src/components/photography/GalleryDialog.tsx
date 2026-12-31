'use client'
import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  desc: string
  /** What the gallery holds, for its spoken labels. */
  noun: 'photo' | 'film'
  index: number
  count: number
  onMove: (by: number) => void
  onClose: () => void
  /** Off for films: a finger on the picture may be dragging the player's own time bar. */
  swipe?: boolean
  children: ReactNode
}

/** The full-screen viewer behind the photo and film galleries. Opens when it is rendered. */
export default function GalleryDialog({ title, desc, noun, index, count, onMove, onClose, swipe = false, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const swipeFrom = useRef<number | null>(null)
  const many = count > 1

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    // React's own wheel listener is passive, so it can't stop the page scrolling.
    const stopWheel = (e: WheelEvent) => { if (!e.ctrlKey) e.preventDefault() }
    dialog.addEventListener('wheel', stopWheel, { passive: false })
    return () => dialog.removeEventListener('wheel', stopWheel)
  }, [])

  // Closing through the dialog (not by unmounting) gives focus back to the button that opened it.
  const close = () => dialogRef.current?.close()

  return (
    <dialog
      className="gallery"
      ref={dialogRef}
      aria-label={`${title}, ${noun}s`}
      data-lenis-prevent
      onClose={onClose}
      onKeyDown={(e) => {
        // These would scroll the page behind the gallery.
        if (e.key === 'PageUp' || e.key === 'PageDown') return e.preventDefault()
        // A focused film uses the other keys itself: arrows for time and volume, Home and End.
        if (e.target instanceof HTMLVideoElement) return
        if (many && e.key === 'ArrowRight') onMove(1)
        else if (many && e.key === 'ArrowLeft') onMove(-1)
        else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) e.preventDefault()
      }}
    >
      <div className="gallery-in">
        <div className="gallery-head">
          <h2>{title}</h2>
          <button type="button" className="gallery-btn" onClick={close} aria-label="Close gallery">×</button>
        </div>
        <div
          className="gallery-stage"
          onPointerDown={(e) => { swipeFrom.current = swipe && e.isPrimary && e.pointerType !== 'mouse' ? e.clientX : null }}
          onPointerCancel={() => { swipeFrom.current = null }}
          onPointerUp={(e) => {
            if (swipeFrom.current === null || !e.isPrimary) return
            const dx = e.clientX - swipeFrom.current
            swipeFrom.current = null
            if (many && Math.abs(dx) > 50) onMove(dx < 0 ? 1 : -1)
          }}
        >
          {children}
        </div>
        <div className="gallery-foot">
          <p>{desc}</p>
          {many && (
            <div className="gallery-nav">
              <button type="button" className="gallery-btn" onClick={() => onMove(-1)} aria-label={`Previous ${noun}`}>&larr;</button>
              <span aria-live="polite">{index + 1} of {count}</span>
              <button type="button" className="gallery-btn" onClick={() => onMove(1)} aria-label={`Next ${noun}`}>&rarr;</button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
