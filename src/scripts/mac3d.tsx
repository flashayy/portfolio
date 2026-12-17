import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/*
 * 3D MacBook: model „MacBook Pro PROLED XDR“ od Ranguel (Sketchfab, CC BY 4.0),
 * zmenšený a skomprimovaný. Veko sa otvára na pánte, na displeji je živý web.
 */
const MODEL = '/models/macbook.glb';
/** Pánt a displej v súradniciach pôvodného modelu */
const HINGE = new THREE.Vector3(0, 0, -0.105);
/** Displej smeruje na −y veka; y = povrch skla */
const SCREEN = { y: 0.0038, z: 0.1095, w: 0.3022, h: 0.1988 };
/** Veko zatvorené (rad) */
const CLOSED = 0;
const PX_W = 1512;
const PX_H = 982;
const FOV = 28;

export type Mac3DOptions = {
  host: HTMLElement;
  screen: HTMLElement;
  section: HTMLElement;
  progress: () => number;
  reduceMotion: boolean;
  onReady: () => void;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Projektívna transformácia obdĺžnika W×H na štvoruholník (rohy v pixeloch: ľavý horný,
 * pravý horný, pravý dolný, ľavý dolný). Jedna matica bez vnoreného 3D, v každom prehliadači rovnako.
 */
function quadMatrix(w: number, h: number, q: number[]) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (sx * dy2 - dx2 * sy) / det;
  const k = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${k / h},0,0,1,0,${c},${f},0,1)`;
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => {
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Laptop({ opts, host }: { opts: Mac3DOptions; host: HTMLElement }) {
  const { scene } = useGLTF(MODEL, false, true);
  const { camera, size } = useThree();

  // Veko presunieme do vlastného pántu, aby sa dalo otáčať okolo osi X
  const { body, lid, open } = useMemo(() => {
    const lid = scene.getObjectByName('Lid')!;
    const body = scene.getObjectByName('Case')!;
    const q0 = lid.quaternion.clone();
    const open = new THREE.Euler().setFromQuaternion(q0).x;
    lid.position.sub(HINGE).applyQuaternion(q0.clone().invert());
    lid.quaternion.identity();
    lid.removeFromParent();
    body.removeFromParent();
    return { body, lid, open };
  }, [scene]);

  const hinge = useRef<THREE.Group>(null!);
  const rig = useRef<THREE.Group>(null!);
  const ready = useRef(false);
  const smooth = useRef(opts.reduceMotion ? 1 : 0);
  const v = useMemo(
    () => ({
      center: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      look: new THREE.Vector3(),
      lookFrom: new THREE.Vector3(0, 0.07, 0),
      corners: [
        new THREE.Vector3(-SCREEN.w / 2, SCREEN.y, SCREEN.z + SCREEN.h / 2),
        new THREE.Vector3(SCREEN.w / 2, SCREEN.y, SCREEN.z + SCREEN.h / 2),
        new THREE.Vector3(SCREEN.w / 2, SCREEN.y, SCREEN.z - SCREEN.h / 2),
        new THREE.Vector3(-SCREEN.w / 2, SCREEN.y, SCREEN.z - SCREEN.h / 2),
      ],
      p: new THREE.Vector3(),
      q: [0, 0, 0, 0, 0, 0, 0, 0],
    }),
    [],
  );

  // Displej v otvorenej polohe: stred a smer, odkiaľ naň kamera pozerá
  useMemo(() => {
    const e = new THREE.Euler(open, 0, 0);
    v.center.set(0, SCREEN.y, SCREEN.z).applyEuler(e).add(HINGE);
    v.normal.set(0, -1, 0).applyEuler(e);
  }, [open, v]);

  useFrame((_, dt) => {
    const target = opts.reduceMotion ? 1 : opts.progress();
    smooth.current += (target - smooth.current) * Math.min(1, dt * 10);
    const p = smooth.current;

    // 1) veko sa otvorí a notebook sa natočí k nám
    const lift = ease(seg(p, 0.02, 0.5));
    hinge.current.rotation.x = THREE.MathUtils.lerp(CLOSED, open, lift);
    rig.current.rotation.y = THREE.MathUtils.lerp(-0.55, 0, ease(seg(p, 0, 0.55)));
    // 2) displej sa rozsvieti
    const on = seg(p, 0.32, 0.48);

    // 3) kamera sa priblíži, až displej zaplní obrazovku
    const aspect = size.width / size.height;
    const t = Math.tan((FOV * Math.PI) / 360);
    const dist = Math.max((SCREEN.h / 2) / (t * 0.84), (SCREEN.w / 2) / (t * aspect * 0.94));
    v.to.copy(v.center).addScaledVector(v.normal, dist);
    // Zatvorený je ďalej (celý v zábere), pri otváraní sa kamera jemne priblíži
    const far = THREE.MathUtils.lerp(1.12, 0.86, lift) * Math.max(1, 1.45 / aspect);
    v.from.set(0, 0.36 * far, 0.62 * far);
    v.lookFrom.set(0, THREE.MathUtils.lerp(0.0, 0.07, lift), 0);
    const zoom = ease(seg(p, 0.55, 0.95));
    camera.position.lerpVectors(v.from, v.to, zoom);
    v.look.lerpVectors(v.lookFrom, v.center, zoom);
    camera.lookAt(v.look);

    // 4) web na displeji: rohy 3D displeja premietnuté do pixelov
    camera.updateMatrixWorld();
    hinge.current.updateWorldMatrix(true, false);
    v.corners.forEach((c, i) => {
      v.p.copy(c).applyMatrix4(hinge.current.matrixWorld).project(camera);
      v.q[i * 2] = ((v.p.x + 1) / 2) * size.width;
      v.q[i * 2 + 1] = ((1 - v.p.y) / 2) * size.height;
    });
    const [x0, y0, x1, y1, , , x3, y3] = v.q;
    const facing = (x1 - x0) * (y3 - y0) - (y1 - y0) * (x3 - x0) > 1;
    host.style.visibility = facing && on > 0 ? 'visible' : 'hidden';
    host.style.opacity = String(on);
    if (facing) host.style.transform = quadMatrix(PX_W, PX_H, v.q);
    if (!ready.current) {
      ready.current = true;
      requestAnimationFrame(() => opts.onReady());
    }
  });

  return (
    <group ref={rig}>
      <primitive object={body} />
      <group ref={hinge} position={HINGE}>
        <primitive object={lid} />
      </group>
      <ContactShadows position={[0, -0.0092, 0]} opacity={0.55} scale={0.9} blur={2.6} far={0.2} frames={1} />
    </group>
  );
}

function App({ opts, host }: { opts: Mac3DOptions; host: HTMLElement }) {
  // Kreslí sa iba keď je sekcia na obrazovke
  const [on, setOn] = useState(true);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '200px 0px' });
    io.observe(opts.section);
    return () => io.disconnect();
  }, [opts.section]);

  return (
    <Canvas
      frameloop={on ? 'always' : 'never'}
      dpr={[1, 1.75]}
      camera={{ fov: FOV, near: 0.01, far: 10, position: [0, 0.3, 0.6] }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ pointerEvents: 'none' }}
    >
      <Environment />
      <directionalLight position={[0.6, 1.2, 0.8]} intensity={0.7} />
      <Suspense fallback={null}>
        <Laptop opts={opts} host={host} />
      </Suspense>
    </Canvas>
  );
}

/** Pripojí 3D MacBook do hostiteľa; bez WebGL ukáže displej naplocho */
export function mountMac3D(opts: Mac3DOptions) {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) {
    opts.host.classList.add('is-flat');
    opts.host.appendChild(opts.screen);
    opts.onReady();
    return () => {};
  }
  // Vrstva nad plátnom; displej v nej natiahne matica z rohov 3D displeja
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  const host = document.createElement('div');
  host.className = 'mac3d__host';
  host.style.cssText = `position:absolute;left:0;top:0;width:${PX_W}px;height:${PX_H}px;transform-origin:0 0;pointer-events:auto;visibility:hidden;opacity:0;will-change:transform`;
  layer.appendChild(host);
  host.appendChild(opts.screen);
  opts.host.insertAdjacentElement('afterend', layer);
  const root = createRoot(opts.host);
  root.render(<App opts={opts} host={host} />);
  return () => {
    root.unmount();
    layer.remove();
  };
}

useGLTF.preload(MODEL, false, true);
