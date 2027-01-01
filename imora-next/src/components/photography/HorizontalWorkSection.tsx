'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import ProjectGallery, { type Project } from './ProjectGallery'
import { WIDE } from './screens'

// The owner's own photos. The first is the card and should be landscape; the gallery
// shows them all in this order. The titles are kinds of work, named and ordered by the owner.
const works: Project[] = [
  {
    title: 'Weddings',
    desc: 'Bridal portraits in soft light, and a dance at the reception.',
    photos: [
      { src: '/photos/wedding-1.jpg', alt: 'The couple leaning over a balcony' },
      { src: '/photos/wedding-2.jpg', alt: 'The couple outside a white colonial building' },
      { src: '/photos/wedding-3.jpg', alt: 'The bride by an archway with her bouquet' },
      { src: '/photos/wedding-4.jpg', alt: 'The couple framed by an arch' },
      { src: '/photos/wedding-5.jpg', alt: 'The bride on a veranda' },
      { src: '/photos/wedding-6.jpg', alt: 'The bride holding white flowers' },
      { src: '/photos/wedding-7.jpg', alt: 'The couple in silhouette by the water' },
      { src: '/photos/wedding-8.jpg', alt: 'The couple dancing at the reception' },
    ],
  },
  {
    title: 'Pre-Shoots',
    desc: 'Couples among tall trees and still water.',
    photos: [
      { src: '/photos/lake-1.jpg', alt: 'The couple holding hands, reflected in the water' },
      { src: '/photos/lake-2.jpg', alt: 'The couple on a garden bench' },
      { src: '/photos/lake-3.jpg', alt: 'The couple walking down a path of tall trees' },
      { src: '/photos/lake-4.jpg', alt: 'The couple dancing under the trees' },
      { src: '/photos/lake-5.jpg', alt: 'The couple on a bench, looking at the hills' },
      { src: '/photos/lake-6.jpg', alt: 'The couple walking through long grass' },
      { src: '/photos/lake-7.jpg', alt: 'The couple walking on the grass' },
      { src: '/photos/lake-8.jpg', alt: 'The bench by the water under a wide sky' },
    ],
  },
  {
    title: 'Events',
    desc: 'Concerts, dance and live shows.',
    photos: [
      { src: '/photos/stage-1.jpg', alt: 'Dancers on stage in front of coloured lights' },
      { src: '/photos/stage-2.jpg', alt: 'A singer with an electric guitar' },
      { src: '/photos/stage-3.jpg', alt: 'Four dancers in gold on stage' },
      { src: '/photos/stage-4.jpg', alt: 'A singer under yellow stage lights' },
      { src: '/photos/stage-5.jpg', alt: 'A dancer in a yellow dress' },
      { src: '/photos/stage-6.jpg', alt: 'A singer in blue stage light' },
      { src: '/photos/stage-7.jpg', alt: 'A singer with both arms raised' },
    ],
  },
  {
    title: 'Fashion',
    desc: 'Styled portraits after dark, lit by the city.',
    photos: [
      { src: '/photos/city-1.jpg', alt: 'The couple by the water at night' },
      { src: '/photos/city-2.jpg', alt: 'The couple on a railing under neon lights' },
      { src: '/photos/city-3.jpg', alt: 'The couple walking hand in hand' },
      { src: '/photos/city-4.jpg', alt: 'The couple on the waterfront, in black and white' },
      { src: '/photos/city-5.jpg', alt: 'The couple leaning on an old railing' },
      { src: '/photos/city-6.jpg', alt: 'The couple dancing under strings of light' },
      { src: '/photos/city-7.jpg', alt: 'The couple on a street at night' },
    ],
  },
]

export default function HorizontalWorkSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<Project | null>(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const section = sectionRef.current
    const inner = innerRef.current
    if (!section || !inner) return
    const mm = gsap.matchMedia()
    // Narrower than this the projects are stacked, so there is nothing to slide.
    mm.add(WIDE, () => {
      // Measured again on every refresh, so it follows the size of the window.
      const distance = () => inner.scrollWidth - document.documentElement.clientWidth
      gsap.to(inner, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          pin: true,
          scrub: 1,
          start: 'top top',
          end: () => `+=${distance()}`,
          invalidateOnRefresh: true,
          // The sections below it start later because of this one, so it is measured first, also when it is set up last.
          refreshPriority: 1,
        },
      })
    })

    return () => mm.revert()
  }, [])

  return (
    <section id="work" className="hwork" ref={sectionRef}>
      <div className="hwork-inner" ref={innerRef}>
        <div className="hwork-lead">
          <h2>Selected work<br />&amp; explorations</h2>
        </div>
        {works.map((w) => (
          <div className="hwork-item" key={w.title}>
            <figure>
              <Image
                src={w.photos[0].src}
                alt={w.photos[0].alt}
                width={1200}
                height={780}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </figure>
            <h3>{w.title}</h3>
            <div className="hwork-meta">
              <p>{w.desc}</p>
              <button type="button" onClick={() => setOpen(w)} aria-label={`Explore project: ${w.title}`}>
                Explore project <span aria-hidden="true">&rarr;</span>
              </button>
            </div>
          </div>
        ))}
      </div>
      {/* Outside the section: pinning moves that in the page, which would close an open project. */}
      {open && createPortal(<ProjectGallery project={open} onClose={() => setOpen(null)} />, document.body)}
    </section>
  )
}
