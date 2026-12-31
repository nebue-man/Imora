'use client'
import { useState } from 'react'
import Image from 'next/image'
import GalleryDialog from './GalleryDialog'

export type Project = {
  title: string
  desc: string
  /** The first photo is the one on the Selected work card. */
  photos: { src: string; alt: string }[]
}

/** One project's photos, full screen. */
export default function ProjectGallery({ project, onClose }: { project: Project; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const { title, desc, photos } = project
  const move = (by: number) => setIndex((i) => (i + by + photos.length) % photos.length)

  return (
    <GalleryDialog title={title} desc={desc} noun="photo" index={index} count={photos.length} onMove={move} onClose={onClose} swipe>
      <Image key={photos[index].src} src={photos[index].src} alt={photos[index].alt} fill sizes="100vw" draggable={false} />
    </GalleryDialog>
  )
}
