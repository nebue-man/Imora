'use client'
import { useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'

type Props = {
  href: string
  title: string
  description: string
  image: string
  sizes: string
  className?: string
  tabIndex?: number
}

/** Time constant of the tilt, in ms: how softly the card follows the pointer. */
const EASE_MS = 90

/**
 * A photo card that tilts away from the pointer, with the photo sliding inside it.
 * The link itself never moves (so the hover area is steady, and a parent may position or
 * animate it); the tilt is on .depth-in. This component only writes three numbers there:
 * --x and --y (-1 to 1, pointer from the centre) and --on (0 to 1). The look is in globals.css.
 */
export default function DepthCard({ href, title, description, image, sizes, className = '', tabIndex }: Props) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const link = linkRef.current
    const inner = innerRef.current
    if (!link || !inner) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const now = { x: 0, y: 0, on: 0 }
    const to = { x: 0, y: 0, on: 0 }
    let frame = 0
    let last = 0

    const tick = (time: number) => {
      const k = 1 - Math.exp(-Math.min(time - last, 50) / EASE_MS)
      last = time
      let moving = false
      for (const key of ['x', 'y', 'on'] as const) {
        const gap = to[key] - now[key]
        if (Math.abs(gap) > 0.001) {
          now[key] += gap * k
          moving = true
        } else {
          now[key] = to[key]
        }
        inner.style.setProperty(`--${key}`, now[key].toFixed(4))
      }
      frame = moving ? requestAnimationFrame(tick) : 0
    }
    const run = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    const onMove = (e: PointerEvent) => {
      // A finger on the card is scrolling or tapping, not pointing.
      if (e.pointerType === 'touch' || reduced.matches) return
      const r = link.getBoundingClientRect()
      const part = (v: number) => Math.min(Math.max(v, 0), 1) * 2 - 1
      to.x = part((e.clientX - r.left) / r.width)
      to.y = part((e.clientY - r.top) / r.height)
      to.on = 1
      run()
    }
    const onLeave = () => {
      to.x = to.y = to.on = 0
      run()
    }

    link.addEventListener('pointermove', onMove)
    link.addEventListener('pointerleave', onLeave)
    return () => {
      link.removeEventListener('pointermove', onMove)
      link.removeEventListener('pointerleave', onLeave)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <Link href={href} className={`depth ${className}`} ref={linkRef} tabIndex={tabIndex}>
      <div className="depth-in" ref={innerRef}>
        <div className="depth-photo"><Image src={image} alt="" fill sizes={sizes} /></div>
        <div className="depth-scrim" />
        <div className="depth-light" />
        <div className="depth-text">
          <h3>{title}</h3>
          <div className="depth-more"><p>{description}</p></div>
        </div>
      </div>
    </Link>
  )
}
