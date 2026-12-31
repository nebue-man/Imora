'use client'
import { useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { WA_HREF } from '@/lib/constants'

// Eight tiles around the headline, in grid order. They are decoration: the same photos are in the galleries above.
const TILES: { name: string; at?: string }[] = [
  { name: 'wedding-7' }, { name: 'lake-4' }, { name: 'city-6' }, { name: 'wedding-3' },
  { name: 'stage-5' }, { name: 'lake-6', at: '50% 82%' }, { name: 'wedding-8' }, { name: 'city-3' },
]

/** How large a tile has grown by the time it leaves the screen. */
const ZOOM = 2

/**
 * The closing call to action. Photos fly in around a small headline, then rush past the edges
 * while the headline comes forward to full size and the button appears.
 * Our own version of the idea behind React Bits Pro's Tile Reveal; none of its code is used.
 */
export default function MemorySection() {
  const ref = useRef<HTMLElement>(null)
  const endRef = useRef<ScrollTrigger | null>(null)

  useEffect(() => {
    const section = ref.current
    if (!section) return
    gsap.registerPlugin(ScrollTrigger)
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const stage = section.querySelector<HTMLElement>('.memory-stage')!
      const cell = section.querySelector<HTMLElement>('.memory-cell')!
      const title = section.querySelector<HTMLElement>('h2')!
      const button = section.querySelector<HTMLElement>('.btn')!
      const tiles = gsap.utils.toArray<HTMLElement>('.memory-tile', section)

      // offset* ignores transforms, so these stay right when the page is resized half-way.
      const box = (t: HTMLElement) => ({ x: t.offsetLeft + t.offsetWidth / 2 - stage.offsetWidth / 2, y: t.offsetTop + t.offsetHeight / 2 - stage.offsetHeight / 2 })
      /** Tiles above or below the headline come from their own edge; the side columns come from opposite ones. */
      const fromTop = (t: HTMLElement) => {
        const { x, y } = box(t)
        const beside = t.offsetLeft >= cell.offsetLeft + cell.offsetWidth || t.offsetLeft + t.offsetWidth <= cell.offsetLeft
        return beside ? x > 0 : y < 0
      }
      /** Off its edge, with the leading tiles left peeking in. */
      const enterY = (t: HTMLElement) => {
        const mates = tiles.filter((m) => m.offsetLeft === t.offsetLeft && fromTop(m) === fromTop(t))
        return fromTop(t)
          ? 0.2 * t.offsetHeight - Math.max(...mates.map((m) => m.offsetTop + m.offsetHeight))
          : stage.offsetHeight - 0.2 * t.offsetHeight - Math.min(...mates.map((m) => m.offsetTop))
      }
      /** How far the grid spreads so that every tile clears the screen. One number for all, so tiles never cross. */
      const spread = () => {
        const out = (at: number, screen: number, size: number) => (at ? (screen / 2 + (size * ZOOM) / 2 + 24) / Math.abs(at) : Infinity)
        return Math.max(ZOOM, ...tiles.map((t) => Math.min(out(box(t).x, stage.offsetWidth, t.offsetWidth), out(box(t).y, stage.offsetHeight, t.offsetHeight))))
      }
      // The tiles and the headline share this ease, so the opening always grows with the words.
      const open = { duration: 1.3, ease: 'power2.inOut' }
      const small = () => Math.min(0.85, (cell.offsetWidth - 20) / title.offsetWidth, (cell.offsetHeight - 20) / title.offsetHeight)

      gsap.set(tiles, { visibility: 'visible' })
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true },
      })
      tiles.forEach((t, i) => {
        const wait = (i % 3) * 0.08
        tl.fromTo(t, { y: () => enterY(t) }, { y: 0, duration: 1, ease: 'power2.out' }, wait)
          .fromTo(t.firstElementChild, { scale: 1.12 }, { scale: 1, duration: 1 }, wait)
          .to(t, { x: () => box(t).x * (spread() - 1), y: () => box(t).y * (spread() - 1), scale: ZOOM, ...open }, 1.3)
      })
      tl.fromTo(title, { scale: small }, { scale: 1, ...open }, 1.3)
        .fromTo(button, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 2.4)
        .to({}, { duration: 0.35 })
      endRef.current = tl.scrollTrigger ?? null
      return () => { endRef.current = null }
    })
    return () => mm.revert()
  }, [])

  return (
    <section className="memory" ref={ref}>
      {/* "Let's Talk" lands where the headline and button are in place, not at the start of the photos. */}
      <span id="contact" className="memory-end" />
      <div className="memory-stage">
        {TILES.map(({ name, at }) => (
          <div className="memory-tile" key={name} aria-hidden="true">
            <Image src={`/photos/${name}.jpg`} alt="" fill sizes="(max-width: 700px) 90vw, 45vw" style={{ objectPosition: at }} />
          </div>
        ))}
        <div className="memory-cell" aria-hidden="true" />
        <div className="memory-words">
          <h2>Ready to make<br /><span className="cta-photo">your next memory?</span></h2>
          <Link
            href={WA_HREF}
            className="btn wa-link"
            target="_blank"
            rel="noopener noreferrer"
            onFocus={(e) => {
              // Reached with Tab while still hidden: go to where it shows.
              const st = endRef.current
              if (st && st.progress < 0.95 && e.currentTarget.matches(':focus-visible')) scrollTo({ top: st.end, behavior: 'instant' })
            }}
          >
            Book on WhatsApp ↗
          </Link>
        </div>
      </div>
    </section>
  )
}
