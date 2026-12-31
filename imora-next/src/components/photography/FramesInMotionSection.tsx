'use client'
import { useEffect, useRef } from 'react'
import Image from 'next/image'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const FRAMES = [
  { src: '/photos/frame-1.jpg', alt: 'A couple holding hands on a garden path' },
  { src: '/photos/frame-2.jpg', alt: 'A conference hall during a stage show' },
  { src: '/photos/frame-3.jpg', alt: 'A couple in front of a wooden door' },
  { src: '/photos/frame-4.jpg', alt: 'A portrait on a blue studio set' },
  { src: '/photos/frame-5.jpg', alt: 'A couple having a picnic by the water' },
  { src: '/photos/frame-6.jpg', alt: 'A studio portrait with a white tulip' },
  { src: '/photos/frame-7.jpg', alt: 'A portrait against a bamboo screen' },
  { src: '/photos/frame-8.jpg', alt: 'A guitarist clapping on stage' },
  { src: '/photos/frame-9.jpg', alt: 'A couple laughing on a picnic blanket' },
  { src: '/photos/frame-10.jpg', alt: 'A wedding couple, close up' },
]

/** The grid below the wheel shows the first six again. */
const GRID_FRAMES = FRAMES.slice(0, 6)

export default function FramesInMotionSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const t1Ref = useRef<HTMLHeadingElement>(null)
  const t2Ref = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const ctx = gsap.context(() => {
      const sect = sectionRef.current
      const wheel = wheelRef.current
      if (!sect || !wheel) return

      const isMobile = window.innerWidth < 900
      const R = isMobile ? 700 : 980
      const STEP = isMobile ? 13 : 9.4
      const cards = Array.from(wheel.querySelectorAll<HTMLElement>('.wcard'))
      const SPAN = (cards.length - 1) * STEP

      cards.forEach((card, i) => {
        const a = -SPAN / 2 + i * STEP
        card.style.transform = `rotate(${a}deg) translateY(${-R}px) rotate(${-a * 0.82}deg)`
      })

      const FROM = SPAN / 2 + 26
      const TO = -SPAN / 2 - 26

      ScrollTrigger.create({
        trigger: sect,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
        onUpdate(self) {
          const p = self.progress
          wheel.style.transform = `rotate(${FROM + (TO - FROM) * p}deg)`
          if (t1Ref.current) t1Ref.current.style.transform = `translateX(${-p * 16}vw)`
          if (t2Ref.current) t2Ref.current.style.transform = `translateX(${p * 16}vw)`
        },
      })

      // mgrid figures fade up
      gsap.from('.mgrid figure', {
        opacity: 0,
        y: 60,
        duration: 0.9,
        stagger: 0.08,
        ease: 'power3.out',
        scrollTrigger: { trigger: '.mgrid', start: 'top 78%' },
      })
    })

    return () => ctx.revert()
  }, [])

  return (
    <>
      <section className="motion" ref={sectionRef}>
        <div className="motion-sticky">
          <svg className="motion-guides" viewBox="0 0 1600 900" preserveAspectRatio="none">
            <path d="M 240 760 Q 700 300 1500 470" />
            <path d="M 300 880 Q 820 420 1560 560" />
            <path d="M 700 120 Q 1050 60 1400 210" />
          </svg>
          <h2 className="motion-t motion-t1" ref={t1Ref}>Frames in</h2>
          <h2 className="motion-t motion-t2" ref={t2Ref}>Motion</h2>
          <p className="motion-mid">Exploring light through<br />daily practice.</p>
          <p className="motion-note">Tests, outtakes and frame studies shared openly as part of how we work.</p>
          <div className="wheel" ref={wheelRef}>
            {FRAMES.map(({ src, alt }) => (
              <div className="wcard" key={src}>
                <Image src={src} alt={alt} width={600} height={400} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mgrid">
        <div className="mgrid-in">
          {GRID_FRAMES.map(({ src, alt }) => (
            <figure key={src}>
              <Image src={src} alt={alt} width={800} height={600} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </figure>
          ))}
        </div>
        <div className="mgrid-foot">
          <p>Tests, outtakes and frame studies shared openly as part of how we work.</p>
        </div>
      </section>
    </>
  )
}
