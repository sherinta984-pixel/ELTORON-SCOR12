import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { VfxTriggerType } from '../raid/types/kabaddi';

interface ThreeVfxCanvasProps {
  eventKey: string | null;
  triggerType: VfxTriggerType;
  colorIndex?: number;
}

interface BurstShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface WaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  scale: number;
  targetScale: number;
  speed: number;
  opacity: number;
}

const PALETTES: Record<VfxTriggerType, { primary: number; bright: number }> = {
  do_or_die: { primary: 0xff3d54, bright: 0xffb38a },
  super_tackle: { primary: 0xfacc15, bright: 0x38bdf8 },
  timeout: { primary: 0x10b981, bright: 0x6ee7b7 },
  last_5_min: { primary: 0xa3e635, bright: 0xecfccb },
  last_4_min: { primary: 0x06b6d4, bright: 0xa5f3fc },
  last_3_min: { primary: 0xf97316, bright: 0xfed7aa },
  last_2_min: { primary: 0xf43f5e, bright: 0xfecdd3 },
  last_1_min: { primary: 0xef4444, bright: 0xfca5a5 },
};

const DO_OR_DIE_PALETTES: { primary: number; bright: number }[] = [
  { primary: 0xa3e635, bright: 0xecfccb }, // Acid Volt
  { primary: 0x22d3ee, bright: 0xe0f2fe }, // Electric Cyan
  { primary: 0xf43f5e, bright: 0xfbcfe8 }, // Hot Berry
  { primary: 0xf97316, bright: 0xfef08a }, // Solar Mango
  { primary: 0xa855f7, bright: 0xf3e8ff }, // Neon Grape
  { primary: 0xff2e4c, bright: 0xffb38a }, // Signal Crimson
];

function isLastMinuteTrigger(type: VfxTriggerType): boolean {
  return (
    type === 'last_5_min' ||
    type === 'last_4_min' ||
    type === 'last_3_min' ||
    type === 'last_2_min' ||
    type === 'last_1_min'
  );
}

/**
 * Persistent WebGL 3D VFX Stage (zero logo):
 * Pre-allocates geometries, materials, and renderer once on mount so triggering
 * an overlay fires 3D shockwave rings & burst shards with zero frame stall.
 */
export function ThreeVfxCanvas({ eventKey, triggerType, colorIndex }: ThreeVfxCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const triggerBurstRef = useRef<((type: VfxTriggerType, colorIdx?: number) => void) | null>(null);
  const activeModeRef = useRef<{ active: boolean; type: VfxTriggerType; colorIndex?: number }>({
    active: Boolean(eventKey),
    type: triggerType,
    colorIndex,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = 960;
    const height = 420;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 10.5);

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const flashLight = new THREE.PointLight(0xffffff, 0, 42);
    flashLight.position.set(0, 0, 6);
    scene.add(flashLight);

    const rimLight = new THREE.PointLight(PALETTES[triggerType].primary, 0, 36);
    rimLight.position.set(0, 1.4, 4);
    scene.add(rimLight);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const createWave = (tube: number, targetScale: number, speed: number): WaveRing => {
      const g = new THREE.TorusGeometry(1.1, tube, 14, 72);
      const m = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = Math.PI * 0.42;
      mesh.visible = false;
      scene.add(mesh);
      geometries.push(g);
      materials.push(m);
      return { mesh, mat: m, scale: 0.2, targetScale, speed, opacity: 0 };
    };

    const waves: WaveRing[] = [
      createWave(0.026, 2.5, 6.8),
      createWave(0.02, 2.0, 5.6),
      createWave(0.015, 1.55, 4.6),
    ];

    const shardGeo = new THREE.OctahedronGeometry(0.055, 0);
    shardGeo.scale(1.6, 0.5, 0.5);

    const matPrimary = new THREE.MeshStandardMaterial({
      color: PALETTES[triggerType].bright,
      emissive: PALETTES[triggerType].primary,
      emissiveIntensity: 1.5,
      metalness: 0.72,
      roughness: 0.22,
    });
    const matWhite = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: PALETTES[triggerType].bright,
      emissiveIntensity: 1.3,
      metalness: 0.6,
      roughness: 0.2,
    });
    geometries.push(shardGeo);
    materials.push(matPrimary, matWhite);

    const shardCount = 44;
    const shards: BurstShard[] = [];
    for (let i = 0; i < shardCount; i++) {
      const mesh = new THREE.Mesh(shardGeo, i % 3 === 0 ? matWhite : matPrimary);
      mesh.visible = false;
      scene.add(mesh);
      shards.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 99,
        maxLife: 1,
        baseScale: 0.6,
      });
    }

    let running = false;
    let animId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let anythingVisible = false;

      if (flashLight.intensity > 0.2) {
        flashLight.intensity *= Math.pow(0.06, dt);
        anythingVisible = true;
      } else {
        flashLight.intensity = 0;
      }

      if (activeModeRef.current.active) {
        rimLight.intensity += (18 - rimLight.intensity) * Math.min(1, dt * 10);
      } else {
        rimLight.intensity *= Math.pow(0.05, dt);
      }

      waves.forEach((w) => {
        if (w.opacity > 0.01) {
          w.scale += (w.targetScale - w.scale) * Math.min(1, dt * w.speed);
          w.opacity *= Math.pow(0.05, dt);
          w.mat.opacity = w.opacity;
          w.mesh.scale.set(w.scale * 1.4, w.scale * 0.85, 1);
          w.mesh.visible = true;
          anythingVisible = true;
        } else {
          w.opacity = 0;
          w.mesh.visible = false;
        }
      });

      const currentType = activeModeRef.current.type;
      const isActive = activeModeRef.current.active;
      const limitCount =
        currentType === 'timeout'
          ? 20
          : currentType === 'do_or_die'
            ? 24
            : isLastMinuteTrigger(currentType)
              ? 16
              : shardCount;

      for (let i = 0; i < shards.length; i++) {
        const p = shards[i];
        if (i >= limitCount && !p.mesh.visible) continue;

        p.life += dt;
        if (p.life >= p.maxLife) {
          if (isActive && i < limitCount) {
            p.life = 0;
            p.maxLife = 0.65 + Math.random() * 0.85;
            p.mesh.position.set(
              (Math.random() - 0.5) * 6.4,
              -0.75 + Math.random() * 0.75,
              (Math.random() - 0.5) * 0.8
            );
            p.vel.set(
              (Math.random() - 0.5) * 0.75,
              currentType === 'do_or_die'
                ? 0.8 + Math.random() * 1.4
                : 0.4 + Math.random() * 0.8,
              0
            );
            p.mesh.visible = true;
            anythingVisible = true;
          } else {
            p.mesh.visible = false;
          }
        } else {
          p.mesh.position.addScaledVector(p.vel, dt);
          const drag = Math.pow(0.18, dt);
          p.vel.multiplyScalar(drag);
          if (currentType === 'do_or_die') {
            p.vel.y += 1.0 * dt;
          }
          p.mesh.rotation.x += p.rotVel.x * dt;
          p.mesh.rotation.y += p.rotVel.y * dt;
          p.mesh.rotation.z += p.rotVel.z * dt;

          const fade = Math.max(0, 1 - p.life / p.maxLife);
          const s = p.baseScale * fade;
          p.mesh.scale.set(s, s, s);
          p.mesh.visible = s > 0.02;
          if (p.mesh.visible) anythingVisible = true;
        }
      }

      renderer.render(scene, camera);

      if (anythingVisible || isActive) {
        animId = requestAnimationFrame(step);
      } else {
        running = false;
        renderer.clear();
      }
    };

    const startLoop = () => {
      if (running) return;
      running = true;
      lastTime = performance.now();
      animId = requestAnimationFrame(step);
    };

    triggerBurstRef.current = (type: VfxTriggerType, colorIdx?: number) => {
      const palette =
        type === 'do_or_die'
          ? DO_OR_DIE_PALETTES[Math.abs(colorIdx ?? 0) % DO_OR_DIE_PALETTES.length]
          : PALETTES[type];
      rimLight.color.setHex(palette.primary);
      rimLight.intensity = 20;
      flashLight.intensity = 34;

      matPrimary.color.setHex(palette.bright);
      matPrimary.emissive.setHex(palette.primary);
      matWhite.emissive.setHex(palette.bright);

      waves[0].mat.color.setHex(0xffffff);
      waves[1].mat.color.setHex(palette.bright);
      waves[2].mat.color.setHex(palette.primary);

      const isAddon = isLastMinuteTrigger(type);
      const isDoOrDie = type === 'do_or_die';
      waves.forEach((w, idx) => {
        w.scale = 0.2 - idx * 0.04;
        w.opacity = isAddon ? (idx < 2 ? 0.34 : 0) : isDoOrDie ? (idx < 2 ? 0.42 : 0) : 0.55;
        w.mesh.visible = w.opacity > 0;
      });

      const limit = type === 'timeout' ? 20 : isDoOrDie ? 24 : isAddon ? 16 : shardCount;
      for (let i = 0; i < shards.length; i++) {
        const p = shards[i];
        if (i >= limit) {
          p.mesh.visible = false;
          p.life = p.maxLife;
          continue;
        }
        const angle = Math.random() * Math.PI * 2;
        const speed = (type === 'timeout' ? 2.2 : 3.4) + Math.random() * 4.4;
        p.mesh.position.set(
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 0.25,
          0
        );
        p.vel.set(
          Math.cos(angle) * speed * 1.4,
          Math.sin(angle) * speed * 0.48,
          (Math.random() - 0.5) * 1.8
        );
        p.rotVel.set(
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8
        );
        p.life = 0;
        p.maxLife = 0.5 + Math.random() * 0.65;
        p.baseScale = 0.35 + Math.random() * 0.65;
        p.mesh.visible = true;
      }

      startLoop();
    };

    // If mounted while an event is already active, fire immediately
    if (activeModeRef.current.active) {
      triggerBurstRef.current(activeModeRef.current.type, activeModeRef.current.colorIndex);
    }

    return () => {
      running = false;
      cancelAnimationFrame(animId);
      triggerBurstRef.current = null;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    activeModeRef.current = {
      active: Boolean(eventKey),
      type: triggerType,
      colorIndex,
    };
    if (eventKey && triggerBurstRef.current) {
      triggerBurstRef.current(triggerType, colorIndex);
    }
  }, [eventKey, triggerType, colorIndex]);

  return <div ref={hostRef} className="pointer-events-none h-full w-full" />;
}
