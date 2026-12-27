import type { ReactNode } from 'react'

export default function StudioCta({ title, href }: { title: ReactNode; href: string }) {
  return (
    <section id="contact" className="cta">
      <div className="container">
        <h2>{title}</h2>
        <a href={href} className="btn wa-link" target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a>
      </div>
    </section>
  )
}
