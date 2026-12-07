import { Component, Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Bounds, Html, OrbitControls, useBounds, useGLTF, useProgress } from "@react-three/drei";
import * as THREE from "three";
import { useIsDark } from "../theme";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";

export const LIGHTING = {
  daylight: { ambient: 0.6, dir: 1.4, color: "#fff6e6", bg: "#ecebe6", bgDark: "#1c2125" },
  studio: { ambient: 0.9, dir: 0.8, color: "#ffffff", bg: "#e4e3df", bgDark: "#22292e" },
  evening: { ambient: 0.35, dir: 1.1, color: "#ffc78a", bg: "#2a2420", bgDark: "#16120f" },
  flat: { ambient: 1.6, dir: 0, color: "#ffffff", bg: "#f6f5f2", bgDark: "#191e22" },
};

/** DOM overlay outside the Canvas (drei's <Html> inside a Suspense fallback breaks React 19 unmounting). */
function LoadOverlay() {
  const { progress, active } = useProgress();
  if (!active) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="rounded-md bg-ivory/90 px-3 py-2 text-sm text-brown shadow">Loading model {Math.round(progress)}%</div>
    </div>
  );
}

/** Axis-aligned box covering the 2nd–98th percentile of points, so stray points do not shrink the view. */
function robustBox(geom) {
  const pos = geom.attributes.position;
  const n = pos.count, step = Math.max(1, Math.floor(n / 20000));
  const axes = [[], [], []];
  for (let i = 0; i < n; i += step) { axes[0].push(pos.getX(i)); axes[1].push(pos.getY(i)); axes[2].push(pos.getZ(i)); }
  const lo = [], hi = [];
  axes.forEach((a, k) => { a.sort((x, y) => x - y); lo[k] = a[Math.floor(a.length * 0.02)]; hi[k] = a[Math.min(a.length - 1, Math.floor(a.length * 0.98))]; });
  return { center: lo.map((v, k) => (v + hi[k]) / 2), size: lo.map((v, k) => Math.max(hi[k] - v, 1e-6)) };
}

export class ViewerErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="flex h-full items-center justify-center bg-cream p-6 text-center">
          <div>
            <p className="font-serif text-2xl text-bad">The 3D model could not be displayed</p>
            <p className="mt-2 text-sm text-muted">{String(this.state.error?.message || this.state.error)}</p>
            <p className="mt-1 text-xs text-muted">The file may be missing, corrupt, or too large for this device. WebGL must be enabled.</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function useWireframe(root, wireframe) {
  useEffect(() => {
    root?.traverse?.((o) => {
      if (o.isMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m) m.wireframe = wireframe; });
      }
    });
  }, [root, wireframe]);
}

function GLBModel({ url, wireframe, onPick, onStats }) {
  const { scene } = useGLTF(url);
  useWireframe(scene, wireframe);
  useEffect(() => {
    let faces = 0, verts = 0;
    scene.traverse((o) => {
      if (o.isMesh && o.geometry) {
        verts += o.geometry.attributes.position?.count || 0;
        faces += o.geometry.index ? o.geometry.index.count / 3 : (o.geometry.attributes.position?.count || 0) / 3;
      }
    });
    onStats?.({ faces: Math.round(faces), vertices: verts });
  }, [scene, onStats]);
  return <primitive object={scene} onClick={onPick} />;
}

function PLYPoints({ url, onPick, onStats }) {
  const geom = useLoader(PLYLoader, url);
  const box = useMemo(() => robustBox(geom), [geom]);
  const hasColour = !!geom.attributes.color;
  useEffect(() => { onStats?.({ points: geom.attributes.position.count }); }, [geom, onStats]);
  const size = Math.max(...box.size) / 250;
  const fitter = <Bounds fit clip observe margin={1.2}><FitOnLoad trigger={url} /><mesh position={box.center} visible={false}><boxGeometry args={box.size} /></mesh></Bounds>;
  if (geom.index) {
    return (
      <>{fitter}<mesh geometry={geom} onClick={onPick}>
        <meshStandardMaterial vertexColors={hasColour} color={hasColour ? undefined : "#b89b6a"} side={THREE.DoubleSide} />
      </mesh></>
    );
  }
  return (
    <>{fitter}<points geometry={geom} onClick={onPick}>
      <pointsMaterial size={size} vertexColors={hasColour} color={hasColour ? undefined : "#7d5d1f"} sizeAttenuation />
    </points></>
  );
}

function HotspotMarker({ h, index, active, onSelect }) {
  return (
    <Html position={h.position} center zIndexRange={[20, 0]}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onSelect(h); }}
        aria-label={`Hotspot ${index + 1}: ${h.title}`}
        aria-pressed={active}
        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold shadow-md transition ${active ? "scale-125 border-on-panel bg-gold text-on-panel" : "border-gold bg-ivory text-brown hover:bg-gold-light"}`}
      >
        {index + 1}
      </button>
    </Html>
  );
}

/** Smoothly moves the orbit target/camera towards a focus point (guided tour / hotspot focus). */
function CameraFocus({ focus, controls }) {
  const { camera } = useThree();
  const goal = useRef(null);
  useEffect(() => {
    if (!focus) return;
    const target = new THREE.Vector3(...focus.position);
    let camPos;
    if (focus.camera_position?.length === 3) camPos = new THREE.Vector3(...focus.camera_position);
    else {
      const dir = camera.position.clone().sub(controls.current?.target || new THREE.Vector3()).normalize();
      const dist = camera.position.distanceTo(controls.current?.target || new THREE.Vector3()) * 0.6;
      camPos = target.clone().add(dir.multiplyScalar(dist));
    }
    goal.current = { target, camPos };
  }, [focus, camera, controls]);
  useFrame(() => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const k = reduce ? 1 : 0.08;
    c.target.lerp(g.target, k);
    camera.position.lerp(g.camPos, k);
    c.update();
    if (camera.position.distanceTo(g.camPos) < 0.001) goal.current = null;
  });
  return null;
}

function FitOnLoad({ trigger }) {
  const api = useBounds();
  useEffect(() => { api.refresh().clip().fit(); }, [api, trigger]);
  return null;
}

export default function ModelScene({
  url, format, hotspots = [], selectedId, onSelectHotspot, onPick, wireframe = false, lighting = "daylight", focus, fitKey,
  onStats, extraMarkers = [], height = "100%",
}) {
  const controls = useRef();
  const L = LIGHTING[lighting] || LIGHTING.daylight;
  const dark = useIsDark();
  const pick = onPick ? (e) => { e.stopPropagation(); onPick({ point: e.point.toArray(), normal: e.face?.normal?.toArray() || [] }); } : undefined;
  return (
    <ViewerErrorBoundary>
      <div className="relative" style={{ height }}>
      <LoadOverlay />
      <Canvas camera={{ fov: 45, position: [4, 3, 6], near: 0.01, far: 5000 }} style={{ height: "100%", background: dark ? L.bgDark : L.bg, touchAction: "none" }}
        dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }} aria-label="Interactive 3D model">
        <ambientLight intensity={L.ambient} />
        <directionalLight position={[5, 10, 7]} intensity={L.dir} color={L.color} />
        <directionalLight position={[-6, 4, -5]} intensity={L.dir * 0.35} />
        <Suspense fallback={null}>
          {format === "ply" ? <PLYPoints url={url} onPick={pick} onStats={onStats} /> : (
            <Bounds fit clip observe margin={1.15}>
              <FitOnLoad trigger={fitKey} />
              <GLBModel url={url} wireframe={wireframe} onPick={pick} onStats={onStats} />
            </Bounds>
          )}
          {hotspots.map((h, i) => (
            <HotspotMarker key={h.id} h={h} index={i} active={h.id === selectedId} onSelect={onSelectHotspot || (() => {})} />
          ))}
          {extraMarkers.map((p, i) => (
            <mesh key={`x${i}`} position={p}><sphereGeometry args={[0.02, 12, 12]} /><meshBasicMaterial color="#9b2c22" /></mesh>
          ))}
        </Suspense>
        <OrbitControls ref={controls} makeDefault enableDamping />
        <CameraFocus focus={focus} controls={controls} />
      </Canvas>
      </div>
    </ViewerErrorBoundary>
  );
}
