import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import {
  computeVoronoiShards,
  generateCrackSegments,
} from "../../lib/glassShatter/voronoiFracture";
import {
  playGlassReassembleSound,
  playGlassShatterSound,
} from "../../lib/glassShatter/glassAudio";

const FRONT_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRONT_FRAGMENT_SHADER = `
  uniform sampler2D uMap;
  uniform float uFracture;
  uniform float uDepthFade;

  varying vec2 vUv;
  varying vec3 vWorldNormal;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    vec3 n = normalize(vWorldNormal);

    if (!gl_FrontFacing) {
      n = -n;
      vec3 backBase = mix(tex.rgb * 0.45, vec3(0.68, 0.84, 1.0), 0.38);
      float backFresnel = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 1.6);
      vec3 backColor = backBase + vec3(0.32, 0.48, 0.68) * backFresnel * uFracture;
      gl_FragColor = vec4(backColor * uDepthFade, tex.a);
      return;
    }

    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    float tilt = 1.0 - clamp(abs(n.z), 0.0, 1.0);
    float fresnel = pow(tilt, 1.75);

    vec3 lightDir1 = normalize(vec3(0.45, 0.65, 0.72));
    vec3 lightDir2 = normalize(vec3(-0.55, -0.35, 0.78));
    float spec1 = pow(max(dot(reflect(-lightDir1, n), viewDir), 0.0), 22.0);
    float spec2 = pow(max(dot(reflect(-lightDir2, n), viewDir), 0.0), 16.0);

    vec3 glassTint = vec3(0.84, 0.93, 1.0);
    vec3 color = tex.rgb * uDepthFade;
    color = mix(color, glassTint, fresnel * 0.28 * uFracture);
    color += vec3(1.0, 0.99, 0.98) * (spec1 * 0.55 + spec2 * 0.25) * uFracture * (0.25 + tilt * 0.75);

    gl_FragColor = vec4(color, tex.a);
  }
`;

const PARTICLE_VERTEX_SHADER = `
  attribute float aSize;
  uniform float uOpacity;
  varying float vOpacity;

  void main() {
    vOpacity = uOpacity;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (360.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAGMENT_SHADER = `
  varying float vOpacity;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.05, d) * vOpacity;
    gl_FragColor = vec4(0.86, 0.94, 1.0, alpha);
  }
`;

function pickShardCount(width) {
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  if (width < 640) return cores <= 4 ? 44 : 54;
  if (width < 1024) return cores <= 4 ? 64 : 76;
  return cores <= 4 ? 82 : 104;
}

function buildShardMeshData(shard, width, height, thickness = 6) {
  const verts = shard.vertices;
  const [cx, cy] = shard.centroid;
  const halfT = thickness * 0.5;
  const n = verts.length;

  // Front face triangle fan (CCW in Three.js world space -> +Z normal)
  const frontPositions = [];
  const frontNormals = [];
  const frontUvs = [];

  const localVerts = verts.map(([vx, vy]) => [vx - cx, -(vy - cy)]);
  const uvs = verts.map(([vx, vy]) => [vx / width, 1 - vy / height]);

  const centerU = cx / width;
  const centerV = 1 - cy / height;

  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    const [x1, y1] = localVerts[i];
    const [x2, y2] = localVerts[next];
    const [u1, v1] = uvs[i];
    const [u2, v2] = uvs[next];

    frontPositions.push(0, 0, halfT, x2, y2, halfT, x1, y1, halfT);
    frontNormals.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    frontUvs.push(centerU, centerV, u2, v2, u1, v1);
  }

  const frontGeo = new THREE.BufferGeometry();
  frontGeo.setAttribute("position", new THREE.Float32BufferAttribute(frontPositions, 3));
  frontGeo.setAttribute("normal", new THREE.Float32BufferAttribute(frontNormals, 3));
  frontGeo.setAttribute("uv", new THREE.Float32BufferAttribute(frontUvs, 2));

  // Extruded bevel side edges for realistic 3D glass thickness
  const sidePositions = [];
  const sideNormals = [];
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    const [x1, y1] = localVerts[i];
    const [x2, y2] = localVerts[next];
    const dx = verts[next][0] - verts[i][0];
    const dy = verts[next][1] - verts[i][1];
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const enx = dy / len;
    const eny = dx / len;

    sidePositions.push(
      x1, y1, halfT,
      x2, y2, halfT,
      x2, y2, -halfT,
      x1, y1, halfT,
      x2, y2, -halfT,
      x1, y1, -halfT,
    );
    for (let k = 0; k < 6; k += 1) {
      sideNormals.push(enx, eny, 0);
    }
  }

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute("position", new THREE.Float32BufferAttribute(sidePositions, 3));
  sideGeo.setAttribute("normal", new THREE.Float32BufferAttribute(sideNormals, 3));

  return { frontGeo, sideGeo };
}

function drawCracksOnCanvas(canvas, cracks, impactX, impactY, width, height, dpr) {
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  // Subtle impact focal glow
  const glow = ctx.createRadialGradient(impactX, impactY, 1, impactX, impactY, 110);
  glow.addColorStop(0, "rgba(255, 255, 255, 0.85)");
  glow.addColorStop(0.28, "rgba(186, 230, 253, 0.32)");
  glow.addColorStop(1, "rgba(186, 230, 253, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(impactX, impactY, 110, 0, Math.PI * 2);
  ctx.fill();

  for (const seg of cracks) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.strokeStyle = `rgba(11, 28, 48, ${0.42 * seg.strength})`;
    ctx.lineWidth = 1.6 * seg.strength;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * seg.strength})`;
    ctx.lineWidth = 0.9 * seg.strength;
    ctx.stroke();
  }

  ctx.restore();
}

function run2DFallbackAnimation({
  canvas,
  crackCanvas,
  backdropEl,
  capturedCanvas,
  shards,
  width,
  height,
  dpr,
  muted,
  onComplete,
}) {
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    onComplete();
    return () => {};
  }

  const states = shards.map((shard) => {
    const proximity = Math.exp(-shard.distNorm * 2.8);
    const burst = (60 + 340 * proximity) * (0.75 + Math.random() * 0.55);
    return {
      shard,
      progress: 0,
      tx: shard.dir[0] * burst,
      ty: shard.dir[1] * burst,
      gravity: 40 + 200 * (0.3 + 0.7 * proximity),
      rot: (Math.random() - 0.5) * (0.35 + 1.8 * proximity),
      scaleDrop: 1 - (0.04 + 0.16 * proximity),
      stagger: shard.distNorm * 0.12,
    };
  });

  const renderFrame = () => {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const st of states) {
      const p = st.progress;
      const [cx, cy] = st.shard.centroid;
      const dx = st.tx * p;
      const dy = st.ty * p + st.gravity * p * p;
      const scale = 1 - (1 - st.scaleDrop) * p;
      const angle = st.rot * p;

      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);

      ctx.beginPath();
      st.shard.vertices.forEach(([vx, vy], idx) => {
        if (idx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(capturedCanvas, 0, 0, width, height);
      ctx.restore();

      if (p > 0.01) {
        ctx.strokeStyle = `rgba(219, 234, 254, ${Math.min(0.8, p * 1.4)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  };

  renderFrame();
  playGlassShatterSound({ muted });

  let soundPlayedBack = false;
  const tl = gsap.timeline({
    onUpdate: renderFrame,
    onComplete,
  });

  if (crackCanvas) {
    tl.fromTo(crackCanvas, { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0);
    tl.to(crackCanvas, { opacity: 0, duration: 0.35, ease: "power2.out" }, 0.25);
  }
  if (backdropEl) {
    tl.fromTo(backdropEl, { opacity: 0 }, { opacity: 0.92, duration: 0.35 }, 0.03);
  }

  states.forEach((st) => {
    tl.to(st, { progress: 1, duration: 1.0, ease: "power3.out" }, 0.04 + st.stagger);
  });

  const reassembleStart = 1.55;
  states.forEach((st) => {
    tl.to(
      st,
      {
        progress: 0,
        duration: 1.0,
        ease: "expo.inOut",
        onStart: () => {
          if (!soundPlayedBack) {
            soundPlayedBack = true;
            playGlassReassembleSound({ muted });
          }
        },
      },
      reassembleStart + (1 - st.shard.distNorm) * 0.08,
    );
  });

  if (backdropEl) {
    tl.to(backdropEl, { opacity: 0, duration: 0.55, ease: "power2.in" }, reassembleStart + 0.45);
  }

  return () => {
    tl.kill();
  };
}

export default function GlassShatterStage({ session, muted, onComplete }) {
  const containerRef = useRef(null);
  const backdropRef = useRef(null);
  const canvasHostRef = useRef(null);
  const crackCanvasRef = useRef(null);

  useEffect(() => {
    if (!session?.capturedCanvas) return undefined;

    const { capturedCanvas, impactX, impactY, width, height } = session;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const shardCount = pickShardCount(width);

    const shards = computeVoronoiShards({
      width,
      height,
      impactX,
      impactY,
      shardCount,
    });

    const cracks = generateCrackSegments({
      shards,
      impactX,
      impactY,
      maxRadius: Math.hypot(width, height) * 0.55,
    });

    if (crackCanvasRef.current) {
      drawCracksOnCanvas(crackCanvasRef.current, cracks, impactX, impactY, width, height, dpr);
    }

    const host = canvasHostRef.current;
    if (!host) {
      onComplete();
      return undefined;
    }

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      renderer = null;
    }

    // Graceful 2D Canvas fallback when WebGL context cannot be created
    if (!renderer) {
      const fallbackCanvas = document.createElement("canvas");
      fallbackCanvas.className = "w-full h-full block";
      host.appendChild(fallbackCanvas);
      const cleanupFallback = run2DFallbackAnimation({
        canvas: fallbackCanvas,
        crackCanvas: crackCanvasRef.current,
        backdropEl: backdropRef.current,
        capturedCanvas,
        shards,
        width,
        height,
        dpr,
        muted,
        onComplete,
      });
      return () => {
        cleanupFallback();
        if (fallbackCanvas.parentNode === host) {
          host.removeChild(fallbackCanvas);
        }
      };
    }

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fov = 45;
    const camZ = height / (2 * Math.tan((fov * Math.PI) / 360));
    const camera = new THREE.PerspectiveCamera(fov, width / height, 1, camZ * 8);
    camera.position.set(0, 0, camZ);
    camera.lookAt(0, 0, 0);

    const texture = new THREE.CanvasTexture(capturedCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    const sideMaterial = new THREE.MeshBasicMaterial({
      color: 0xd6eaff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });

    const disposableGeometries = [];
    const disposableMaterials = [sideMaterial];

    const shardEntries = shards.map((shard) => {
      const { frontGeo, sideGeo } = buildShardMeshData(shard, width, height, 7);
      disposableGeometries.push(frontGeo, sideGeo);

      const frontMat = new THREE.ShaderMaterial({
        vertexShader: FRONT_VERTEX_SHADER,
        fragmentShader: FRONT_FRAGMENT_SHADER,
        uniforms: {
          uMap: { value: texture },
          uFracture: { value: 0 },
          uDepthFade: { value: 1 },
        },
        transparent: true,
        side: THREE.DoubleSide,
      });
      disposableMaterials.push(frontMat);

      const group = new THREE.Group();
      const baseX = shard.centroid[0] - width * 0.5;
      const baseY = height * 0.5 - shard.centroid[1];
      group.position.set(baseX, baseY, 0);

      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      const sideMesh = new THREE.Mesh(sideGeo, sideMaterial);
      group.add(frontMesh);
      group.add(sideMesh);
      scene.add(group);

      // Physics parameters weighted strongly by proximity to cursor impact
      const proximity = Math.exp(-shard.distNorm * 3.1);
      const burst = (55 + 460 * proximity) * (0.78 + Math.random() * 0.55);
      const swirl = (Math.random() - 0.5) * 0.35;
      const cosS = Math.cos(swirl);
      const sinS = Math.sin(swirl);
      const dirX = shard.dir[0] * cosS - shard.dir[1] * sinS;
      const dirY = -(shard.dir[0] * sinS + shard.dir[1] * cosS);

      const zKick =
        (Math.random() > 0.35 ? -1 : 1) *
        (28 + 340 * proximity) *
        (0.65 + Math.random() * 0.7);
      const gravityDrop = 35 + 240 * (0.3 + 0.7 * proximity);

      const spinScale = 0.25 + 2.75 * proximity;
      const rotX = (Math.random() - 0.5) * 2.2 * spinScale;
      const rotY = (Math.random() - 0.5) * 2.6 * spinScale;
      const rotZ = (Math.random() - 0.5) * 1.4 * spinScale;

      return {
        group,
        frontMat,
        baseX,
        baseY,
        vx: dirX * burst,
        vy: dirY * burst,
        vz: zKick,
        gravityDrop,
        rotX,
        rotY,
        rotZ,
        stagger: shard.distNorm * 0.13,
        progress: 0,
        driftPhase: Math.random() * Math.PI * 2,
      };
    });

    // Secondary glass micro-debris particle spray
    const particleCount = 90;
    const pBasePos = new Float32Array(particleCount * 3);
    const pPositions = new Float32Array(particleCount * 3);
    const pSizes = new Float32Array(particleCount);
    const pVel = [];
    const worldImpactX = impactX - width * 0.5;
    const worldImpactY = height * 0.5 - impactY;

    for (let i = 0; i < particleCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 24;
      const px = worldImpactX + Math.cos(a) * r;
      const py = worldImpactY + Math.sin(a) * r;
      pBasePos[i * 3] = px;
      pBasePos[i * 3 + 1] = py;
      pBasePos[i * 3 + 2] = 6;
      pPositions[i * 3] = px;
      pPositions[i * 3 + 1] = py;
      pPositions[i * 3 + 2] = 6;
      pSizes[i] = 2.2 + Math.random() * 5.2;

      const speed = 120 + Math.random() * 440;
      pVel.push({
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed + 70,
        vz: (Math.random() - 0.25) * 260,
        gravity: 280 + Math.random() * 260,
      });
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute("aSize", new THREE.BufferAttribute(pSizes, 1));
    disposableGeometries.push(particleGeo);

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      uniforms: { uOpacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposableMaterials.push(particleMat);

    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const camShake = { x: 0, y: 0, z: 0 };
    const debrisState = { progress: 0, opacity: 0 };

    // Handle window resizing smoothly during active animation
    const handleResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      if (!nw || !nh) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    const startClock = performance.now();

    const renderLoop = () => {
      const elapsed = (performance.now() - startClock) * 0.001;

      for (const entry of shardEntries) {
        const p = entry.progress;
        const drift = p > 0.02 ? Math.sin(elapsed * 2.2 + entry.driftPhase) * 3.5 * p : 0;

        entry.group.position.set(
          entry.baseX + entry.vx * p,
          entry.baseY + entry.vy * p - entry.gravityDrop * p * p + drift,
          entry.vz * p,
        );
        entry.group.rotation.set(entry.rotX * p, entry.rotY * p, entry.rotZ * p);

        entry.frontMat.uniforms.uFracture.value = Math.min(1, p * 2.4);
        const zDepthNorm = Math.max(0, -entry.vz * p) / 480;
        entry.frontMat.uniforms.uDepthFade.value = Math.max(0.56, 1 - zDepthNorm * 0.42);
      }

      if (debrisState.opacity > 0.001) {
        const dp = debrisState.progress;
        const posAttr = particleGeo.getAttribute("position");
        for (let i = 0; i < particleCount; i += 1) {
          const v = pVel[i];
          posAttr.setXYZ(
            i,
            pBasePos[i * 3] + v.vx * dp,
            pBasePos[i * 3 + 1] + v.vy * dp - v.gravity * dp * dp,
            pBasePos[i * 3 + 2] + v.vz * dp,
          );
        }
        posAttr.needsUpdate = true;
      }
      particleMat.uniforms.uOpacity.value = debrisState.opacity;

      camera.position.set(camShake.x, camShake.y, camZ + camShake.z);
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(renderLoop);
    };

    // Paint initial seamless frame before timeline starts
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderLoop);
    playGlassShatterSound({ muted });

    let soundPlayedBack = false;
    const tl = gsap.timeline({
      onComplete: () => {
        onComplete();
      },
    });

    // Phase 1: Impact micro-shake + spiderweb fracture flash
    tl.to(camShake, { x: 4, y: -3, z: -14, duration: 0.045, ease: "power2.out" }, 0)
      .to(camShake, { x: -3, y: 2, z: 6, duration: 0.06, ease: "power2.inOut" }, 0.045)
      .to(camShake, { x: 0, y: 0, z: 0, duration: 0.14, ease: "power2.out" }, 0.105);

    if (crackCanvasRef.current) {
      tl.fromTo(crackCanvasRef.current, { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0);
      tl.to(crackCanvasRef.current, { opacity: 0, duration: 0.36, ease: "power2.out" }, 0.24);
    }
    if (backdropRef.current) {
      tl.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 0.96, duration: 0.35 }, 0.02);
    }

    // Secondary glass debris burst
    tl.to(debrisState, { progress: 1, duration: 1.05, ease: "power2.out" }, 0.02);
    tl.fromTo(debrisState, { opacity: 0 }, { opacity: 0.95, duration: 0.06 }, 0.02);
    tl.to(debrisState, { opacity: 0, duration: 0.6, ease: "power2.in" }, 0.55);

    // Phase 2: Staggered Voronoi 3D shatter & gravity scatter
    shardEntries.forEach((entry) => {
      tl.to(
        entry,
        {
          progress: 1,
          duration: 1.05,
          ease: "power3.out",
        },
        0.04 + entry.stagger,
      );
    });

    // Phase 3 & 4: Brief scattered suspension, then magnetic reassembly back to 0
    const reassembleStart = 1.62;
    shardEntries.forEach((entry) => {
      tl.to(
        entry,
        {
          progress: 0,
          duration: 1.08,
          ease: "expo.inOut",
          onStart: () => {
            if (!soundPlayedBack) {
              soundPlayedBack = true;
              playGlassReassembleSound({ muted });
            }
          },
        },
        reassembleStart + (1 - entry.stagger / 0.13) * 0.08,
      );
    });

    if (backdropRef.current) {
      tl.to(
        backdropRef.current,
        { opacity: 0, duration: 0.55, ease: "power2.in" },
        reassembleStart + 0.52,
      );
    }

    return () => {
      tl.kill();
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);

      disposableGeometries.forEach((geo) => geo.dispose());
      disposableMaterials.forEach((mat) => mat.dispose());
      texture.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [session, muted, onComplete]);

  return (
    <div
      ref={containerRef}
      data-shatter-ignore="true"
      aria-hidden="true"
      className="fixed inset-0 z-[9999] pointer-events-auto select-none overflow-hidden"
    >
      <div
        ref={backdropRef}
        className="absolute inset-0"
        style={{
          opacity: 0,
          background: session
            ? `radial-gradient(circle at ${session.impactX}px ${session.impactY}px, #132347 0%, #070e1e 48%, #030712 100%)`
            : "#030712",
        }}
      />
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />
      <canvas
        ref={crackCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ opacity: 0 }}
      />
    </div>
  );
}
