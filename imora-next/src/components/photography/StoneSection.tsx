'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import Link from 'next/link'
import type { Service } from '@/lib/services/types'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import DepthCard from '@/components/ui/DepthCard'

export type ServiceCard = Pick<Service, 'slug' | 'name' | 'summary' | 'coverImage'>

const ST_LINES = ['Photography', 'Video Production', 'Digital Marketing', 'Multicamera Production', 'Post-Production', 'Audio Production']

const MagicRings = dynamic(() => import('@/components/backgrounds/MagicRings'), { ssr: false })

// The site's --gold; the rings are drawn by WebGL, which can't read CSS variables.
const RING_GOLD = '#c9a76a'

// Card text, photos and links come from the live Service catalog (passed in by the page).
// c1–c6 place the cards: two columns on desktop, one column on phones.
export default function StoneSection({ services }: { services: ServiceCard[] }) {
  const SERVICES = services.map((s, i) => ({ cls: `c${i + 1}`, slug: s.slug, title: s.name, desc: s.summary, photo: s.coverImage }))
  const sectionRef = useRef<HTMLElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const typeRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLDivElement>(null)
  // The rings behind the lens: not started until the cards are near, and still while they can't be seen.
  // Not on phones, where the cards cover them.
  const [rings, setRings] = useState<'off' | 'still' | 'on'>('off')

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)

    const sect = sectionRef.current
    const sticky = stickyRef.current
    const canvas = canvasRef.current
    const typeEl = typeRef.current
    if (!sect || !sticky || !typeEl) return

    // The hero names move as whole lines (no letter scatter).
    const lines = Array.from(typeEl.querySelectorAll<HTMLElement>('.st-line'))

    const head = sticky.querySelector<HTMLElement>('.stone-head')
    const label = sticky.querySelector<HTMLElement>('.stone-label')
    const phone = window.matchMedia('(max-width:900px)')

    // p: scroll progress. dim: how far the lens has stepped back for the cards.
    const st = { p: 0, dim: 0 }

    // THREE.JS setup
    let renderer: THREE.WebGLRenderer | null = null
    let rock: THREE.Object3D | null = null

    function setRockOpacity(obj: THREE.Object3D, v: number) {
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh && mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial
          mat.transparent = true
          mat.opacity = v
        }
      })
    }

    let renderFn: (() => void) | null = null
    // The lens floats: a slow breath, a small bob and a handheld camera drift.
    // Under reduced motion it holds still.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let t2 = 0
    let resizeStone: (() => void) | null = null
    let watch: IntersectionObserver | null = null

    if (canvas) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.25

        const scene = new THREE.Scene()
        const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100)
        cam.position.set(0, 0, 7)

        // Dramatic product-photography environment: bright white top, deep black floor
        const envC = document.createElement('canvas')
        envC.width = 32; envC.height = 256
        const eg = envC.getContext('2d')!
        const envGrad = eg.createLinearGradient(0, 0, 0, 256)
        envGrad.addColorStop(0.00, '#ffffff')
        envGrad.addColorStop(0.08, '#e8edf4')
        envGrad.addColorStop(0.20, '#2a2a35')
        envGrad.addColorStop(0.50, '#060608')
        envGrad.addColorStop(1.00, '#0c0c10')
        eg.fillStyle = envGrad; eg.fillRect(0, 0, 32, 256)
        const envT = new THREE.CanvasTexture(envC)
        envT.mapping = THREE.EquirectangularReflectionMapping
        try {
          const cubeRT = new THREE.WebGLCubeRenderTarget(256)
          cubeRT.fromEquirectangularTexture(renderer, envT)
          scene.environment = cubeRT.texture
        } catch { /* ignore */ }

        // Lights: warm key from upper-left, cool fill, blue rim from behind
        scene.add(new THREE.AmbientLight(0xffffff, 0.22))
        const key = new THREE.DirectionalLight(0xfff5e8, 3.8); key.position.set(-3, 9, 6); scene.add(key)
        const fill = new THREE.DirectionalLight(0x8fa8c8, 0.55); fill.position.set(5, -2, 3); scene.add(fill)
        const rim = new THREE.DirectionalLight(0x2060c0, 1.4); rim.position.set(0, -4, -6); scene.add(rim)
        const front = new THREE.PointLight(0xffffff, 0.7, 18); front.position.set(0.5, 1.5, 6); scene.add(front)

        function noise(x: number, y: number, z: number) {
          return Math.sin(x * 2.1 + y * 1.3) * Math.cos(y * 1.9 - z * 2.2) * 0.5
               + Math.sin(x * 4.7 - z * 3.1) * 0.28
               + Math.cos(y * 7.3 + x * 5.1) * 0.13
        }
        function roughen(geo: THREE.BufferGeometry, amount: number) {
          const pos = geo.attributes.position as THREE.BufferAttribute
          const v = new THREE.Vector3()
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i)
            const n = noise(v.x, v.y, v.z)
            const len = v.length() || 1
            v.addScaledVector(v.clone().divideScalar(len), n * amount)
            pos.setXYZ(i, v.x, v.y, v.z)
          }
          pos.needsUpdate = true
          geo.computeVertexNormals()
          return geo
        }

        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9c968a, roughness: 0.98, metalness: 0.02, transparent: true })
        const rockMesh = new THREE.Mesh(roughen(new THREE.IcosahedronGeometry(1.25, 5), 0.20), stoneMat)
        scene.add(rockMesh)
        rock = rockMesh

        // Load camera_lens.glb — polyfill KHR_materials_pbrSpecularGlossiness (removed in three.js r152+)
        interface PbrSGParser {
          json: { materials: Array<{ extensions?: Record<string, Record<string, unknown>> }> }
          assignTexture(params: Record<string, unknown>, name: string, def: { index: number }): Promise<void>
        }
        class PbrSpecularGlossinessPlugin {
          name = 'KHR_materials_pbrSpecularGlossiness'
          parser: PbrSGParser
          constructor(p: PbrSGParser) { this.parser = p }
          getMaterialType(idx: number) {
            return this.parser.json.materials[idx]?.extensions?.[this.name]
              ? THREE.MeshStandardMaterial : null
          }
          extendMaterialParams(idx: number, params: Record<string, unknown>) {
            const ext = this.parser.json.materials[idx]?.extensions?.[this.name] as {
              diffuseFactor?: number[]; diffuseTexture?: { index: number }
              specularFactor?: number[]; glossinessFactor?: number
            } | undefined
            if (!ext) return Promise.resolve()
            const pending: Promise<void>[] = []
            if (ext.diffuseTexture) pending.push(this.parser.assignTexture(params, 'map', ext.diffuseTexture))
            if (ext.diffuseFactor) params.color = new THREE.Color(ext.diffuseFactor[0], ext.diffuseFactor[1], ext.diffuseFactor[2])
            const gloss = ext.glossinessFactor ?? 1.0
            const spec = ext.specularFactor ?? [1, 1, 1]
            params.roughness = Math.max(0.22, 1.0 - gloss * 0.72)
            params.metalness = Math.max(spec[0] as number, spec[1] as number, spec[2] as number) * 0.48
            return Promise.all(pending)
          }
        }
        const gltfLoader = new GLTFLoader()
        gltfLoader.register((parser) => new PbrSpecularGlossinessPlugin(parser as unknown as PbrSGParser))
        const draco = new DRACOLoader()
        draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
        gltfLoader.setDRACOLoader(draco)
        gltfLoader.load('/camera_lens.glb', (gltf) => {
          const m = gltf.scene
          const b = new THREE.Box3().setFromObject(m)
          const sz = b.getSize(new THREE.Vector3())
          const ct = b.getCenter(new THREE.Vector3())
          const kk = 2.6 / (Math.max(sz.x, sz.y, sz.z) || 1)
          m.scale.setScalar(kk)
          m.position.set(-ct.x * kk, -ct.y * kk, -ct.z * kk)
          m.traverse((o) => {
            const mesh = o as THREE.Mesh
            if (mesh.isMesh && mesh.material) {
              const mat = mesh.material as THREE.MeshStandardMaterial
              mat.transparent = true
              mat.envMapIntensity = 1.8
              mat.needsUpdate = true
            }
          })
          const holder = new THREE.Group()
          holder.add(m)
          scene.add(holder)
          if (rock) scene.remove(rock)
          rock = holder
        }, undefined, (err) => {
          console.warn('[imora] could not load camera_lens.glb — keeping rock', err)
        })

        // How much the lens shrinks for the cards: about 80% of the space between the columns.
        // At full size it is roughly 0.65 of the screen height wide.
        let fit = 1
        // On phones and upright tablets, how much smaller it is from the start, so that all of it fits across the screen.
        let whole = 1
        resizeStone = () => {
          const w = sticky.clientWidth, h = sticky.clientHeight
          const left = sticky.querySelector<HTMLElement>('.c1')
          const right = sticky.querySelector<HTMLElement>('.c4')
          fit = phone.matches || !left || !right
            ? 1
            : Math.min(0.6, ((right.offsetLeft - left.offsetLeft - left.offsetWidth) * 0.8) / (h * 0.65))
          whole = phone.matches ? Math.min(1, (w / h) * 1.26) : 1
          renderer!.setSize(w, h, false)
          cam.aspect = w / h
          cam.updateProjectionMatrix()
        }
        resizeStone()
        window.addEventListener('resize', resizeStone)

        renderFn = () => {
          if (!rock) return
          const p = st.p
          if (!still) t2 += 0.016

          // Quartic ease from y=12 — sharper deceleration = more dramatic arrival
          const drop = Math.min(p / 0.18, 1)
          const ease = 1 - Math.pow(1 - drop, 4)
          const y = 12 - ease * 12
          const scale = 0.20 + ease * 0.80

          const turn = Math.min(Math.max((p - 0.34) / 0.26, 0), 1)
          const turnE = turn * turn * (3 - 2 * turn)

          // Floating starts as the lens lands and grows once it faces forward.
          const landed = Math.min(Math.max((p - 0.18) / 0.08, 0), 1)
          const settled = Math.max(0, (turnE - 0.55) / 0.45)
          const float = Math.max(landed * 0.5, settled)
          const breathe = 1 + float * Math.sin(t2 * 0.85) * 0.018

          rock.position.y = y + float * Math.sin(t2 * 0.6) * 0.08
          rock.position.z = float * Math.sin(t2 * 0.75) * 0.12
          // Once the cards are in, the lens shrinks to fit the space between the two columns.
          rock.scale.setScalar(scale * whole * (1 + Math.min(p, 0.42) * 0.30) * breathe * (1 - st.dim * (1 - fit)))
          rock.rotation.x = 0.25 + p * 0.45 - turnE * 0.62
          rock.rotation.y += 0.0016 * (1 - turnE)
          rock.rotation.y *= (1 - turnE * 0.06)
          // On phones the cards cover it, so it fades out instead.
          setRockOpacity(rock, phone.matches ? 1 - st.dim : 1)
          rock.visible = !phone.matches || st.dim < 1

          // Handheld drift
          cam.position.x = Math.sin(t2 * 0.14) * 0.20 * float
          cam.position.y = Math.cos(t2 * 0.10) * 0.14 * float
          cam.lookAt(0, 0, 0)

          renderer!.render(scene, cam)
        }
        const draw = renderFn
        // It draws only while the section is in sight, and wakes half a screen before.
        watch = new IntersectionObserver((seen) => {
          gsap.ticker.remove(draw)
          if (seen.at(-1)!.isIntersecting) gsap.ticker.add(draw)
        }, { rootMargin: '50% 0px' })
        watch.observe(sect)
      } catch { /* no WebGL */ }
    }

    // ScrollTrigger
    const trigger = ScrollTrigger.create({
      trigger: sect,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.5,
      onUpdate(self) {
        const p = self.progress
        st.p = p

        // Background
        const dark = Math.min(p / 0.2, 1)
        const c = Math.round(215 - dark * 205)
        sticky.style.background = `rgb(${c},${c},${c + 2})`
        const ink = dark > 0.5 ? 'rgba(240,237,232,0.92)' : '#1b1b1b'
        sticky.querySelectorAll<HTMLElement>('.stone-label,.stone-foot,.stone-link').forEach((el) => { el.style.color = ink })

        // Service names: each line lifts 24px and fades out fully, one after another.
        const lineInk = dark > 0.5 ? '#e8e5df' : '#1b1b1b'
        lines.forEach((line, i) => {
          const t = Math.min(Math.max((p - 0.22 - i * 0.025) / 0.1, 0), 1)
          const e = t * t * (3 - 2 * t)
          line.style.transform = `translateY(${-24 * e}px)`
          line.style.opacity = String(1 - e)
          line.style.visibility = e >= 1 ? 'hidden' : 'visible'
          line.style.color = lineInk
        })

        // Cards rise in, then stay until the section scrolls away.
        const cardsIn = Math.min(Math.max((p - 0.42) / 0.22, 0), 1)
        st.dim = Math.min(cardsIn * 1.6, 1)
        if (head) head.style.opacity = String(st.dim)
        if (backRef.current) {
          backRef.current.style.opacity = String(st.dim)
          backRef.current.style.display = st.dim ? '' : 'none' // out of sight, the rings stop drawing
        }
        setRings((was) => (p > 0.36 && !phone.matches ? 'on' : was === 'off' ? 'off' : 'still'))
        if (label) label.style.opacity = String(1 - Math.min(Math.max((p - 0.3) / 0.1, 0), 1))
        // Desktop: two columns, filled row by row. Phones: one column, top to bottom.
        const cardOrder = phone.matches
          ? ['.c1', '.c2', '.c3', '.c4', '.c5', '.c6']
          : ['.c1', '.c4', '.c2', '.c5', '.c3', '.c6']
        cardOrder.forEach((cls, i) => {
          const el = sticky.querySelector<HTMLElement>(cls)
          if (!el) return
          const t = Math.min(Math.max((cardsIn * 1.45) - i * 0.075, 0), 1)
          const shown = 1 - Math.pow(1 - t, 3)
          el.style.opacity = String(shown)
          // Only clickable or focusable once mostly visible, so hidden cards
          // can't be tapped or tabbed to by accident.
          const live = shown > 0.6
          el.style.pointerEvents = live ? 'auto' : 'none'
          el.tabIndex = live ? 0 : -1
          el.style.transform = `translateY(${(1 - shown) * 28}px)`
        })
      },
    })

    return () => {
      trigger.kill()
      watch?.disconnect()
      if (renderFn) gsap.ticker.remove(renderFn)
      if (resizeStone) window.removeEventListener('resize', resizeStone)
      if (renderer) renderer.dispose()
    }
  }, [])

  return (
    <section className="stone" id="services" ref={sectionRef}>
      <div className="stone-sticky" ref={stickyRef}>
        <div className="stone-back" ref={backRef} aria-hidden="true">
          {rings !== 'off' && (
            <MagicRings color={RING_GOLD} colorTwo={RING_GOLD} motion="breathe" ringCount={4} baseRadius={0.21} radiusStep={0.075} expansion={0.03}
              speed={rings === 'on' ? 0.4 : 0} opacity={0.25} followMouse={false} hoverScale={1} hoverIntensity={0} parallax={0} clickBurst={false} intro={false} maxDevicePixelRatio={1} />
          )}
        </div>
        <canvas className="stone-canvas" ref={canvasRef} />
        {SERVICES.map((s) => (
          <DepthCard href={`/photography/${s.slug}`} className={`svc-card ${s.cls}`} key={s.cls} tabIndex={-1}
            title={s.title} description={s.desc} image={s.photo} sizes="(max-width: 900px) 100vw, 40vw" />
        ))}
        <div className="stone-ui">
          <div className="stone-label" aria-hidden="true">Our Services</div>
          <div className="stone-head">
            <h2>Our services</h2>
            <p>Choose one to see what it includes.</p>
          </div>
          <div className="stone-type" ref={typeRef}>
            {ST_LINES.map((line) => (
              <div className="st-line" key={line}>{line}</div>
            ))}
          </div>
          <div className="stone-foot">Different disciplines. One standard of craft.</div>
          <div className="stone-links">
            <Link href="#contact" className="stone-link">Start a Project <span>&rarr;</span></Link>          </div>
        </div>
      </div>
    </section>
  )
}
