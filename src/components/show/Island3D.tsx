"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, extend, useFrame, useThree, type ThreeElement } from "@react-three/fiber";
import { Html, Sky } from "@react-three/drei";
import { Water } from "three/examples/jsm/objects/Water.js";
import type { AwardResult } from "@/lib/results";
import { Avatar } from "@/components/shared/Avatar";
import { slotFor } from "./MapScene";

extend({ Water });
declare module "@react-three/fiber" {
  interface ThreeElements {
    water: ThreeElement<typeof Water>;
  }
}

/* ================= Mundo ================= */

type Kind = "termas" | "casa" | "teatro" | "castillo" | "mirador" | "archivo" | "salon" | "cine";

/** Lugar de cada premio en el mundo 3D (x, z) y qué edificio tiene. */
const PLACES: { x: number; z: number; kind: Kind }[] = [
  { x: -31, z: 6, kind: "termas" },
  { x: -20, z: -17, kind: "casa" },
  { x: 2, z: -25, kind: "teatro" },
  { x: 24, z: -16, kind: "castillo" },
  { x: 32, z: 9, kind: "mirador" },
  { x: 16, z: 27, kind: "archivo" },
  { x: -13, z: 27, kind: "salon" },
  { x: 2, z: 4, kind: "cine" },
];

function placeAt(i: number) {
  if (i < PLACES.length) return PLACES[i];
  const a = (i - PLACES.length) * 1.1;
  return { x: Math.cos(a) * 36, z: Math.sin(a) * 30, kind: "casa" as Kind };
}

const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(84), THREE.MathUtils.degToRad(140));
const OVERVIEW = { pos: new THREE.Vector3(0, 52, 78), look: new THREE.Vector3(0, 0, -2) };
const ESTABLISH = { pos: new THREE.Vector3(-30, 95, 165), look: new THREE.Vector3(0, 0, -10) };

/* ---------- Ruido (value noise + fbm), determinístico ---------- */

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number, oct = 5) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * noise(x * f, y * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Altura del terreno. */
function rawHeight(x: number, z: number) {
  const ang = Math.atan2(z, x);
  const r = Math.hypot(x / 1.18, z) / (47 * (1 + 0.13 * (fbm(Math.cos(ang) * 1.6 + 3, Math.sin(ang) * 1.6 + 7, 3) - 0.5) * 2));
  const land = smooth(1.08, 0.62, r);
  let h = -5 + land * 7.2;
  h += land * (fbm(x * 0.045 + 10, z * 0.045 - 4) - 0.45) * 7;
  // Cerro al fondo y lomas
  h += 17 * Math.exp(-(((x + 6) / 17) ** 2 + ((z + 43) / 8) ** 2)) * land;
  h += 10 * Math.exp(-(((x - 33) / 9) ** 2 + ((z + 32) / 7) ** 2)) * land;
  h += 6 * Math.exp(-(((x + 38) / 8) ** 2 + ((z + 18) / 9) ** 2)) * land;
  return h;
}

/** Altura con los terrenos de los edificios aplanados. */
function height(x: number, z: number) {
  let h = rawHeight(x, z);
  for (const p of PLACES) {
    const d = Math.hypot(x - p.x, z - p.z);
    const k = smooth(8, 4.5, d);
    if (k > 0) h = h * (1 - k) + padHeight(p) * k;
  }
  return h;
}
const padCache = new Map<string, number>();
function padHeight(p: { x: number; z: number }) {
  const key = `${p.x},${p.z}`;
  if (!padCache.has(key)) padCache.set(key, Math.max(2.4, rawHeight(p.x, p.z)));
  return padCache.get(key)!;
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/* ================= Terreno ================= */

function Terrain() {
  const geo = useMemo(() => {
    const size = 140;
    const seg = 220;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, height(pos.getX(i), pos.getZ(i)));
    }
    g.computeVertexNormals();
    const nor = g.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const wet = new THREE.Color("#8f7c5c");
    const sand = new THREE.Color("#d6bf8e");
    const grassA = new THREE.Color("#4d7330");
    const grassB = new THREE.Color("#35561f");
    const dry = new THREE.Color("#7d8a45");
    const rock = new THREE.Color("#77716a");
    const dirt = new THREE.Color("#93795a");
    const cine = PLACES[7];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const slope = 1 - nor.getY(i);
      const n = fbm(x * 0.12, z * 0.12, 3);
      if (y < 0.3) c.copy(wet).lerp(sand, smooth(-1.5, 0.3, y) * 0.6);
      else if (y < 1.5) c.copy(sand).lerp(grassA, smooth(1.0, 1.5, y));
      else {
        c.copy(grassA).lerp(grassB, smooth(0.35, 0.7, n));
        c.lerp(dry, smooth(0.55, 0.8, fbm(x * 0.05 + 40, z * 0.05)) * 0.6);
        // Caminos de tierra desde el cine a cada lugar
        let dPath = Infinity;
        for (let p = 0; p < 7; p++) dPath = Math.min(dPath, distToSegment(x, z, cine.x, cine.z, PLACES[p].x, PLACES[p].z));
        c.lerp(dirt, smooth(1.6, 0.7, dPath + (n - 0.5) * 1.2) * 0.85);
        c.lerp(rock, smooth(0.28, 0.45, slope) + smooth(11, 16, y) * 0.8);
      }
      // Variación fina
      const v = 0.9 + n * 0.2;
      colors[i * 3] = c.r * v;
      colors[i * 3 + 1] = c.g * v;
      colors[i * 3 + 2] = c.b * v;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);

  return (
    <mesh geometry={geo} receiveShadow castShadow>
      <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
    </mesh>
  );
}

/* ================= Vegetación y rocas ================= */

function rand(i: number, s: number) {
  return hash(i * 1.37 + s, s * 2.11 - i);
}

function Forest() {
  const { pines, broad, rocks } = useMemo(() => {
    const pines: THREE.Matrix4[] = [];
    const broad: THREE.Matrix4[] = [];
    const rocks: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const cine = PLACES[7];
    for (let i = 0; i < 4200 && pines.length + broad.length < 520; i++) {
      const x = (rand(i, 1) - 0.5) * 120;
      const z = (rand(i, 2) - 0.5) * 110;
      const y = height(x, z);
      if (y < 1.8 || y > 15) continue;
      if (PLACES.some((p) => Math.hypot(x - p.x, z - p.z) < 9)) continue;
      let dPath = Infinity;
      for (let p = 0; p < 7; p++) dPath = Math.min(dPath, distToSegment(x, z, cine.x, cine.z, PLACES[p].x, PLACES[p].z));
      if (dPath < 2.6) continue;
      if (fbm(x * 0.06 + 5, z * 0.06 + 9, 3) < 0.42) continue; // claros
      const s = 0.8 + rand(i, 3) * 0.7;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(i, 4) * Math.PI * 2);
      m.compose(new THREE.Vector3(x, y - 0.2, z), q, new THREE.Vector3(s, s * (0.9 + rand(i, 5) * 0.4), s));
      (rand(i, 6) < 0.6 ? pines : broad).push(m.clone());
    }
    for (let i = 0; i < 2600 && rocks.length < 90; i++) {
      const x = (rand(i, 11) - 0.5) * 125;
      const z = (rand(i, 12) - 0.5) * 115;
      const y = height(x, z);
      if (y < -0.8 || y > 1.2) continue;
      if (rand(i, 13) < 0.6) continue;
      const s = 0.4 + rand(i, 14) * 1.6;
      q.setFromEuler(new THREE.Euler(rand(i, 15) * 3, rand(i, 16) * 3, rand(i, 17) * 3));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s * 1.3, s * 0.8, s));
      rocks.push(m.clone());
    }
    return { pines, broad, rocks };
  }, []);

  return (
    <>
      <Instances matrices={pines} seed={1}>
        <coneGeometry args={[1.1, 3.6, 7]} />
        <meshStandardMaterial color="#2f4d26" roughness={0.9} flatShading />
      </Instances>
      <Instances matrices={pines} seed={0} trunk>
        <cylinderGeometry args={[0.14, 0.2, 1.2, 5]} />
        <meshStandardMaterial color="#4a3423" roughness={1} />
      </Instances>
      <Instances matrices={broad} seed={2} lift={1.9}>
        <icosahedronGeometry args={[1.35, 1]} />
        <meshStandardMaterial color="#3d6227" roughness={0.9} flatShading />
      </Instances>
      <Instances matrices={broad} seed={0} trunk>
        <cylinderGeometry args={[0.16, 0.22, 1.6, 5]} />
        <meshStandardMaterial color="#4a3423" roughness={1} />
      </Instances>
      <Instances matrices={rocks} seed={3}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#6f6a63" roughness={0.95} flatShading />
      </Instances>
    </>
  );
}

function Instances({
  matrices,
  seed,
  trunk = false,
  lift = 0,
  children,
}: {
  matrices: THREE.Matrix4[];
  seed: number;
  trunk?: boolean;
  lift?: number;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const off = new THREE.Matrix4().makeTranslation(0, trunk ? 0.5 : lift || 2.2, 0);
    const col = new THREE.Color();
    matrices.forEach((mat, i) => {
      mesh.setMatrixAt(i, mat.clone().multiply(off));
      if (seed) {
        col.setHSL(0, 0, 0.75 + rand(i, seed * 7) * 0.5);
        mesh.setColorAt(i, col);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [matrices, seed, trunk, lift]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, matrices.length]} castShadow receiveShadow>
      {children}
    </instancedMesh>
  );
}

/* ================= Mar ================= */

/** Ruido que se repite sin costuras cada `period` celdas. */
function tileNoise(x: number, y: number, period: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (i: number) => ((i % period) + period) % period;
  const a = hash(w(xi), w(yi));
  const b = hash(w(xi + 1), w(yi));
  const c = hash(w(xi), w(yi + 1));
  const d = hash(w(xi + 1), w(yi + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Textura de normales del agua, generada con ruido (repetible, sin patrones). */
function makeWaterNormals() {
  const N = 512;
  const hgt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let s = 0;
      let amp = 1;
      for (const period of [8, 16, 32, 64, 128]) {
        s += amp * tileNoise((x / N) * period, (y / N) * period, period);
        amp *= 0.55;
      }
      hgt[y * N + x] = s;
    }
  }
  const at = (x: number, y: number) => hgt[((y + N) % N) * N + ((x + N) % N)];
  const data = new Uint8Array(N * N * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      n.set(-(at(x + 1, y) - at(x - 1, y)) * 14, -(at(x, y + 1) - at(x, y - 1)) * 14, 1).normalize();
      const i = (y * N + x) * 4;
      data[i] = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function Ocean() {
  const ref = useRef<Water>(null);
  const args = useMemo(() => {
    const geom = new THREE.PlaneGeometry(3000, 3000);
    return [
      geom,
      {
        textureWidth: 1024,
        textureHeight: 1024,
        waterNormals: makeWaterNormals(),
        sunDirection: SUN.clone(),
        sunColor: 0xffc58a,
        waterColor: 0x0c3a52,
        distortionScale: 1.6,
        fog: true,
      },
    ] as const;
  }, []);
  useFrame((_, dt) => {
    const u = ref.current?.material.uniforms;
    if (!u) return;
    u.time.value += dt * 0.5;
    u.size.value = 3.2;
  });
  return <water ref={ref} args={args} rotation-x={-Math.PI / 2} position-y={0} />;
}

/* ================= Edificios ================= */

const STONE = "#d8cdb8";
const ROOF = "#7a3624";
const WOOD = "#6b4a2f";

function Win({ position, size = [0.5, 0.7] }: { position: [number, number, number]; size?: [number, number] }) {
  return (
    <mesh position={position}>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#ffd28a" emissive="#ffb347" emissiveIntensity={2.2} />
    </mesh>
  );
}

function Building({ kind }: { kind: Kind }) {
  const s = { castShadow: true, receiveShadow: true };
  switch (kind) {
    case "termas":
      return (
        <group>
          <mesh {...s} position={[0, 0.3, 0]}>
            <cylinderGeometry args={[3.4, 3.6, 0.7, 28]} />
            <meshStandardMaterial color="#8d8578" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.66, 0]} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[2.9, 28]} />
            <meshStandardMaterial color="#59b3c4" emissive="#2a8fa3" emissiveIntensity={0.7} roughness={0.15} />
          </mesh>
          <Steam />
          <mesh {...s} position={[3.8, 1.4, -2]}>
            <boxGeometry args={[2.4, 2.8, 2.4]} />
            <meshStandardMaterial color={WOOD} roughness={0.9} />
          </mesh>
          <mesh {...s} position={[3.8, 3.2, -2]} rotation-y={Math.PI / 4}>
            <coneGeometry args={[2.2, 1.4, 4]} />
            <meshStandardMaterial color="#3e2b1e" />
          </mesh>
        </group>
      );
    case "casa":
      return (
        <group>
          <mesh {...s} position={[0, 1.5, 0]}>
            <boxGeometry args={[5, 3, 4]} />
            <meshStandardMaterial color="#e8dcc4" roughness={0.9} />
          </mesh>
          <mesh {...s} position={[0, 3.9, 0]} rotation-y={Math.PI / 4}>
            <coneGeometry args={[4.1, 2.2, 4]} />
            <meshStandardMaterial color={ROOF} roughness={0.8} />
          </mesh>
          <mesh {...s} position={[1.4, 4.4, -0.6]}>
            <boxGeometry args={[0.6, 1.6, 0.6]} />
            <meshStandardMaterial color="#8a6b55" />
          </mesh>
          <Win position={[-1.2, 1.7, 2.01]} />
          <Win position={[1.2, 1.7, 2.01]} />
          <mesh position={[0, 0.9, 2.01]}>
            <planeGeometry args={[0.8, 1.6]} />
            <meshStandardMaterial color={WOOD} />
          </mesh>
        </group>
      );
    case "teatro":
      return (
        <group>
          <mesh {...s} position={[0, 1.8, 0]}>
            <cylinderGeometry args={[4, 4.2, 3.6, 32]} />
            <meshStandardMaterial color={STONE} roughness={0.85} />
          </mesh>
          <mesh {...s} position={[0, 3.6, 0]}>
            <sphereGeometry args={[4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#5f7f7a" metalness={0.4} roughness={0.5} />
          </mesh>
          {Array.from({ length: 10 }).map((_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <mesh {...s} key={i} position={[Math.cos(a) * 4.45, 1.8, Math.sin(a) * 4.45]}>
                <cylinderGeometry args={[0.22, 0.25, 3.6, 10]} />
                <meshStandardMaterial color="#f1ead9" />
              </mesh>
            );
          })}
          <Win position={[0, 1.4, 4.21]} size={[1.4, 2]} />
        </group>
      );
    case "castillo":
      return (
        <group>
          <mesh {...s} position={[0, 1.6, 0]}>
            <boxGeometry args={[6, 3.2, 5]} />
            <meshStandardMaterial color="#b9b0a2" roughness={0.95} />
          </mesh>
          {[
            [-3, -2.5],
            [3, -2.5],
            [-3, 2.5],
            [3, 2.5],
          ].map(([x, z], i) => (
            <group key={i} position={[x, 0, z]}>
              <mesh {...s} position={[0, 2.6, 0]}>
                <cylinderGeometry args={[1, 1.1, 5.2, 14]} />
                <meshStandardMaterial color="#c4bbac" roughness={0.95} />
              </mesh>
              <mesh {...s} position={[0, 6.1, 0]}>
                <coneGeometry args={[1.3, 2, 14]} />
                <meshStandardMaterial color="#3b4a6b" />
              </mesh>
            </group>
          ))}
          <mesh {...s} position={[0, 4.6, 0]}>
            <boxGeometry args={[2.4, 6, 2.4]} />
            <meshStandardMaterial color="#c9c0b1" />
          </mesh>
          <Win position={[0, 1.2, 2.51]} size={[1.2, 1.8]} />
          <Win position={[0, 5.4, 1.21]} size={[0.5, 0.8]} />
        </group>
      );
    case "mirador":
      return (
        <group>
          <mesh {...s} position={[0, 0.4, 0]}>
            <boxGeometry args={[4, 0.8, 4]} />
            <meshStandardMaterial color="#a39a8b" />
          </mesh>
          <mesh {...s} position={[0, 6.4, 0]}>
            <boxGeometry args={[1.6, 11.5, 1.6]} />
            <meshStandardMaterial color="#efe8da" roughness={0.7} />
          </mesh>
          <mesh {...s} position={[0, 12.8, 0]} rotation-y={Math.PI / 4}>
            <coneGeometry args={[1.15, 1.6, 4]} />
            <meshStandardMaterial color="#efe8da" />
          </mesh>
          <Win position={[0, 11.4, 0.81]} size={[0.35, 0.5]} />
        </group>
      );
    case "archivo":
      return (
        <group>
          <mesh {...s} position={[0, 0.3, 0]}>
            <boxGeometry args={[7, 0.6, 5]} />
            <meshStandardMaterial color="#b8ad9b" />
          </mesh>
          <mesh {...s} position={[0, 2.1, -0.4]}>
            <boxGeometry args={[6, 3, 3.6]} />
            <meshStandardMaterial color={STONE} />
          </mesh>
          {Array.from({ length: 6 }).map((_, i) => (
            <mesh {...s} key={i} position={[-2.5 + i, 2.1, 1.7]}>
              <cylinderGeometry args={[0.2, 0.22, 3, 10]} />
              <meshStandardMaterial color="#f0e9da" />
            </mesh>
          ))}
          <Gable position={[0, 3.6, 0.2]} size={[6.6, 4.4]} rise={1.3} color="#e6dccb" />
          <Win position={[0, 1.6, 1.41]} size={[1, 1.8]} />
        </group>
      );
    case "salon":
      return (
        <group>
          <mesh {...s} position={[0, 1.7, 0]}>
            <boxGeometry args={[6, 3.4, 4]} />
            <meshStandardMaterial color="#d9c7a7" />
          </mesh>
          <Gable position={[0, 3.4, 0]} size={[6.4, 4.4]} rise={1.7} color="#5b3a2a" />
          {[-2, -0.7, 0.7, 2].map((x) => (
            <Win key={x} position={[x, 1.9, 2.01]} size={[0.6, 1.4]} />
          ))}
        </group>
      );
    case "cine":
      return (
        <group>
          <mesh {...s} position={[0, 2.4, 0]}>
            <boxGeometry args={[7, 4.8, 5]} />
            <meshStandardMaterial color="#6d2a2a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.6, 2.6]}>
            <boxGeometry args={[5.4, 1.3, 0.3]} />
            <meshStandardMaterial color="#fff1c9" emissive="#ffc861" emissiveIntensity={2.6} />
          </mesh>
          <mesh {...s} position={[0, 2.5, 3]}>
            <boxGeometry args={[6, 0.25, 1.4]} />
            <meshStandardMaterial color="#2a1a14" />
          </mesh>
          <Win position={[0, 1.2, 2.51]} size={[2.2, 2.2]} />
        </group>
      );
  }
}

/** Techo a dos aguas: un prisma triangular a lo largo de X. */
function Gable({
  position,
  size,
  rise,
  color,
}: {
  position: [number, number, number];
  size: [number, number];
  rise: number;
  color: string;
}) {
  const geo = useMemo(() => {
    const [w, d] = size;
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    shape.lineTo(d / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [size, rise]);
  return (
    <mesh geometry={geo} position={position} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

function Steam() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.35 + i / g.children.length) % 1;
      c.position.y = 0.8 + t * 4;
      c.scale.setScalar(0.6 + t * 1.8);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.sin(t * Math.PI);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: 7 }).map((_, i) => (
        <mesh key={i} position={[Math.cos(i * 2.4) * 1.4, 1, Math.sin(i * 2.4) * 1.4]}>
          <sphereGeometry args={[0.8, 10, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.2} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Haz de luz dorado sobre los premios entregados. */
function Beam() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(clock.elapsedTime * 2) * 0.05;
  });
  return (
    <mesh ref={ref} position={[0, 16, 0]}>
      <cylinderGeometry args={[1.2, 2.6, 32, 24, 1, true]} />
      <meshBasicMaterial color="#ffd27a" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

/** Anillo que late en los lugares que faltan. */
function Pulse() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = (clock.elapsedTime * 0.6) % 1;
    m.scale.setScalar(1 + t * 1.2);
    (m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[0, 0.15, 0]}>
      <ringGeometry args={[4.2, 4.6, 48]} />
      <meshBasicMaterial color="#ffd27a" transparent opacity={0.4} depthWrite={false} />
    </mesh>
  );
}

/* ================= Cámara ================= */

function closeUp(i: number) {
  const p = placeAt(i);
  const y = padHeight(p);
  return { pos: new THREE.Vector3(p.x, y + 7.5, p.z + 15), look: new THREE.Vector3(p.x, y + 3, p.z) };
}

function CameraRig({ from, leavingTo, total }: { from: number | null; leavingTo: number | null; total: number }) {
  const camera = useThree((s) => s.camera);
  const anim = useRef<{
    fromPos: THREE.Vector3;
    fromLook: THREE.Vector3;
    toPos: THREE.Vector3;
    toLook: THREE.Vector3;
    t0: number;
    dur: number;
  } | null>(null);
  const look = useRef(new THREE.Vector3());

  // Entrada: desde el premio del que se viene, o desde lejos.
  useEffect(() => {
    const start = from != null && from >= 0 && from < total ? closeUp(from) : ESTABLISH;
    camera.position.copy(start.pos);
    look.current.copy(start.look);
    camera.lookAt(look.current);
    anim.current = {
      fromPos: start.pos.clone(),
      fromLook: start.look.clone(),
      toPos: OVERVIEW.pos.clone(),
      toLook: OVERVIEW.look.clone(),
      t0: -1,
      dur: from != null && from >= 0 ? 1.8 : 3.2,
    };
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Salida: vuela hacia el lugar elegido.
  useEffect(() => {
    if (leavingTo == null) return;
    const target =
      leavingTo >= 0 && leavingTo < total
        ? closeUp(leavingTo)
        : { pos: new THREE.Vector3(0, 30, 30), look: new THREE.Vector3(0, 0, -6) };
    anim.current = {
      fromPos: camera.position.clone(),
      fromLook: look.current.clone(),
      toPos: target.pos,
      toLook: target.look,
      t0: -1,
      dur: 1.2,
    };
  }, [leavingTo, total, camera]);

  useFrame(({ clock }) => {
    const a = anim.current;
    const now = clock.elapsedTime;
    if (a) {
      if (a.t0 < 0) a.t0 = now;
      const k = Math.min(1, (now - a.t0) / a.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(a.fromPos, a.toPos, e);
      look.current.lerpVectors(a.fromLook, a.toLook, e);
      if (k >= 1 && leavingTo == null) anim.current = null;
    } else {
      // Deriva suave para que la escena respire.
      camera.position.set(
        OVERVIEW.pos.x + Math.sin(now * 0.08) * 5,
        OVERVIEW.pos.y + Math.sin(now * 0.11) * 1.5,
        OVERVIEW.pos.z + Math.cos(now * 0.08) * 2,
      );
      look.current.copy(OVERVIEW.look);
    }
    camera.lookAt(look.current);
  });
  return null;
}

/* ================= Escena ================= */

export default function Island3D({
  results,
  done,
  from,
  leavingTo,
  onPick,
}: {
  results: AwardResult[];
  done: string[];
  from: number | null;
  leavingTo: number | null;
  onPick: (i: number) => void;
}) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ fov: 42, near: 0.5, far: 4000, position: ESTABLISH.pos.toArray() }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={(state) => {
        state.gl.toneMappingExposure = 0.78;
      }}
    >
      <fogExp2 attach="fog" args={["#e7a77c", 0.0042]} />
      <Sky distance={4500} sunPosition={SUN.toArray()} turbidity={7} rayleigh={2.6} mieCoefficient={0.006} mieDirectionalG={0.86} />
      <hemisphereLight args={["#ffd9b5", "#3a4630", 1.05]} />
      <directionalLight
        castShadow
        color="#ffbf86"
        intensity={2.6}
        position={SUN.clone().multiplyScalar(120).toArray()}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-camera-far={400}
        shadow-bias={-0.0004}
      />
      <Ocean />
      <Terrain />
      <Forest />
      {results.map((r, i) => {
        const p = placeAt(i);
        const y = padHeight(p);
        const isDone = done.includes(r.award.id);
        const slot = slotFor(i);
        return (
          <group
            key={r.award.id}
            position={[p.x, y, p.z]}
            onClick={(e) => {
              e.stopPropagation();
              onPick(i);
            }}
            onPointerOver={() => (document.body.style.cursor = "pointer")}
            onPointerOut={() => (document.body.style.cursor = "")}
          >
            <Building kind={p.kind} />
            {isDone ? <Beam /> : <Pulse />}
            <pointLight position={[0, 4, 4]} color="#ffb766" intensity={isDone ? 40 : 18} distance={16} />
            <Html
              position={[0, p.kind === "mirador" ? 15.5 : 9, 0]}
              center
              distanceFactor={36}
              zIndexRange={[20, 0]}
              style={{ opacity: leavingTo == null ? 1 : 0, transition: "opacity 0.3s" }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPick(i);
                }}
                className={`relative flex cursor-pointer flex-col items-center rounded-2xl border-2 px-5 py-2 text-center whitespace-nowrap shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-sm ${
                  isDone ? "border-[#e9c46a] bg-[#1b140a]/85" : "border-[#f3dcae]/50 bg-[#120d08]/70"
                }`}
              >
                <span className="text-[15px] font-semibold tracking-[0.18em] text-[#f3dcae]/80 uppercase">{slot.place}</span>
                <span className={`font-display text-[30px] leading-tight italic ${isDone ? "text-gold" : "text-ivory"}`}>
                  {r.award.emoji} {r.award.title}
                </span>
                {isDone && r.winners.length > 0 && (
                  <span className="mt-1 flex items-center gap-2 text-[20px] font-semibold text-gold-light">
                    {r.winners.slice(0, 2).map((w) => (
                      <span key={w.id} className="h-9 w-9 overflow-hidden rounded-full shadow-[0_0_0_2px_#e9c46a]">
                        <Avatar candidate={w} textClass="text-sm" />
                      </span>
                    ))}
                    🏆 {r.winners.map((w) => w.name).join(" & ")}
                  </span>
                )}
              </button>
            </Html>
          </group>
        );
      })}
      <CameraRig from={from} leavingTo={leavingTo} total={results.length} />
    </Canvas>
  );
}
