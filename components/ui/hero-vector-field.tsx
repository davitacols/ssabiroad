"use client"

import { useMemo, useRef } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import * as THREE from "three"

// Standard-normal sample (Box–Muller) — used to scatter points into soft clusters.
function gaussian(): number {
  let u = 0
  let v = 0
  while (u === 0) u = Math.random()
  while (v === 0) v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function VectorCloud() {
  const ref = useRef<THREE.Points>(null!)

  const { geometry, material } = useMemo(() => {
    const COUNT = 2800
    const CLUSTERS = 8
    const centers = Array.from({ length: CLUSTERS }, () => [
      gaussian() * 1.15,
      gaussian() * 1.15,
      gaussian() * 1.15,
    ])

    const positions = new Float32Array(COUNT * 3)
    const colors = new Float32Array(COUNT * 3)
    const blue = new THREE.Color("#1B4DFF")
    const ink = new THREE.Color("#2b303b")

    for (let i = 0; i < COUNT; i++) {
      const c = centers[Math.floor(Math.random() * CLUSTERS)]
      positions[i * 3] = c[0] + gaussian() * 0.34
      positions[i * 3 + 1] = c[1] + gaussian() * 0.34
      positions[i * 3 + 2] = c[2] + gaussian() * 0.34
      const col = Math.random() < 0.36 ? blue : ink
      colors[i * 3] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))

    const material = new THREE.PointsMaterial({
      size: 0.045,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      sizeAttenuation: true,
      depthWrite: false,
    })

    return { geometry, material }
  }, [])

  useFrame((_, dt) => {
    if (!ref.current) return
    ref.current.rotation.y += dt * 0.085
    ref.current.rotation.x = Math.sin(Date.now() * 0.0001) * 0.18
  })

  return <points ref={ref} geometry={geometry} material={material} />
}

export default function HeroVectorField() {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 45 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
    >
      <VectorCloud />
    </Canvas>
  )
}
