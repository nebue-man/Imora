'use client'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'

export type Project = {
  title: string
  /** How the title is set, to suit the pictures: a .work-* style in globals.css. */
  look: 'romance' | 'water' | 'city' | 'stage'
  desc: string
  /** The first photo is the one on the Selected work card. */
  photos: { src: string; alt: string }[]
}

/** A project's name in its own lettering. */
export function ProjectTitle({ title, look }: Pick<Project, 'title' | 'look'>) {
  return <span className={`work-title work-${look}`} data-title={title}>{title}</span>
}

/** Keys that would scroll the page behind the gallery. */
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']

/** One project's photos, full screen. Opens when it is rendered. */
export default function ProjectGallery({ project, onClose }: { project: Project; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const swipeFrom = useRef<number | null>(null)
  const [index, setIndex] = useState(0)
  const { photos } = project
  const many = photos.length > 1
  const move = (by: number) => setIndex((i) => (i + by + photos.length) % photos.length)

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
      aria-label={`${project.title}, photos`}
      data-lenis-prevent
      onClose={onClose}
      onKeyDown={(e) => {
        if (many && e.key === 'ArrowRight') move(1)
        else if (many && e.key === 'ArrowLeft') move(-1)
        else if (SCROLL_KEYS.includes(e.key)) e.preventDefault()
      }}
    >
      <div className="gallery-in">
        <div className="gallery-head">
          <h2><ProjectTitle {...project} /></h2>
          <button type="button" className="gallery-btn" onClick={close} aria-label="Close gallery">×</button>
        </div>
        <div
          className="gallery-stage"
          onPointerDown={(e) => { swipeFrom.current = e.isPrimary && e.pointerType !== 'mouse' ? e.clientX : null }}
          onPointerCancel={() => { swipeFrom.current = null }}
          onPointerUp={(e) => {
            if (swipeFrom.current === null || !e.isPrimary) return
            const dx = e.clientX - swipeFrom.current
            swipeFrom.current = null
            if (many && Math.abs(dx) > 50) move(dx < 0 ? 1 : -1)
          }}
        >
          <Image key={photos[index].src} src={photos[index].src} alt={photos[index].alt} fill sizes="100vw" draggable={false} />
        </div>
        <div className="gallery-foot">
          <p>{project.desc}</p>
          {many && (
            <div className="gallery-nav">
              <button type="button" className="gallery-btn" onClick={() => move(-1)} aria-label="Previous photo">&larr;</button>
              <span aria-live="polite">{index + 1} of {photos.length}</span>
              <button type="button" className="gallery-btn" onClick={() => move(1)} aria-label="Next photo">&rarr;</button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
