// The 3D models behind SpaceViewer, one per Space. The Podcast Space is a scale model;
// the other three are simple stand-ins until the owner sends the real 360° renders.
import * as THREE from 'three'
import type { SpaceSlug } from '@/lib/spaces/types'

export interface View { label: string; yaw: number; pitch: number; fov: number }

export interface SpaceModel {
  build: (scene: THREE.Scene) => void
  /** The direction it opens on; it sways gently around this until touched. */
  startYaw: number
  views: View[]
}

/** An empty dark room of the given size, with the shapes and materials to furnish it. */
function room(scene: THREE.Scene, W: number, D: number, H: number) {
  function noiseTex(base: string, spec: string, size = 256) {
    const c = document.createElement('canvas')
    c.width = c.height = size
    const x = c.getContext('2d')!
    x.fillStyle = base; x.fillRect(0, 0, c.width, c.height)
    for (let i = 0; i < 14000; i++) {
      x.fillStyle = `rgba(${spec},${0.03 + Math.random() * 0.16})`
      x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2)
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }

  const matFloor = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.94 })
  const matCeil  = new THREE.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 1 })
  const matWall  = new THREE.MeshStandardMaterial({ map: noiseTex('#1a1a1f', '90,88,84'), roughness: 0.95 })
  const matPanel = new THREE.MeshStandardMaterial({ color: 0x24242a, roughness: 1 })
  const matDark  = new THREE.MeshStandardMaterial({ color: 0x0e0e11, roughness: 0.7, metalness: 0.25 })
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x8d9198, roughness: 0.35, metalness: 0.9 })
  const matWood  = new THREE.MeshStandardMaterial({ color: 0x4a3527, roughness: 0.68 })
  const matGold  = new THREE.MeshStandardMaterial({ color: 0xc9a76a, roughness: 0.4, metalness: 0.7 })

  function addBox(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z); scene.add(m); return m
  }
  function addCyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 20) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)
    m.position.set(x, y, z); scene.add(m); return m
  }

  // Shell
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matFloor)
  floor.rotation.x = -Math.PI / 2; scene.add(floor)
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), matCeil)
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil)

  const wallConfigs: [number, number, number][] = [[0, -D / 2, 0], [0, D / 2, Math.PI], [-W / 2, 0, Math.PI / 2], [W / 2, 0, -Math.PI / 2]]
  wallConfigs.forEach((w, i) => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(i < 2 ? W : D, H), matWall)
    wall.position.set(i < 2 ? 0 : w[0], H / 2, i < 2 ? w[1] : 0)
    wall.rotation.y = w[2]; scene.add(wall)
  })

  function softbox(x: number, z: number, tint: number, power: number) {
    const panel = addBox(0.86, 0.86, 0.07, new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: new THREE.Color(tint), emissiveIntensity: 1.5,
    }), x, 2.42, z)
    panel.lookAt(0, 1.2, -0.2)
    const l = new THREE.PointLight(tint, power, 12, 2)
    l.position.set(x, 2.35, z); scene.add(l)
    addCyl(0.02, 0.02, 0.75, matMetal, x, 2.82, z, 8)
  }

  scene.add(new THREE.AmbientLight(0xffffff, 0.34))
  scene.add(new THREE.HemisphereLight(0xbfd0e8, 0x201a14, 0.5))

  return { addBox, addCyl, softbox, matPanel, matDark, matMetal, matWood, matGold }
}

function podcastSpace(scene: THREE.Scene) {
  const W = 8, D = 9, H = 3.2
  const { addBox, addCyl, softbox, matPanel, matDark, matMetal, matWood, matGold } = room(scene, W, D, H)

  // Acoustic treatment
  for (let px = -3; px <= 3; px += 1.0) {
    for (let py = 0; py < 3; py++) {
      const p = addBox(0.86, 0.72, 0.09, matPanel, px, 0.85 + py * 0.8, -D / 2 + 0.06)
      p.rotation.z = (px + py) % 2 ? 0 : Math.PI / 2
    }
  }
  ;[[-W / 2 + 0.35, -D / 2 + 0.35], [W / 2 - 0.35, -D / 2 + 0.35]].forEach((c) => {
    addCyl(0.28, 0.28, H, matPanel, c[0], H / 2, c[1], 12)
  })

  // Table
  addBox(2.6, 0.09, 1.25, matWood, 0, 0.74, -0.2)
  ;[[-1.15, -0.9], [1.15, -0.9], [-1.15, 0.1], [1.15, 0.1]].forEach((l) => {
    addCyl(0.05, 0.05, 0.74, matDark, l[0], 0.37, l[1], 10)
  })

  // Seats
  const seats: [number, number][] = [[-0.85, 0.75], [0.85, 0.75], [-0.85, -1.2], [0.85, -1.2]]
  seats.forEach((s) => {
    addBox(0.52, 0.08, 0.5, matDark, s[0], 0.45, s[1])
    addBox(0.52, 0.62, 0.08, matDark, s[0], 0.78, s[1] + (s[1] > 0 ? 0.22 : -0.22))
    addCyl(0.05, 0.05, 0.45, matMetal, s[0], 0.22, s[1], 10)
    addCyl(0.26, 0.26, 0.03, matMetal, s[0], 0.02, s[1], 14)
  })

  // Microphones on boom arms
  seats.forEach((s) => {
    const dir = s[1] > 0 ? -1 : 1
    const arm = addBox(0.045, 0.045, 0.85, matDark, s[0], 1.16, s[1] + dir * 0.42)
    arm.rotation.x = dir * 0.32
    const mic = addCyl(0.05, 0.062, 0.2, matDark, s[0], 1.02, s[1] + dir * 0.74, 14)
    mic.rotation.x = dir * 0.85
    addCyl(0.058, 0.058, 0.02, matGold, s[0], 0.94, s[1] + dir * 0.8, 14)
  })

  // Three camera rigs
  const camRigs = [
    { x: 0, z: 2.9, ry: Math.PI },
    { x: -2.2, z: 1.9, ry: Math.PI - 0.62 },
    { x: 2.2, z: 1.9, ry: Math.PI + 0.62 },
  ]
  camRigs.forEach((c) => {
    addCyl(0.035, 0.035, 1.35, matMetal, c.x, 0.68, c.z, 10)
    ;[0, 2.1, 4.2].forEach((a) => {
      const leg = addCyl(0.02, 0.02, 0.8, matMetal, c.x + Math.sin(a) * 0.22, 0.33, c.z + Math.cos(a) * 0.22, 8)
      leg.rotation.z = Math.sin(a) * 0.3
      leg.rotation.x = Math.cos(a) * 0.3
    })
    const body = addBox(0.3, 0.21, 0.19, matDark, c.x, 1.45, c.z)
    body.rotation.y = c.ry
    const lensGrp = new THREE.Group()
    const lens = addCyl(0.075, 0.085, 0.26, matDark, 0, 0, -0.2, 20)
    lens.rotation.x = Math.PI / 2
    scene.remove(lens); lensGrp.add(lens)
    const ring = addCyl(0.088, 0.088, 0.03, matMetal, 0, 0, -0.33, 20)
    ring.rotation.x = Math.PI / 2
    scene.remove(ring); lensGrp.add(ring)
    lensGrp.position.set(c.x, 1.45, c.z)
    lensGrp.rotation.y = c.ry
    scene.add(lensGrp)
    const tallyMat = new THREE.MeshStandardMaterial({ color: 0xe8703a, emissive: new THREE.Color(0xe8703a), emissiveIntensity: 2.4 })
    const tally = addCyl(0.014, 0.014, 0.012, tallyMat, c.x, 1.57, c.z, 10)
    tally.rotation.x = Math.PI / 2
  })

  // Lights
  softbox(-1.9, 1.7, 0xfff2e0, 12)
  softbox(1.9, 1.7, 0xfff2e0, 12)
  softbox(0, -2.6, 0xffe9d0, 8)

  ;[-2.6, -1.3, 1.3, 2.6].forEach((x, i) => {
    const col = i % 2 ? 0xc9a76a : 0xe8703a
    addBox(0.06, 1.7, 0.06, new THREE.MeshStandardMaterial({
      color: col, emissive: new THREE.Color(col), emissiveIntensity: 2.2,
    }), x, 1.5, -D / 2 + 0.16)
    const pl = new THREE.PointLight(col, 3.2, 6, 2)
    pl.position.set(x, 1.5, -D / 2 + 0.5); scene.add(pl)
  })

  const mon = addBox(1.0, 0.58, 0.05, new THREE.MeshStandardMaterial({
    color: 0x0a0a0c, emissive: new THREE.Color(0x24303c), emissiveIntensity: 0.85,
  }), 0, 1.75, D / 2 - 0.12)
  mon.rotation.y = Math.PI
}

/** A white back wall that curves into a white floor, between plain side walls. */
function infinityRoom(scene: THREE.Scene) {
  const W = 8, D = 9, H = 3.6, R = 1.2
  const { softbox } = room(scene, W, D, H)
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, roughness: 0.95, side: THREE.DoubleSide })

  // The side profile: along the floor, up the curve, up the wall. Swept across the width.
  const profile = new THREE.Shape()
  const back = D / 2 - 0.05
  profile.moveTo(-0.5, 0.02)
  profile.lineTo(back - R, 0.02)
  profile.absarc(back - R, R + 0.02, R, -Math.PI / 2, 0, false)
  profile.lineTo(back, H)
  const pts = profile.getPoints(24)
  const pos: number[] = [], idx: number[] = []
  pts.forEach((p) => { pos.push(-W / 2 + 0.05, p.y, -p.x, W / 2 - 0.05, p.y, -p.x) })
  for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  scene.add(new THREE.Mesh(geo, white))

  softbox(-2.6, -0.4, 0xffffff, 16)
  softbox(2.6, -0.4, 0xffffff, 16)
}

/** Panelled walls, a microphone on a stand and a desk with two speakers. */
function audioStudio(scene: THREE.Scene) {
  const W = 6, D = 7, H = 3
  const { addBox, addCyl, softbox, matPanel, matDark, matMetal, matWood, matGold } = room(scene, W, D, H)
  for (let px = -2.5; px <= 2.5; px += 1) {
    for (let py = 0; py < 3; py++) addBox(0.88, 0.74, py % 2 ? 0.16 : 0.08, matPanel, px, 0.7 + py * 0.82, -D / 2 + 0.08)
  }
  addCyl(0.22, 0.26, 0.03, matMetal, 0, 0.02, -1.9, 24)
  addCyl(0.015, 0.015, 1.4, matMetal, 0, 0.72, -1.9, 10)
  addCyl(0.055, 0.055, 0.2, matDark, 0, 1.5, -1.9, 20)
  addCyl(0.058, 0.058, 0.02, matGold, 0, 1.4, -1.9, 20)
  addBox(2.4, 0.08, 0.8, matWood, 0, 0.76, 2.7)
  ;[-1.1, 1.1].forEach((x) => addBox(0.06, 0.74, 0.7, matDark, x, 0.37, 2.7))
  addBox(0.9, 0.52, 0.04, matDark, 0, 1.2, 2.9)
  ;[-0.85, 0.85].forEach((x) => {
    addBox(0.28, 0.44, 0.3, matDark, x, 1.02, 2.85)
    const cone = addCyl(0.09, 0.09, 0.02, matMetal, x, 0.98, 2.69, 24)
    cone.rotation.x = Math.PI / 2
  })
  softbox(-1.8, -0.6, 0xffe2bd, 9)
  softbox(1.8, 1, 0xffe2bd, 7)
}

/** One wall of solid colour, lit from both sides. */
function colorWall(scene: THREE.Scene) {
  const W = 7, D = 8, H = 3.2
  const { addBox, addCyl, softbox, matWood, matMetal } = room(scene, W, D, H)
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8703a, roughness: 0.9 })
  addBox(W - 0.1, H, 0.04, paint, 0, H / 2, -D / 2 + 0.05)
  addBox(W - 0.1, 0.02, 2.2, paint, 0, 0.02, -D / 2 + 1.1)
  addCyl(0.2, 0.2, 0.05, matWood, 0, 0.66, -2.5, 28)
  addCyl(0.025, 0.025, 0.64, matMetal, 0, 0.33, -2.5, 10)
  addCyl(0.17, 0.17, 0.02, matMetal, 0, 0.04, -2.5, 24)
  softbox(-2.5, -1, 0xffffff, 14)
  softbox(2.5, -1, 0xffffff, 14)
}

export const SPACE_MODELS: Record<SpaceSlug, SpaceModel> = {
  'infinity-room': {
    build: infinityRoom,
    startYaw: 0,
    views: [
      { label: 'Backdrop', yaw: 0, pitch: -0.05, fov: 62 },
      { label: 'Whole Space', yaw: 0, pitch: -0.1, fov: 86 },
    ],
  },
  'audio-studio': {
    build: audioStudio,
    startYaw: 0,
    views: [
      { label: 'Microphone', yaw: 0, pitch: -0.04, fov: 52 },
      { label: 'Desk', yaw: Math.PI, pitch: -0.1, fov: 62 },
    ],
  },
  'podcast-space': {
    build: podcastSpace,
    startYaw: Math.PI,
    views: [
      { label: 'Host seat', yaw: Math.PI * 0.72, pitch: -0.05, fov: 62 },
      { label: 'Guest side', yaw: Math.PI * 1.28, pitch: -0.05, fov: 62 },
      { label: 'Camera wall', yaw: 0, pitch: 0.02, fov: 66 },
      { label: 'Whole Space', yaw: Math.PI, pitch: -0.06, fov: 84 },
    ],
  },
  'color-wall': {
    build: colorWall,
    startYaw: 0,
    views: [
      { label: 'The wall', yaw: 0, pitch: -0.04, fov: 60 },
      { label: 'Whole Space', yaw: 0, pitch: -0.08, fov: 86 },
    ],
  },
}
