import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        // Photos the shop owner uploads in the Admin (Vercel Blob).
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
  },
  // The six Services were renamed on 2026-12-19. Old links and search results
  // land on the closest new Service page instead of a 404.
  redirects() {
    const moved: Record<string, string> = {
      wedding: 'photography',
      portrait: 'photography',
      product: 'photography',
      commercial: 'video',
      videography: 'video',
      event: 'live-events',
    }
    return Object.entries(moved).map(([from, to]) => ({
      source: `/photography/${from}`,
      destination: `/photography/${to}`,
      permanent: true,
    }))
  },
}

export default nextConfig
