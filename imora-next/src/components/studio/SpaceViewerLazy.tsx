'use client'
import dynamic from 'next/dynamic'

/** SpaceViewer needs a browser, and three.js is large: load it after the page. */
export default dynamic(() => import('./SpaceViewer'), {
  ssr: false,
  loading: () => <div className="room-stage" />,
})
