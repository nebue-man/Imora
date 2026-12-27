'use client'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { SpaceSlug } from '@/lib/spaces/types'
import { SPACE_MODELS, type View } from './models'

/** Look around a Space in 3D: drag to turn, scroll to zoom, or pick a view. */
export default function SpaceViewer({ slug }: { slug: SpaceSlug }) {
  const model = SPACE_MODELS[slug]
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const goTo = useRef<(v: View) => void>(() => {})
  const [touched, setTouched] = useState(false)
  const [no3d, setNo3d] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    } catch {
      setNo3d(true)
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x08080a)
    scene.fog = new THREE.Fog(0x08080a, 9, 22)
    model.build(scene)

    const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 100)
    camera.position.set(0, 1.55, 0)
    camera.rotation.order = 'YXZ'

    let yaw = model.startYaw, pitch = -0.04, tYaw = yaw, tPitch = pitch
    let fov = 68, tFov = 68
    let dragging = false, lx = 0, ly = 0
    let swaying = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const takeOver = () => { swaying = false; setTouched(true) }

    goTo.current = (v) => {
      // The short way round, however far the visitor has already turned.
      const turn = 2 * Math.PI
      tYaw = v.yaw + Math.round((tYaw - v.yaw) / turn) * turn
      tPitch = v.pitch; tFov = v.fov
      takeOver()
    }

    const onPointerDown = (e: PointerEvent) => {
      dragging = true; lx = e.clientX; ly = e.clientY
      stage.classList.add('dragging')
      stage.setPointerCapture(e.pointerId)
      takeOver()
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return
      tYaw -= (e.clientX - lx) * 0.0042
      tPitch = Math.max(-0.62, Math.min(0.55, tPitch - (e.clientY - ly) * 0.0034))
      lx = e.clientX; ly = e.clientY
    }
    const onPointerUp = () => { dragging = false; stage.classList.remove('dragging') }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      tFov = Math.max(38, Math.min(88, tFov + e.deltaY * 0.045))
    }
    const releases = ['pointerup', 'pointercancel', 'pointerleave'] as const

    stage.addEventListener('pointerdown', onPointerDown)
    stage.addEventListener('pointermove', onPointerMove)
    releases.forEach((ev) => stage.addEventListener(ev, onPointerUp))
    stage.addEventListener('wheel', onWheel, { passive: false })

    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    let idle = 0
    let rafId = 0
    const loop = () => {
      rafId = requestAnimationFrame(loop)
      if (swaying) { idle += 0.0016; tYaw = model.startYaw + Math.sin(idle) * 0.32 }
      yaw   += (tYaw - yaw) * 0.075
      pitch += (tPitch - pitch) * 0.075
      fov   += (tFov - fov) * 0.09
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.rotation.y = yaw
      camera.rotation.x = pitch
      renderer.render(scene, camera)
    }
    loop()

    return () => {
      cancelAnimationFrame(rafId)
      goTo.current = () => {}
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        ;(o.material as THREE.MeshStandardMaterial).map?.dispose()
        ;(o.material as THREE.Material).dispose()
      })
      renderer.dispose()
      window.removeEventListener('resize', resize)
      stage.removeEventListener('pointerdown', onPointerDown)
      stage.removeEventListener('pointermove', onPointerMove)
      releases.forEach((ev) => stage.removeEventListener(ev, onPointerUp))
      stage.removeEventListener('wheel', onWheel)
    }
  }, [model])

  return (
    <>
      {/* Scrolling here zooms, so Lenis must not scroll the page as well. */}
      <div className="room-stage" ref={stageRef} data-lenis-prevent-wheel>
        <canvas ref={canvasRef} role="img" aria-label="3D model of the Space" />
        {no3d
          ? <div className="room-fallback">Your browser can&rsquo;t show the 3D view.</div>
          : <div className={`room-hint${touched ? ' hide' : ''}`}>Drag to look around</div>}
      </div>
      {!no3d && (
        <div className="room-legend">
          {model.views.map((v) => (
            <button type="button" key={v.label} onClick={() => goTo.current(v)}>{v.label}</button>
          ))}
        </div>
      )}
    </>
  )
}
