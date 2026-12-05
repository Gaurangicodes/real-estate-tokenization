import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Html, OrbitControls } from '@react-three/drei'
import { TOUCH, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'

interface FloorProps {
  floorNumber: number
  selected: boolean
  hovered: boolean
  hasAvailableUnits: boolean
  onHover: (floorNumber: number | null) => void
  onSelect: (floorNumber: number) => void
}

function Floor({
  floorNumber,
  selected,
  hovered,
  hasAvailableUnits,
  onHover,
  onSelect,
}: FloorProps) {
  const y = floorNumber * 0.42

  const color = selected
    ? '#B69A70'
    : hovered
    ? '#C9D6D8'
    : hasAvailableUnits
    ? '#DCE4E5'
    : '#C3C7C5'

  return (
    <group position={[0, y, 0]}>
      {/* Main floor plate */}
      <mesh
        onClick={(event) => {
          event.stopPropagation()
          onSelect(floorNumber)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'pointer'
          onHover(floorNumber)
        }}
        onPointerOut={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'auto'
          onHover(null)
        }}
      >
        <boxGeometry args={[2.8, 0.34, 2.1]} />
        <meshStandardMaterial
          color={color}
          emissive={selected ? '#8B7355' : hovered ? '#54686B' : '#000000'}
          emissiveIntensity={selected ? 0.35 : hovered ? 0.14 : 0}
          metalness={0.18}
          roughness={0.55}
        />
      </mesh>

      {/* Subtle slab divider edge */}
      <mesh position={[0, -0.18, 0]}>
        <boxGeometry args={[2.88, 0.04, 2.18]} />
        <meshStandardMaterial color="#8F9795" metalness={0.25} roughness={0.6} />
      </mesh>

      {hovered && (
        <Html position={[1.75, 0.05, 0]} center distanceFactor={10}>
          <div className="pointer-events-none whitespace-nowrap border border-[#DADBD6] bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#252B2D] shadow-sm">
            Floor {String(floorNumber).padStart(2, '0')}
          </div>
        </Html>
      )}
    </group>
  )
}

interface BuildingProps {
  floorsCount: number
  selectedFloor: number
  availableFloors: Set<number>
  onSelectFloor: (floorNumber: number) => void
}

function Building({
  floorsCount,
  selectedFloor,
  availableFloors,
  onSelectFloor,
}: BuildingProps) {
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null)
  const floors = useMemo(
    () => Array.from({ length: floorsCount }, (_, i) => i + 1),
    [floorsCount]
  )
  const totalHeight = floorsCount * 0.42
  const columnHeight = totalHeight + 0.2
  const columnCenterY = columnHeight / 2

  const columnOffsets: [number, number][] = [
    [-1.42, -1.07],
    [1.42, -1.07],
    [-1.42, 1.07],
    [1.42, 1.07],
  ]

  return (
    <group>
      {/* Stone podium base */}
      <mesh position={[0, -0.15, 0]}>
        <boxGeometry args={[3.6, 0.3, 2.9]} />
        <meshStandardMaterial color="#C9C5BB" roughness={0.8} />
      </mesh>

      {/* Entrance canopy */}
      <mesh position={[0, 0.18, 1.35]}>
        <boxGeometry args={[1.6, 0.08, 0.55]} />
        <meshStandardMaterial color="#8B7355" metalness={0.4} roughness={0.4} />
      </mesh>

      {/* Vertical structural corner columns */}
      {columnOffsets.map(([x, z], idx) => (
        <mesh key={idx} position={[x, columnCenterY, z]}>
          <boxGeometry args={[0.1, columnHeight, 0.1]} />
          <meshStandardMaterial color="#586366" metalness={0.35} roughness={0.5} />
        </mesh>
      ))}

      {/* Clickable floors */}
      {floors.map((floorNumber) => (
        <Floor
          key={floorNumber}
          floorNumber={floorNumber}
          selected={selectedFloor === floorNumber}
          hovered={hoveredFloor === floorNumber}
          hasAvailableUnits={availableFloors.has(floorNumber)}
          onHover={setHoveredFloor}
          onSelect={onSelectFloor}
        />
      ))}

      {/* Roof parapet and mechanical crown */}
      <mesh position={[0, totalHeight + 0.25, 0]}>
        <boxGeometry args={[2.95, 0.14, 2.25]} />
        <meshStandardMaterial color="#677274" metalness={0.25} roughness={0.6} />
      </mesh>
      <mesh position={[0, totalHeight + 0.42, -0.15]}>
        <boxGeometry args={[1.5, 0.22, 1.1]} />
        <meshStandardMaterial color="#8A9496" metalness={0.3} roughness={0.5} />
      </mesh>
    </group>
  )
}

function CameraRig({
  selectedFloor,
  controlsRef,
}: {
  selectedFloor: number
  controlsRef: React.RefObject<OrbitControlsImpl | null>
}) {
  const targetVec = useRef(new Vector3(0, 2.8, 0))
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  )

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls) return
    const desiredY = Math.max(1.2, selectedFloor * 0.42)
    targetVec.current.set(0, desiredY, 0)
    if (reducedMotion) {
      controls.target.copy(targetVec.current)
    } else {
      controls.target.lerp(targetVec.current, Math.min(1, delta * 3.5))
    }
    controls.update()
  })

  return null
}

interface BuildingSceneProps {
  floorsCount?: number
  selectedFloor: number
  availableFloors?: number[]
  onSelectFloor: (floorNumber: number) => void
}

export default function BuildingScene({
  floorsCount = 14,
  selectedFloor,
  availableFloors,
  onSelectFloor,
}: BuildingSceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const availableSet = useMemo(
    () =>
      new Set(
        availableFloors && availableFloors.length > 0
          ? availableFloors
          : Array.from({ length: floorsCount }, (_, i) => i + 1)
      ),
    [availableFloors, floorsCount]
  )

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [])

  return (
    <div className="h-full min-h-[360px] w-full">
      <Canvas
        camera={{ position: [8.8, 7.6, 10.8], fov: 42 }}
        dpr={[1, 1.5]}
        shadows={false}
        fallback={
          <div className="flex h-full min-h-[360px] items-center justify-center bg-[#E8E7E1] p-6 text-center">
            <div>
              <p className="font-semibold text-[#252B2D]">
                3D view unavailable
              </p>
              <p className="mt-2 text-sm text-[#737A7D]">
                Your browser or device does not support WebGL. Use the accessible floor list to inspect floors and units.
              </p>
            </div>
          </div>
        }
      >
        <color attach="background" args={['#E8E7E1']} />
        <ambientLight intensity={1.15} />
        <directionalLight position={[6, 10, 6]} intensity={1.9} />
        <directionalLight position={[-5, 4, -4]} intensity={0.6} />

        <Suspense fallback={null}>
          <Building
            floorsCount={floorsCount}
            selectedFloor={selectedFloor}
            availableFloors={availableSet}
            onSelectFloor={onSelectFloor}
          />
          <Environment preset="city" />
        </Suspense>

        <CameraRig selectedFloor={selectedFloor} controlsRef={controlsRef} />

        <OrbitControls
          ref={controlsRef}
          target={[0, 2.8, 0]}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          rotateSpeed={0.7}
          minDistance={6.5}
          maxDistance={19}
          minPolarAngle={0.45}
          maxPolarAngle={1.48}
          touches={{
            ONE: TOUCH.ROTATE,
            TWO: TOUCH.DOLLY_ROTATE,
          }}
        />
      </Canvas>
    </div>
  )
}
