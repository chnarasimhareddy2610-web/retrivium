import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Line } from "@react-three/drei";
import * as THREE from "three";
import CampusHeroFallback from "./CampusHeroFallback";

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LowPolyBuilding({ position, size, color, accentColor = "#3FD8E8", roof = false }) {
  const [w, h, d] = size;
  return (
    <group position={[position[0], h / 2, position[2]]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.62} metalness={0.18} />
      </mesh>
      {/* Subtle architectural light band */}
      <mesh position={[0, h * 0.12, 0]}>
        <boxGeometry args={[w + 0.03, 0.09, d + 0.03]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={0.45}
          roughness={0.3}
        />
      </mesh>
      {roof && (
        <mesh position={[0, h / 2 + 0.16, 0]}>
          <coneGeometry args={[Math.max(w, d) * 0.65, 0.34, 4]} />
          <meshStandardMaterial color="#1E2D52" roughness={0.55} metalness={0.2} />
        </mesh>
      )}
    </group>
  );
}

function FloatingItem({ position, children, speed = 1.6 }) {
  return (
    <Float speed={speed} rotationIntensity={0.35} floatIntensity={0.35}>
      <group position={position}>{children}</group>
    </Float>
  );
}

function FloatingCampusItems() {
  return (
    <>
      {/* Backpack near Library */}
      <FloatingItem position={[-2.1, 1.8, -0.7]} speed={1.5}>
        <mesh>
          <boxGeometry args={[0.26, 0.32, 0.16]} />
          <meshStandardMaterial color="#2563EB" roughness={0.45} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.04, 0.09]}>
          <boxGeometry args={[0.18, 0.14, 0.05]} />
          <meshStandardMaterial color="#5B93FF" roughness={0.4} />
        </mesh>
      </FloatingItem>

      {/* Phone near Classrooms */}
      <FloatingItem position={[2.2, 1.85, -1.0]} speed={1.8}>
        <mesh rotation={[0.2, -0.4, 0.15]}>
          <boxGeometry args={[0.16, 0.28, 0.03]} />
          <meshStandardMaterial
            color="#3FD8E8"
            emissive="#3FD8E8"
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>
      </FloatingItem>

      {/* Wallet near Cafeteria */}
      <FloatingItem position={[0.1, 1.55, 1.75]} speed={1.4}>
        <mesh rotation={[0.3, 0.5, -0.1]}>
          <boxGeometry args={[0.24, 0.16, 0.06]} />
          <meshStandardMaterial color="#F2A93B" roughness={0.5} metalness={0.15} />
        </mesh>
      </FloatingItem>

      {/* Keys near Hostels */}
      <FloatingItem position={[-2.0, 1.6, 1.4]} speed={2.0}>
        <group rotation={[0.4, 0.2, 0.3]}>
          <mesh>
            <torusGeometry args={[0.09, 0.022, 8, 18]} />
            <meshStandardMaterial color="#EAF0FB" metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[0.13, -0.02, 0]}>
            <boxGeometry args={[0.16, 0.035, 0.02]} />
            <meshStandardMaterial color="#EAF0FB" metalness={0.7} roughness={0.25} />
          </mesh>
        </group>
      </FloatingItem>

      {/* Headphones near Common Area */}
      <FloatingItem position={[2.1, 1.7, 1.3]} speed={1.7}>
        <group rotation={[0.1, -0.4, 0.1]}>
          <mesh>
            <torusGeometry args={[0.14, 0.024, 8, 18, Math.PI]} />
            <meshStandardMaterial color="#5B93FF" roughness={0.35} metalness={0.4} />
          </mesh>
          <mesh position={[-0.14, -0.03, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.05, 12]} />
            <meshStandardMaterial color="#3FD8E8" roughness={0.3} />
          </mesh>
          <mesh position={[0.14, -0.03, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.05, 12]} />
            <meshStandardMaterial color="#3FD8E8" roughness={0.3} />
          </mesh>
        </group>
      </FloatingItem>
    </>
  );
}

function ReturnPathArc({ sequenceStage, onStageChange }) {
  const start = useMemo(() => new THREE.Vector3(-2.1, 1.05, -0.9), []);
  const mid = useMemo(() => new THREE.Vector3(0.05, 2.85, 0.25), []);
  const end = useMemo(() => new THREE.Vector3(2.15, 0.95, 1.35), []);

  const allPoints = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    return curve.getPoints(48);
  }, [start, mid, end]);

  const progressRef = useRef(0);
  const [drawRatio, setDrawRatio] = useState(0);
  const lastStageRef = useRef(sequenceStage);

  useEffect(() => {
    if (sequenceStage === "lost") {
      progressRef.current = 0;
      lastStageRef.current = "lost";
    }
  }, [sequenceStage]);

  useFrame((_, delta) => {
    progressRef.current = Math.min(1.4, progressRef.current + delta * 0.42);
    const p = progressRef.current;

    const nextRatio = Math.min(1, Math.max(0, (p - 0.18) / 0.72));
    if (Math.abs(nextRatio - drawRatio) > 0.025 || (nextRatio === 1 && drawRatio !== 1)) {
      setDrawRatio(nextRatio);
    }

    if (p >= 0.95 && lastStageRef.current !== "recovered") {
      lastStageRef.current = "recovered";
      onStageChange?.("recovered");
    } else if (p >= 0.2 && p < 0.95 && lastStageRef.current !== "matched") {
      lastStageRef.current = "matched";
      onStageChange?.("matched");
    }
  });

  const visibleCount = Math.max(2, Math.floor(allPoints.length * drawRatio));
  const visiblePoints = allPoints.slice(0, visibleCount);

  return (
    <group>
      {/* Lost Origin Pin */}
      <mesh position={[start.x, start.y, start.z]}>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshStandardMaterial color="#F2A93B" emissive="#F2A93B" emissiveIntensity={0.8} />
      </mesh>

      {/* Guide track */}
      <Line points={allPoints} color="#2A3656" lineWidth={1.5} dashed dashSize={0.18} gapSize={0.12} />

      {/* Luminous Return Path */}
      {drawRatio > 0.01 && (
        <Line points={visiblePoints} color="#3FD8E8" lineWidth={3.2} />
      )}

      {/* Found / Home Answer Pin */}
      <mesh
        position={[end.x, end.y, end.z]}
        scale={sequenceStage === "recovered" ? 1.15 : 0.7}
      >
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial
          color={sequenceStage === "recovered" ? "#2FBF8A" : "#3FD8E8"}
          emissive={sequenceStage === "recovered" ? "#2FBF8A" : "#3FD8E8"}
          emissiveIntensity={sequenceStage === "recovered" ? 0.9 : 0.25}
        />
      </mesh>
    </group>
  );
}

function ParallaxRig({ pointerRef, children }) {
  const rigRef = useRef(null);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;
    const px = pointerRef.current?.x || 0;
    const py = pointerRef.current?.y || 0;
    const targetRotY = px * 0.09;
    const targetRotX = -py * 0.045;
    const alpha = Math.min(1, delta * 3.5);
    rig.rotation.y += (targetRotY - rig.rotation.y) * alpha;
    rig.rotation.x += (targetRotX - rig.rotation.x) * alpha;
  });

  return <group ref={rigRef}>{children}</group>;
}

function CampusScene({ sequenceKey, sequenceStage, onStageChange, pointerRef }) {
  return (
    <>
      <color attach="background" args={["#0A1020"]} />
      <fog attach="fog" args={["#0A1020", 8, 19]} />

      <ambientLight intensity={0.85} color="#CBE0FF" />
      <directionalLight position={[5, 8, 5]} intensity={1.35} color="#EAF0FB" />
      <pointLight position={[-2.5, 3, -1]} intensity={1.6} color="#5B93FF" />
      <pointLight position={[2.2, 2.5, 1.5]} intensity={1.8} color="#3FD8E8" />

      <ParallaxRig pointerRef={pointerRef}>
        {/* Ground Base */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
          <cylinderGeometry args={[4.8, 5.1, 0.14, 32]} />
          <meshStandardMaterial color="#121A2E" roughness={0.85} metalness={0.12} />
        </mesh>
        <gridHelper args={[8.4, 14, "#2A3656", "#1A2440"]} position={[0, 0.06, 0]} />

        {/* Five Low-Poly Campus Buildings */}
        <LowPolyBuilding position={[-2.15, 0, -1.0]} size={[1.3, 1.15, 1.0]} color="#1A2748" accentColor="#5B93FF" />
        <LowPolyBuilding position={[2.2, 0, -1.1]} size={[1.45, 0.95, 0.95]} color="#1D2B50" accentColor="#F2A93B" />
        <LowPolyBuilding position={[0.05, 0, 1.75]} size={[1.4, 0.65, 0.9]} color="#192544" accentColor="#5B93FF" />
        <LowPolyBuilding position={[-2.1, 0, 1.45]} size={[1.05, 1.25, 0.95]} color="#182340" accentColor="#5B93FF" />
        <LowPolyBuilding position={[2.15, 0, 1.35]} size={[1.15, 0.85, 1.05]} color="#153242" accentColor="#3FD8E8" roof />

        <FloatingCampusItems />
        <ReturnPathArc
          key={sequenceKey}
          sequenceStage={sequenceStage}
          onStageChange={onStageChange}
        />
      </ParallaxRig>
    </>
  );
}

/**
 * Lazy-loaded 3D low-poly campus hero with pixel ratio capped at 1.5,
 * offscreen/hidden tab pause, gentle pointer parallax, and WebGL fallback.
 */
export default function CampusHero3D({
  sequenceKey,
  sequenceStage,
  onStageChange,
}) {
  const hostRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(
    typeof document === "undefined" ? true : document.visibilityState === "visible",
  );

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", onVisibility);

    let observer;
    if (typeof IntersectionObserver !== "undefined" && hostRef.current) {
      observer = new IntersectionObserver(
        ([entry]) => setInView(Boolean(entry?.isIntersecting)),
        { threshold: 0.08 },
      );
      observer.observe(hostRef.current);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      observer?.disconnect();
    };
  }, []);

  const handlePointerMove = (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    const rect = hostRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    pointerRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  const active = inView && tabVisible;

  return (
    <WebGLErrorBoundary fallback={<CampusHeroFallback stage={sequenceStage} />}>
      <div
        ref={hostRef}
        data-shatter-ignore="true"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="w-full h-[320px] sm:h-[380px] lg:h-[430px] rounded-[22px] bg-[#0A1020] border border-[#2A3656] overflow-hidden relative shadow-2xl"
      >
        <Canvas
          dpr={[1, 1.5]}
          frameloop={active ? "always" : "never"}
          camera={{ position: [0, 4.4, 7.2], fov: 40, near: 0.1, far: 45 }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          onCreated={({ camera }) => {
            camera.lookAt(0, 0.55, 0);
          }}
        >
          <CampusScene
            sequenceKey={sequenceKey}
            sequenceStage={sequenceStage}
            onStageChange={onStageChange}
            pointerRef={pointerRef}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
