'use client'
import { useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import gsap from 'gsap'
import Preloader from '@/components/ui/Preloader'

export default function HomePage() {
  const pickRef = useRef<HTMLDivElement>(null)

  const handlePreloaderDone = () => {
    const panels = pickRef.current?.querySelectorAll<HTMLElement>('.pick-panel')
    if (panels?.length) {
      gsap.to(Array.from(panels), { opacity: 1, y: 0, duration: 1, stagger: 0.12, ease: 'power3.out' })
    }
  }

  return (
    <>
      <Preloader onComplete={handlePreloaderDone} />

      <div className="pick" ref={pickRef}>
        <div className="pick-mark">Imora</div>

        <Link
          className="pick-panel pick-photo"
          href="/photography"
          style={{ opacity: 0, transform: 'translateY(40px)' }}
        >
          <div className="pick-media">
            <Image
              src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=2000&q=80"
              alt="A wedding couple with a bouquet of white and peach flowers"
              fill
              sizes="(max-width: 900px) 170vw, 80vw"
              priority
            />
          </div>
          <div className="pick-in">
            <h2>Photography<br />&amp; Videography</h2>
            <p>
              Photography, video, podcasts and audio, post-production, social media and live events.
              Made for clarity, patience and feeling.
            </p>
            <span className="pick-go">Enter <span>→</span></span>
          </div>
        </Link>

        <Link
          className="pick-panel pick-studio"
          href="/studio"
          style={{ opacity: 0, transform: 'translateY(40px)' }}
        >
          <div className="pick-media">
            <Image
              src="https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=2000&q=80"
              alt="A studio microphone with a pop filter"
              fill
              sizes="(max-width: 900px) 170vw, 80vw"
            />
          </div>
          <div className="pick-in">
            <h2>Studio<br />Services</h2>
            <p>
              Four Spaces to hire by the hour: the Infinity Wall Studio,
              the Audio Recording Studio, IMORA Resonance for podcasts and
              IMORA Chromatic for colour backdrops.
            </p>
            <span className="pick-go">Enter <span>→</span></span>
          </div>
        </Link>

        <div className="pick-foot">Choose a side — or say hello on WhatsApp</div>
      </div>
    </>
  )
}
