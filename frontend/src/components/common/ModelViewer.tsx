'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODEL_GROUPS } from './modelGroups';

interface Props {
  /** Returns the GLB bytes. */
  load: () => Promise<ArrayBuffer>;
  poster: string;
  alt: string;
  className?: string;
  /** Seconds per full turn while auto-rotating. */
  turnSeconds?: number;
  exploded?: boolean;
  hiddenGroups?: ReadonlySet<string>;
}

type Status = 'loading' | 'ready' | 'error';

interface Part {
  object: THREE.Object3D;
  group: string;
  home: THREE.Vector3;
  offset: THREE.Vector3;
}

const RESUME_AFTER_MS = 3000;
const EXPLODE_MS = 900;

function explodeOffset(group: string, center: THREE.Vector3, size: THREE.Vector3): THREE.Vector3 {
  const radial = new THREE.Vector3(center.x, 0, center.z);
  const spread = Math.max(size.x, size.z);
  if (radial.lengthSq() > 1e-6) radial.normalize();
  switch (group) {
    case 'lid': return new THREE.Vector3(0, size.y * 0.32, 0);
    case 'skin': return radial.multiplyScalar(spread * 0.22);
    case 'hardware': return radial.multiplyScalar(spread * 0.12).add(new THREE.Vector3(0, center.y > size.y * 0.25 ? size.y * 0.1 : 0, 0));
    case 'inner': return new THREE.Vector3(0, size.y * 0.12, 0);
    case 'base': return new THREE.Vector3(0, -size.y * 0.12, 0);
    default: return new THREE.Vector3();
  }
}

/** Auto-rotating, draggable 3D view of a GLB model, with an exploded view by part group. Shows the poster until ready or if WebGL fails. */
export default function ModelViewer({ load, poster, alt, className = '', turnSeconds = 60, exploded = false, hiddenGroups }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const partsRef = useRef<Part[]>([]);
  const explodeRef = useRef({ from: 0, to: exploded ? 1 : 0, start: 0 });
  const [status, setStatus] = useState<Status>('loading');

  // Animate towards the requested exploded state.
  useEffect(() => {
    const e = explodeRef.current;
    const now = performance.now();
    const t = Math.min(1, (now - e.start) / EXPLODE_MS);
    const current = e.from + (e.to - e.from) * t;
    explodeRef.current = { from: current, to: exploded ? 1 : 0, start: now };
  }, [exploded]);

  useEffect(() => {
    for (const part of partsRef.current) part.object.visible = !hiddenGroups?.has(part.group);
  }, [hiddenGroups, status]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      queueMicrotask(() => setStatus('error'));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    scene.environment = pmrem.fromScene(environment, 0.04).texture;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd5ddd8, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(1, 1.5, 1.1);
    scene.add(key);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
    const head = new THREE.DirectionalLight(0xffffff, 0.55); // follows the camera so the facing side is never dark
    camera.add(head);
    scene.add(camera);

    const controls = new OrbitControls(camera, renderer.domElement);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 60 / turnSeconds; // OrbitControls: 2.0 = 30 s per turn
    controls.maxPolarAngle = Math.PI * 0.55;

    let resumeTimer: ReturnType<typeof setTimeout> | undefined;
    const onStart = () => {
      clearTimeout(resumeTimer);
      controls.autoRotate = false;
    };
    const onEnd = () => {
      if (reduceMotion) return;
      resumeTimer = setTimeout(() => { controls.autoRotate = true; }, RESUME_AFTER_MS);
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    let visible = true;
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    visibility.observe(host);

    let disposed = false;
    let baseDistance = 0;
    const materials = new Map<string, THREE.MeshStandardMaterial>();
    const materialFor = (group: string) => {
      let material = materials.get(group);
      if (!material) {
        const color = MODEL_GROUPS.find((g) => g.id === group)?.color ?? '#b9c2bc';
        material = new THREE.MeshStandardMaterial({
          color, flatShading: true, side: THREE.DoubleSide,
          transparent: group === 'skin', opacity: 1,
          roughness: group === 'frame' ? 0.38 : 0.62, metalness: group === 'frame' || group === 'hardware' ? 0.45 : 0.08,
        });
        materials.set(group, material);
      }
      return material;
    };

    const onModel = (model: THREE.Object3D) => {
      if (disposed) return;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);
      scene.add(model);
      model.updateMatrixWorld(true);

      const parts: Part[] = [];
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        let group = 'frame';
        for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
          if (typeof o.userData.group === 'string') { group = o.userData.group; break; }
        }
        mesh.material = materialFor(group);
        const partCenter = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
        const offsetWorld = explodeOffset(group, partCenter, size);
        // Convert the world-space offset into the parent's space.
        const parentInverse = new THREE.Matrix4().copy(mesh.parent!.matrixWorld).invert();
        const origin = new THREE.Vector3().applyMatrix4(parentInverse);
        const offset = offsetWorld.clone().applyMatrix4(parentInverse).sub(origin);
        parts.push({ object: mesh, group, home: mesh.position.clone(), offset });
      });
      partsRef.current = parts;

      const radius = size.length() / 2;
      const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.98;
      camera.position.set(distance * 0.62, distance * 0.42, distance * 0.66);
      camera.near = distance / 100;
      camera.far = distance * 10;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      controls.minDistance = distance * 0.4;
      controls.maxDistance = distance * 2.2;
      controls.update();
      baseDistance = distance;
      setStatus('ready');
    };

    load()
      .then((buffer) => new Promise<THREE.Object3D>((resolve, reject) => {
        new GLTFLoader().parse(buffer, '', (gltf) => resolve(gltf.scene), reject);
      }))
      .then(onModel)
      .catch(() => { if (!disposed) setStatus('error'); });

    let frame = 0;
    let lastAmount = -1;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!visible) return;
      const e = explodeRef.current;
      const t = Math.min(1, (performance.now() - e.start) / EXPLODE_MS);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const amount = e.from + (e.to - e.from) * eased;
      if (amount !== lastAmount && partsRef.current.length) {
        for (const part of partsRef.current) part.object.position.copy(part.home).addScaledVector(part.offset, amount);
        const skin = materials.get('skin');
        if (skin) {
          skin.opacity = 1 - 0.7 * amount;
          skin.depthWrite = amount < 0.05;
        }
        if (baseDistance && lastAmount >= 0) {
          // Pull the camera back while parts spread out, keeping the user's view direction.
          const dir = camera.position.clone().sub(controls.target);
          const scale = (1 + 0.3 * amount) / (1 + 0.3 * lastAmount);
          camera.position.copy(controls.target).addScaledVector(dir, scale);
        }
        lastAmount = amount;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(resumeTimer);
      resizeObserver.disconnect();
      visibility.disconnect();
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
      scene.traverse((obj) => { if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry.dispose(); });
      materials.forEach((m) => m.dispose());
      scene.environment?.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      partsRef.current = [];
    };
  }, [load, turnSeconds]);

  return (
    <div className={`relative ${className}`}>
      <div ref={hostRef} className={`absolute inset-0 cursor-grab active:cursor-grabbing transition-opacity duration-500 ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`} aria-label={alt} role="img" />
      {status !== 'ready' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt={alt} className="absolute inset-0 m-auto h-full w-full object-contain" />
      )}
    </div>
  );
}
