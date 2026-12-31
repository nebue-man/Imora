'use client'
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import GalleryDialog from './GalleryDialog'

type Film = { title: string; desc: string; still: string; src: string }

// STAND-INS: every file in /videos is a slow zoom over one of the owner's photos, not a real film.
// Replace each with a finished film: its title, one line about it, a still from it and the file.
// Each film adds about one screen of scrolling, so keep to the best five to seven.
const films: Film[] = [
  { title: 'Light show', desc: 'Lasers and haze around a single performer.', still: '/photos/showreel.jpg', src: '/videos/stand-in-1.mp4' },
  { title: 'Wedding film', desc: 'The couple on their wedding day.', still: '/photos/frame-10.jpg', src: '/videos/stand-in-2.mp4' },
  { title: 'Live concert', desc: 'A singer under yellow stage lights.', still: '/photos/card-video.jpg', src: '/videos/stand-in-3.mp4' },
  { title: 'Pre-shoot film', desc: 'A walk under tall trees.', still: '/photos/lake-3.jpg', src: '/videos/stand-in-4.mp4' },
  { title: 'Dance show', desc: 'Four dancers in gold on stage.', still: '/photos/stage-3.jpg', src: '/videos/stand-in-5.mp4' },
  { title: 'Portrait film', desc: 'A studio portrait in red light.', still: '/photos/frame-6.jpg', src: '/videos/stand-in-6.mp4' },
]

/** Seconds of a film shown silently on its card. Longer moving pictures would need a pause button. */
const PREVIEW = 5

/**
 * The company's films as a full-screen stack: each card pins, the next slides over it, and the
 * one beneath steps back and darkens. The front film shows its first seconds silently; a click opens it full
 * screen with sound. Our own version of the idea behind React Bits' Scroll Stack.
 */
export default function VideoSection() {
  const stackRef = useRef<HTMLUListElement>(null)
  const front = useRef(0)
  const starts = useRef<ScrollTrigger[]>([])
  const [preview, setPreview] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const film = open === null ? null : films[open]

  useEffect(() => {
    const stack = stackRef.current
    if (!stack) return
    gsap.registerPlugin(ScrollTrigger)
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.films-card', stack)
      starts.current = cards.map((card, i) => {
        // The card beneath steps back while this one slides over it.
        if (i) {
          gsap.to(cards[i - 1].firstElementChild, {
            scale: 0.9,
            borderRadius: 28,
            '--dim': 0.45,
            ease: 'none',
            scrollTrigger: { trigger: card, start: 'top bottom', end: 'top top', scrub: true },
          })
        }
        // The next film takes over once it covers half of this one.
        ScrollTrigger.create({
          trigger: card,
          start: 'top 55%',
          onEnter: () => { front.current = i; setPreview(i) },
          onLeaveBack: () => { front.current = Math.max(0, i - 1); setPreview(i ? i - 1 : null) },
        })
        return ScrollTrigger.create({ trigger: card, start: 'top top' })
      })
      ScrollTrigger.create({ trigger: stack, start: 'top bottom', end: 'bottom 40%', onLeave: () => setPreview(null), onEnterBack: () => setPreview(front.current) })
      return () => { starts.current = [] }
    })
    return () => mm.revert()
  }, [])

  return (
    <section className="films" id="video">
      <div className="films-head">
        <h2>Our films</h2>
        <p>Weddings, stage shows and portraits. Choose one to watch.</p>
      </div>
      <ul className="films-stack" ref={stackRef}>
        {films.map((f, i) => (
          <li className="films-card" key={f.src}>
            <button
              type="button"
              aria-label={`Watch film: ${f.title}`}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse' && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPreview(i)
              }}
              onFocus={(e) => {
                // Tabbing to a covered card brings it back to the front.
                const at = starts.current[i]
                if (at && i !== front.current && e.currentTarget.matches(':focus-visible')) scrollTo({ top: at.start + 1, behavior: 'instant' })
              }}
              onClick={() => { setPreview(null); setOpen(i) }}
            >
              <Image src={f.still} alt="" fill sizes="100vw" />
              {preview === i && open === null && (
                <video
                  src={f.src}
                  autoPlay
                  muted
                  playsInline
                  onPlaying={(e) => e.currentTarget.classList.add('is-on')}
                  onTimeUpdate={(e) => { if (e.currentTarget.currentTime >= PREVIEW) setPreview(null) }}
                  onEnded={() => setPreview(null)}
                />
              )}
              <span className="films-title">{f.title}</span>
              <span className="films-play" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && film && (
        <GalleryDialog
          title={film.title}
          desc={film.desc}
          noun="film"
          index={open}
          count={films.length}
          onMove={(by) => setOpen((open + by + films.length) % films.length)}
          onClose={() => setOpen(null)}
        >
          <video key={film.src} src={film.src} poster={film.still} controls autoPlay playsInline aria-label={film.title} />
        </GalleryDialog>
      )}
    </section>
  )
}
