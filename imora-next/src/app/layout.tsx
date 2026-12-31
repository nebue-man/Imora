import type { Metadata } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import './globals.css'

// The Imora wordmark only. All other text is Inter.
const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
})

// The font for all text except the wordmark. Variable: every weight, and letter shapes drawn for
// small text and for large headings (opsz). The slanted style is a real italic.
const inter = Inter({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Imora | Photography, Film & Studio Services',
  description:
    'Imora — an independent studio in Sri Lanka. Photography, video, podcast and audio production, post-production, social media and live events, plus four studio Spaces for hire.',
}

// The page shell only. The public site's extras live in (site)/layout.tsx;
// the Admin has its own plain layout in admin/layout.tsx.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${playfair.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  )
}
