"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { banter } from "@/lib/banter";

/**
 * Los amigos sueltos por la isla: cada uno pasea y hace pavadas al azar, sin guion.
 * Nada es fijo: dónde aparecen, qué hacen, cuánto dura y qué llevan puesto cambia cada vez.
 */

/** Lo que los muñecos necesitan saber del terreno. */
export interface Ground {
  height: (x: number, z: number) => number;
  /** ¿Se puede pisar? (sin árboles, edificios, fuente ni agua) */
  walkable: (x: number, z: number) => boolean;
}

/* ================= Poses ================= */

const REST = {
  /** Corrimientos en el piso y altura. */
  ox: 0,
  oz: 0,
  y: 0,
  /** Giro sobre el eje vertical, voltereta y vuelta carnero. */
  spin: 0,
  flip: 0,
  roll: 0,
  squash: 1,
  head: 1,
  headX: 0,
  headY: 0,
  headZ: 0,
  /** Brazos y piernas: X hacia adelante (negativo), Out hacia afuera. */
  armLX: 0,
  armRX: 0,
  armLOut: 0.12,
  armROut: 0.12,
  legLX: 0,
  legRX: 0,
  legLOut: 0,
  legROut: 0,
};
type Pose = typeof REST;
const KEYS = Object.keys(REST) as (keyof Pose)[];
const ANGLES = ["spin", "flip", "roll"] as const;
const { sin, cos, abs, PI, min, max } = Math;

interface Act {
  emoji?: string;
  /** t = segundos desde que empezó, k = avance de 0 a 1. */
  pose: (p: Pose, t: number, k: number) => void;
}

const ACTS: Record<string, Act> = {
  disco: {
    emoji: "🪩",
    pose: (p, t) => {
      const up = sin(t * 7) > 0;
      p.armLOut = up ? 2.5 : 0.3;
      p.armROut = up ? 0.3 : 2.5;
      p.roll = sin(t * 7) * 0.2;
      p.y = abs(sin(t * 7)) * 0.15;
      p.spin = sin(t * 1.7) * 0.9;
      p.legLOut = p.legROut = 0.25;
    },
  },
  floss: {
    emoji: "🎵",
    pose: (p, t) => {
      const s = sin(t * 10);
      p.armLX = p.armRX = cos(t * 5) > 0 ? 0.5 : -0.5;
      p.armLOut = 0.2 + s * 0.8;
      p.armROut = 0.2 - s * 0.8;
      p.roll = -s * 0.22;
      p.ox = s * 0.15;
    },
  },
  guitarra: {
    emoji: "🎸",
    pose: (p, t) => {
      p.armLX = -1.2;
      p.armLOut = 0.9;
      p.armRX = -0.7 + sin(t * 18) * 0.4;
      p.armROut = -0.2;
      p.headX = sin(t * 9) * 0.55;
      p.flip = -0.25;
      p.legLOut = p.legROut = 0.4;
      p.y = max(0, sin(t * 3)) * 0.35;
    },
  },
  mortales: {
    emoji: "🤸",
    pose: (p, t) => {
      const c = t % 1.5;
      const air = min(1, c / 0.95);
      p.flip = -2 * PI * (Math.floor(t / 1.5) + air);
      p.y = sin(air * PI) * 2.3;
      p.armLOut = p.armROut = 2.6;
      p.legLX = p.legRX = c < 0.95 ? -1.2 : 0;
    },
  },
  vertical: {
    emoji: "🙃",
    pose: (p, t) => {
      p.flip = PI + sin(t * 2.2) * 0.14;
      p.y = 0.2;
      p.armLOut = p.armROut = 2.9;
      p.legLOut = 0.3 + sin(t * 5) * 0.4;
      p.legROut = 0.3 - sin(t * 5) * 0.4;
      p.ox = sin(t * 1.3) * 0.6;
    },
  },
  siesta: {
    emoji: "💤",
    pose: (p, t) => {
      p.flip = -PI / 2;
      p.y = -0.72;
      p.squash = 1 + sin(t * 2) * 0.05;
      p.armLOut = p.armROut = 2.4;
      p.legLX = -0.5;
    },
  },
  mareado: {
    emoji: "😵‍💫",
    pose: (p, t, k) => {
      if (k < 0.55) {
        p.spin = t * 13;
        p.armLOut = p.armROut = 1.55;
      } else if (k < 0.72) {
        p.roll = sin(t * 8) * 0.5;
        p.headZ = sin(t * 6) * 0.5;
      } else {
        p.flip = PI / 2;
        p.y = -0.72;
        p.armLOut = p.armROut = 1.9;
        p.legLOut = p.legROut = 0.5;
      }
    },
  },
  breakdance: {
    emoji: "🔥",
    pose: (p, t) => {
      p.flip = -PI / 2;
      p.y = -0.65;
      p.spin = t * 9;
      p.legLX = -1.3 + sin(t * 8) * 0.5;
      p.legRX = -1.3 - sin(t * 8) * 0.5;
      p.legLOut = p.legROut = 0.7;
      p.armLOut = p.armROut = 1.2;
    },
  },
  flexiones: {
    emoji: "💪",
    pose: (p, t, k) => {
      // Arranca con todo y al final ya no puede más.
      const down = k < 0.75 ? (sin(t * 6) + 1) / 2 : 1;
      p.flip = PI / 2 - 0.2 * (1 - down);
      p.y = -0.72 + 0.4 * (1 - down);
      p.armLX = p.armRX = k < 0.75 ? -1.45 : -2.6;
      p.armLOut = p.armROut = 0.3 + down * 0.4;
    },
  },
  robot: {
    emoji: "🤖",
    pose: (p, t) => {
      const s = Math.floor(t * 2.4);
      p.armLX = s % 2 ? -1.57 : 0;
      p.armRX = s % 2 ? 0 : -1.57;
      p.armLOut = s % 4 === 3 ? 1.57 : 0.1;
      p.headY = [0, 0.8, 0, -0.8][s % 4];
      p.spin = s * 0.4;
      p.y = s % 2 ? 0.06 : 0;
    },
  },
  gallina: {
    emoji: "🐔",
    pose: (p, t, k) => {
      const fly = k < 0.7;
      p.armLOut = p.armROut = fly ? 1.4 + sin(t * 26) * 0.8 : 1.6;
      p.y = fly ? sin((k / 0.7) * PI * 0.5) * 2.6 + sin(t * 5) * 0.15 : -0.72;
      p.flip = fly ? 0.45 : PI / 2;
      p.legLX = fly ? sin(t * 20) * 0.6 : 0;
      p.legRX = fly ? -sin(t * 20) * 0.6 : 0;
    },
  },
  abejas: {
    emoji: "🐝",
    pose: (p, t) => {
      const a = t * 4.2;
      p.ox = cos(a) * 1.7 - 1.7;
      p.oz = sin(a) * 1.7;
      p.spin = -a;
      run(p, t * 18);
      p.armLOut = 2.6 + sin(t * 22) * 0.4;
      p.armROut = 2.6 - sin(t * 22) * 0.4;
    },
  },
  emergencia: {
    emoji: "💩",
    pose: (p, t) => {
      p.y = -0.38;
      p.legLX = p.legRX = -1.35;
      p.flip = 0.3;
      p.armLX = p.armRX = -1.1;
      p.headX = -0.2;
      p.ox = sin(t * 34) * 0.035;
      p.squash = 1 + sin(t * 3) * 0.05;
    },
  },
  cabezon: {
    emoji: "🎈",
    pose: (p, t, k) => {
      p.head = k < 0.85 ? 1 + k * 2.1 : 0.55;
      p.y = k < 0.85 ? k * 1.5 : 0;
      p.headZ = sin(t * 3) * 0.25;
      p.armLOut = p.armROut = k * 1.5;
      p.legLX = sin(t * 8) * 0.5 * k;
      p.legRX = -p.legLX;
    },
  },
  selfie: {
    emoji: "🤳",
    pose: (p, t) => {
      const s = Math.floor(t * 1.1);
      p.armRX = -2.1;
      p.armROut = 0.3;
      p.headZ = s % 2 ? 0.45 : -0.45;
      p.headX = -0.2;
      p.armLOut = s % 3 === 0 ? 2.5 : 0.9;
      p.roll = s % 2 ? 0.15 : -0.15;
      p.legLX = s % 3 === 1 ? 1.2 : 0;
    },
  },
  estrellita: {
    emoji: "⭐",
    pose: (p, t) => {
      const j = abs(sin(t * 5));
      p.y = j * 0.5;
      p.armLOut = p.armROut = 0.2 + j * 2.6;
      p.legLOut = p.legROut = j * 0.6;
    },
  },
};
const ACT_NAMES = Object.keys(ACTS);

function run(p: Pose, phase: number, amp = 0.95) {
  p.legLX = sin(phase) * amp;
  p.legRX = -sin(phase) * amp;
  p.armLX = -sin(phase) * amp;
  p.armRX = sin(phase) * amp;
  p.y = abs(cos(phase)) * 0.12;
}

interface Gait {
  speed: number;
  pose: (p: Pose, t: number) => void;
}

const GAITS: Gait[] = [
  { speed: 2.6, pose: (p, t) => run(p, t * 8, 0.65) },
  // Corriendo con los brazos en alto
  {
    speed: 6.5,
    pose: (p, t) => {
      run(p, t * 16);
      p.armLX = p.armRX = 0;
      p.armLOut = 2.6 + sin(t * 17) * 0.4;
      p.armROut = 2.6 - sin(t * 17) * 0.4;
      p.flip = 0.15;
    },
  },
  // A los saltitos
  {
    speed: 3.4,
    pose: (p, t) => {
      p.y = abs(sin(t * 6)) * 0.8;
      p.armLX = p.armRX = -1.3;
      p.squash = 0.88 + abs(sin(t * 6)) * 0.18;
    },
  },
  // Paso de ganso
  {
    speed: 2.8,
    pose: (p, t) => {
      p.legLX = min(0, sin(t * 6)) * 1.5;
      p.legRX = min(0, -sin(t * 6)) * 1.5;
      p.armLX = sin(t * 6) * 1.2;
      p.armRX = -sin(t * 6) * 1.2;
      p.flip = -0.18;
    },
  },
  // Moonwalk: avanza de espaldas
  {
    speed: 2.4,
    pose: (p, t) => {
      run(p, t * 6, 0.5);
      p.y = 0;
      p.spin = PI;
      p.flip = 0.15;
      p.headX = 0.3;
    },
  },
  // Zombi
  {
    speed: 1.6,
    pose: (p, t) => {
      p.legLX = sin(t * 4) * 0.4;
      p.legRX = -sin(t * 4) * 0.4;
      p.armLX = -1.5 + sin(t * 3) * 0.12;
      p.armRX = -1.4 - sin(t * 3) * 0.12;
      p.roll = sin(t * 4) * 0.16;
      p.headZ = 0.4;
    },
  },
  // Rodando como un tronco… o como una vuelta carnero
  {
    speed: 4,
    pose: (p, t) => {
      p.flip = t * 7;
      p.y = -0.35;
      p.legLX = p.legRX = -1.9;
      p.armLX = p.armRX = -1.4;
      p.headX = 0.7;
    },
  },
];

/* ================= Cerebro ================= */

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];

interface Brain {
  x: number;
  z: number;
  heading: number;
  pose: Pose;
  target: Pose;
  act: string | null;
  gait: Gait;
  goal: { x: number; z: number } | null;
  t: number;
  dur: number;
  /** En una charla: con quién, y si le toca hablar. Mientras dura, no decide nada solo. */
  chat: { with: Brain; talking: boolean } | null;
}

/** Radio (en x, z) donde buscan lugar: lo de más al fondo no se ve desde la cámara. */
const AREA = { x: 46, back: -30, front: 40 };

function spawn(ground: Ground, others: (Brain | null)[]): Brain {
  let x = 0;
  let z = 9;
  for (let i = 0; i < 300; i++) {
    const cx = rnd(-AREA.x, AREA.x);
    const cz = rnd(AREA.back, AREA.front);
    if (!ground.walkable(cx, cz) || others.some((o) => o && Math.hypot(o.x - cx, o.z - cz) < 7)) continue;
    x = cx;
    z = cz;
    break;
  }
  const b: Brain = {
    x,
    z,
    heading: rnd(-PI, PI),
    pose: { ...REST },
    target: { ...REST },
    act: null,
    gait: GAITS[0],
    goal: null,
    t: 0,
    dur: 1,
    chat: null,
  };
  decide(b, ground, others);
  b.t = rnd(0, b.dur * 0.6);
  return b;
}

/** ¿Se puede ir en línea recta sin chocar nada? */
function clearPath(from: { x: number; z: number }, to: { x: number; z: number }, ground: Ground) {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  for (let s = 1; s <= dist; s += 0.8) {
    if (!ground.walkable(from.x + ((to.x - from.x) * s) / dist, from.z + ((to.z - from.z) * s) / dist)) return false;
  }
  return ground.walkable(to.x, to.z);
}

/** Un destino al que se llega en línea recta sin chocar nada. */
function findGoal(b: Brain, ground: Ground, others: (Brain | null)[]) {
  for (let i = 0; i < 30; i++) {
    const a = rnd(0, PI * 2);
    const dist = rnd(4, 20);
    const gx = b.x + cos(a) * dist;
    const gz = b.z + sin(a) * dist;
    if (gz < AREA.back || others.some((o) => o && o !== b && Math.hypot(o.x - gx, o.z - gz) < 4)) continue;
    const goal = { x: gx, z: gz };
    if (clearPath(b, goal, ground)) return goal;
  }
  return null;
}

/** Los giros completos se descuentan para no desenrollarse al cambiar de pose. */
function unwind(b: Brain) {
  for (const k of ANGLES) b.pose[k] -= Math.round(b.pose[k] / (2 * PI)) * 2 * PI;
}

/** ¿Y ahora qué hace? Puro azar; solo evita repetirse o copiar lo que ya está haciendo otro. */
function decide(b: Brain, ground: Ground, others: (Brain | null)[]) {
  const wasActing = b.act != null;
  unwind(b);
  b.t = 0;
  b.goal = Math.random() < (wasActing ? 0.75 : 0.2) ? findGoal(b, ground, others) : null;
  if (b.goal) {
    b.act = null;
    b.gait = pick(GAITS);
    b.dur = Math.hypot(b.goal.x - b.x, b.goal.z - b.z) / b.gait.speed;
    return;
  }
  const taken = others.map((o) => o?.act);
  b.act = pick(ACT_NAMES.filter((n) => n !== b.act && !taken.includes(n)));
  b.dur = rnd(4, 9);
  // Casi siempre de cara a la cámara, para que se vea la gracia.
  b.heading = rnd(-0.7, 0.7);
}

/* ================= Charlas ================= */

/** Dos que se cruzan y bardean a un tercero. Hay una sola a la vez, para que se llegue a leer. */
interface Chat {
  pair: [number, number];
  lines: string[];
  /** Frase actual; -1 mientras se acercan. */
  line: number;
  /** Segundos que le quedan a la frase (o al acercamiento, por si algo los traba). */
  left: number;
}

/** Media distancia entre los dos mientras charlan. */
const GAP = 1.7;
const projected = new THREE.Vector3();

/** Busca dos que estén cerca, a la vista y con el camino libre, y los manda a encontrarse. */
function startChat(names: string[], crowd: (Brain | null)[], ground: Ground, camera: THREE.Camera): Chat | null {
  const options: { i: number; j: number; dist: number; goals: [At2, At2] }[] = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = 0; j < names.length; j++) {
      const a = crowd[i];
      const b = crowd[j];
      // a es siempre el de la izquierda.
      if (i === j || !a || !b || a.x > b.x) continue;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      if (dist > 30) continue;
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      projected.set(x, ground.height(x, z) + 5, z).project(camera);
      if (abs(projected.x) > 0.7 || projected.y > 0.6 || projected.y < -0.65) continue;
      const goals: [At2, At2] = [
        { x: x - GAP, z },
        { x: x + GAP, z },
      ];
      if (clearPath(a, goals[0], ground) && clearPath(b, goals[1], ground)) options.push({ i, j, dist, goals });
    }
  }
  if (options.length === 0) return null;
  const { i, j, goals } = pick(options.sort((p, q) => p.dist - q.dist).slice(0, 4));
  const pair: [number, number] = Math.random() < 0.5 ? [i, j] : [j, i];
  const two = [crowd[i]!, crowd[j]!];
  two.forEach((b, k) => {
    unwind(b);
    b.act = null;
    b.gait = GAITS[k];
    b.goal = goals[k];
    b.t = 0;
    b.chat = { with: two[1 - k], talking: false };
  });
  const victim = pick(names.filter((_, k) => k !== i && k !== j));
  return { pair, lines: banter(victim), line: -1, left: 15 };
}
type At2 = { x: number; z: number };

/** Lo que tarda en leerse desde el sillón. */
const readingTime = (text: string) => 2.2 + text.length * 0.055;

function chatPose(p: Pose, t: number, talking: boolean) {
  if (talking) {
    // Gesticula con todo el cuerpo.
    p.armRX = -1.3 + sin(t * 9) * 0.5;
    p.armROut = 0.5;
    p.armLOut = 0.6 + sin(t * 6) * 0.4;
    p.headX = sin(t * 11) * 0.14;
    p.headZ = sin(t * 4) * 0.12;
    p.y = abs(sin(t * 5)) * 0.08;
  } else {
    // Se mata de risa agarrándose la panza.
    p.armLX = p.armRX = -0.8;
    p.armLOut = p.armROut = -0.25;
    p.flip = 0.12 + abs(sin(t * 3)) * 0.12;
    p.squash = 1 + sin(t * 16) * 0.04;
    p.headX = -0.15 + sin(t * 16) * 0.07;
  }
}

/* ================= Muñecos ================= */

const SHIRTS = ["#e5383b", "#3a86ff", "#ffd60a", "#38b000", "#ff7b00", "#b15cff", "#00c2c7", "#ff5fa2"];
const PANTS = ["#2b3a67", "#3d3d3d", "#6b4f35", "#22577a"];
const HAIR = ["#2a1a10", "#5b3a1e", "#c9973f", "#141414"];
const HATS = ["nada", "gorra", "cumple", "galera", "vincha"] as const;
const SKIN = "#eab587";
/** Más grandes que en la vida real, para que se vean desde lejos. */
const SIZE = 2;

const emojiCache = new Map<string, THREE.CanvasTexture>();
function emojiTexture(emoji: string) {
  let tex = emojiCache.get(emoji);
  if (!tex) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.font = "92px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(emoji, 64, 70);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    emojiCache.set(emoji, tex);
  }
  return tex;
}

type At = [x: number, y: number, z: number];

/** Pinta una pieza y la ubica; después se fusionan para dibujar cada muñeco en pocas pasadas. */
function part(geo: THREE.BufferGeometry, color: string, at: At = [0, 0, 0], scale: At = [1, 1, 1]) {
  geo.scale(...scale).translate(...at);
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function merge(parts: THREE.BufferGeometry[]) {
  const geo = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return geo;
}

function limb(color: string, tip: string, length: number, radius: number) {
  return merge([
    part(new THREE.CapsuleGeometry(radius, length - radius, 3, 8), color, [0, -length / 2, 0]),
    part(new THREE.SphereGeometry(radius * 1.25, 8, 6), tip, [0, -length, radius * 0.3]),
  ]);
}

function hat(kind: (typeof HATS)[number], color: string): THREE.BufferGeometry[] {
  const black = "#1c1c22";
  switch (kind) {
    case "gorra":
      return [
        part(new THREE.SphereGeometry(0.41, 14, 8, 0, PI * 2, 0, PI / 2), color, [0, 0.16, 0]),
        part(new THREE.BoxGeometry(0.46, 0.05, 0.3).rotateX(-0.25), color, [0, 0.24, 0.46]),
      ];
    case "cumple":
      return [part(new THREE.ConeGeometry(0.24, 0.6, 12), "#ff4d8d", [0, 0.62, 0])];
    case "galera":
      return [
        part(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), black, [0, 0.36, 0]),
        part(new THREE.CylinderGeometry(0.29, 0.27, 0.5, 16), black, [0, 0.62, 0]),
      ];
    case "vincha":
      return [part(new THREE.TorusGeometry(0.38, 0.05, 6, 20).rotateX(PI / 2), "#ffffff", [0, 0.14, 0])];
    default:
      return [];
  }
}

/** Un muñeco con ropa al azar: cuerpo, cabeza, brazo y pierna (los pares comparten la forma). */
function buildFigure(shirt: string) {
  const eyes = [0.14, -0.14].flatMap((x) => [
    part(new THREE.SphereGeometry(0.095, 10, 8), "#ffffff", [x, 0.02, 0.33]),
    part(new THREE.SphereGeometry(0.048, 8, 6), "#111111", [x, 0.02, 0.4]),
  ]);
  return {
    body: merge([part(new THREE.CapsuleGeometry(0.29, 0.34, 4, 12), shirt)]),
    head: merge([
      part(new THREE.SphereGeometry(0.38, 18, 14), SKIN),
      part(new THREE.SphereGeometry(0.39, 16, 10, 0, PI * 2, 0, PI * 0.45), pick(HAIR), [0, 0.06, -0.05]),
      ...eyes,
      part(new THREE.SphereGeometry(0.07, 10, 8), "#7a1f1f", [0, -0.15, 0.33], [1.5, 1, 0.5]),
      ...hat(pick(HATS), pick(SHIRTS)),
    ]),
    arm: limb(shirt, SKIN, 0.6, 0.09),
    leg: limb(pick(PANTS), "#f4f4f4", 0.68, 0.12),
  };
}

/** Más claro que lo normal: al atardecer, si no, quedan a contraluz. */
const PAINT = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(2.5, 2.5, 2.5) });

function Islander({
  name,
  index,
  ground,
  crowd,
  portal,
  showName,
  saying,
}: {
  name: string;
  index: number;
  ground: Ground;
  crowd: React.RefObject<(Brain | null)[]>;
  portal: React.RefObject<HTMLElement>;
  showName: boolean;
  /** Lo que está diciendo en una charla. */
  saying: string | null;
}) {
  const [hover, setHover] = useState(false);
  const [figure] = useState(() => buildFigure(SHIRTS[index % SHIRTS.length]));
  useEffect(() => () => Object.values(figure).forEach((g) => g.dispose()), [figure]);

  const root = useRef<THREE.Group>(null);
  const pivot = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const bubble = useRef<THREE.Sprite>(null);

  useFrame((_, delta) => {
    if (!root.current || !pivot.current || !head.current || !bubble.current) return;
    if (!armL.current || !armR.current || !legL.current || !legR.current) return;
    const dt = min(delta, 0.05);
    const b = (crowd.current[index] ??= spawn(ground, crowd.current));
    b.t += dt;
    if (b.t >= b.dur && !b.chat) decide(b, ground, crowd.current);

    Object.assign(b.target, REST);
    if (b.goal) {
      const left = Math.hypot(b.goal.x - b.x, b.goal.z - b.z);
      const step = min(left, b.gait.speed * dt);
      if (left > 0.01) {
        b.x += ((b.goal.x - b.x) / left) * step;
        b.z += ((b.goal.z - b.z) / left) * step;
      }
      const want = Math.atan2(b.goal.x - b.x, b.goal.z - b.z);
      if (left > 0.3) b.heading += Math.atan2(sin(want - b.heading), cos(want - b.heading)) * min(1, dt * 9);
      if (b.chat && left < 0.1) b.goal = null;
      else b.gait.pose(b.target, b.t);
    } else if (b.chat) {
      // De frente al otro, pero medio girado hacia la cámara.
      const o = b.chat.with;
      const want = Math.atan2(o.x - b.x, o.z - b.z + GAP);
      b.heading += Math.atan2(sin(want - b.heading), cos(want - b.heading)) * min(1, dt * 7);
      // El que llegó primero espera parado.
      if (!o.goal) chatPose(b.target, b.t, b.chat.talking);
    } else if (b.act) {
      ACTS[b.act].pose(b.target, b.t, b.t / b.dur);
    }

    const ease = 1 - Math.exp(-14 * dt);
    const p = b.pose;
    for (const k of KEYS) p[k] += (b.target[k] - p[k]) * ease;

    const x = b.x + p.ox * SIZE;
    const z = b.z + p.oz * SIZE;
    root.current.position.set(x, ground.height(x, z), z);
    pivot.current.position.y = 1 + p.y;
    pivot.current.rotation.set(p.flip, b.heading + p.spin, p.roll, "YXZ");
    pivot.current.scale.set(1 / Math.sqrt(p.squash), p.squash, 1 / Math.sqrt(p.squash));
    head.current.scale.setScalar(p.head);
    head.current.rotation.set(p.headX, p.headY, p.headZ);
    armL.current.rotation.set(p.armLX, 0, p.armLOut);
    armR.current.rotation.set(p.armRX, 0, -p.armROut);
    legL.current.rotation.set(p.legLX, 0, p.legLOut);
    legR.current.rotation.set(p.legRX, 0, -p.legROut);

    const emoji = b.act ? ACTS[b.act].emoji : undefined;
    const s = emoji ? min(1, b.t * 4, (b.dur - b.t) * 4) : 0;
    bubble.current.visible = s > 0.02;
    if (emoji && bubble.current.visible) {
      const mat = bubble.current.material;
      const tex = emojiTexture(emoji);
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      bubble.current.scale.setScalar(0.95 * s);
      bubble.current.position.y = 3.15 + max(0, p.y) + (p.head - 1) * 0.5 + sin(b.t * 3) * 0.08;
    }
  });

  return (
    <group ref={root} scale={SIZE}>
      {/* Zona para el mouse, más generosa que el muñeco. Sin onClick: el clic sigue de largo al edificio. */}
      <mesh
        visible={false}
        position-y={1.2}
        onPointerOver={(e) => {
          // Solo el de adelante muestra el nombre.
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
      >
        <sphereGeometry args={[1.25, 8, 6]} />
      </mesh>

      <group ref={pivot}>
        <group position-y={-1}>
          <group ref={legL} position={[0.16, 0.78, 0]}>
            <mesh geometry={figure.leg} material={PAINT} />
          </group>
          <group ref={legR} position={[-0.16, 0.78, 0]}>
            <mesh geometry={figure.leg} material={PAINT} />
          </group>
          <mesh position-y={1.08} castShadow geometry={figure.body} material={PAINT} />
          <group ref={armL} position={[0.32, 1.32, 0]}>
            <mesh geometry={figure.arm} material={PAINT} />
          </group>
          <group ref={armR} position={[-0.32, 1.32, 0]}>
            <mesh geometry={figure.arm} material={PAINT} />
          </group>
          <group ref={head} position-y={1.82}>
            <mesh castShadow geometry={figure.head} material={PAINT} />
          </group>
        </group>
      </group>

      <sprite ref={bubble} visible={false}>
        <spriteMaterial transparent depthWrite={false} fog={false} toneMapped={false} />
      </sprite>

      {saying && showName && (
        <Html portal={portal} position={[0, 3.3, 0]} zIndexRange={[60, 50]} style={{ pointerEvents: "none" }}>
          <div className="relative w-max max-w-[30vw] -translate-x-1/2 -translate-y-full rounded-[2vh] bg-ivory px-[1em] py-[0.6em] text-center text-[clamp(1rem,2.7vh,4rem)] leading-tight font-semibold text-balance text-ink shadow-[0_0.6vh_2.5vh_rgba(0,0,0,0.5)]">
            <span className="block text-[0.75em] font-bold text-[#9a6a10]">{name}</span>
            {saying}
            <span className="absolute -bottom-[0.45em] left-1/2 size-[0.9em] -translate-x-1/2 rotate-45 bg-ivory" />
          </div>
        </Html>
      )}

      {hover && showName && !saying && (
        <Html portal={portal} position={[0, 3.9, 0]} center zIndexRange={[40, 30]} style={{ pointerEvents: "none" }}>
          <span className="block rounded-full bg-[#1b140a]/90 px-[0.7em] py-[0.15em] text-[clamp(1rem,3vh,4rem)] font-bold whitespace-nowrap text-gold-light shadow-[0_0_0_2px_#e9c46a]">
            {name}
          </span>
        </Html>
      )}
    </group>
  );
}

export function Islanders({
  names,
  ground,
  portal,
  showNames,
}: {
  names: string[];
  ground: Ground;
  portal: React.RefObject<HTMLElement>;
  showNames: boolean;
}) {
  const crowd = useRef<(Brain | null)[]>([]);
  const events = useThree((s) => s.events);
  const canvas = useThree((s) => s.gl.domElement);
  const last = useRef(0);
  const chat = useRef<Chat | null>(null);
  const wait = useRef(3);
  const [saying, setSaying] = useState<{ who: number; text: string } | null>(null);

  // Las charlas: se encuentran, hablan por turnos y cada uno sigue con lo suyo.
  useFrame(({ camera }, delta) => {
    const dt = min(delta, 0.05);
    const c = chat.current;
    if (!c) {
      wait.current -= dt;
      // Hacen falta dos que hablen y uno de quien hablar.
      if (wait.current > 0 || !showNames || names.length < 3) return;
      chat.current = startChat(names, crowd.current, ground, camera);
      wait.current = 1;
      return;
    }
    const two = c.pair.map((i) => crowd.current[i]!);
    c.left -= dt;
    if (c.line < 0 ? two.some((b) => b.goal) && c.left > 0 : c.left > 0) return;

    c.line++;
    if (c.line < c.lines.length) {
      const turn = c.line % 2;
      two.forEach((b, k) => {
        b.goal = null;
        b.chat!.talking = k === turn;
      });
      c.left = readingTime(c.lines[c.line]);
      setSaying({ who: c.pair[turn], text: c.lines[c.line] });
      return;
    }
    for (const b of two) {
      b.chat = null;
      decide(b, ground, crowd.current);
    }
    chat.current = null;
    wait.current = rnd(3, 8);
    setSaying(null);
  });

  // Ellos se mueven aunque el mouse esté quieto: se vuelve a mirar quién quedó debajo.
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.15) return;
    last.current = clock.elapsedTime;
    if (canvas.matches(":hover")) events.update?.();
  });

  return names.map((name, i) => (
    <Islander
      key={name}
      name={name}
      index={i}
      ground={ground}
      crowd={crowd}
      portal={portal}
      showName={showNames}
      saying={saying?.who === i ? saying.text : null}
    />
  ));
}
