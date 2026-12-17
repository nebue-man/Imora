'use client'
import { useEffect } from 'react'
import gsap from 'gsap'

// Anything a visitor can click or open. Matched with closest(), so it also
// covers elements rendered after mount (route changes, the basket drawer).
const INTERACTIVE = 'a, button, [role="button"], label, select, .genre-card, .hwork-item, .btn, .service-row'

export default function CustomCursor() {
  useEffect(() => {
    const dot = document.querySelector<HTMLElement>('.cursor-dot')
    const ring = document.querySelector<HTMLElement>('.cursor-ring')
    if (!dot || !ring) return
    const root = document.documentElement

    gsap.set([dot, ring], { xPercent: -50, yPercent: -50 })
    const dotX = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power3' })
    const dotY = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power3' })
    const ringX = gsap.quickTo(ring, 'x', { duration: 0.35, ease: 'power3' })
    const ringY = gsap.quickTo(ring, 'y', { duration: 0.35, ease: 'power3' })

    let seen = false
    const onMove = (e: MouseEvent) => {
      if (!seen) {
        // First move: jump into place instead of sliding in from the corner.
        seen = true
        gsap.set([dot, ring], { x: e.clientX, y: e.clientY })
      }
      root.classList.add('cursor-in')
      dotX(e.clientX); dotY(e.clientY)
      ringX(e.clientX); ringY(e.clientY)
    }
    const onOver = (e: MouseEvent) => {
      const t = e.target as Element | null
      const hit = !!t?.closest?.(INTERACTIVE)
      root.classList.toggle('cursor-hover', hit)
      // Text fields keep the native caret.
      root.classList.toggle('cursor-text', !!t?.closest?.('input, textarea, [contenteditable="true"]'))
    }
    const onLeave = () => root.classList.remove('cursor-in')
    const onDown = () => root.classList.add('cursor-down')
    const onUp = () => root.classList.remove('cursor-down')

    window.addEventListener('mousemove', onMove)
    document.addEventListener('mouseover', onOver)
    document.documentElement.addEventListener('mouseleave', onLeave)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)

    return () => {
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseover', onOver)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
      root.classList.remove('cursor-in', 'cursor-hover', 'cursor-text', 'cursor-down')
    }
  }, [])

  return (
    <>
      <div className="cursor-dot" aria-hidden="true" />
      <div className="cursor-ring" aria-hidden="true" />
    </>
  )
}
