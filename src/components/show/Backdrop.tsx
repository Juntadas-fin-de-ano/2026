"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";

/** Polvo dorado que flota + gradientes que se mueven lento. */
export function Backdrop({ intensity = 1 }: { intensity?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intensityRef = useRef(intensity);
  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const N = 110;
    const parts = Array.from({ length: N }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.8 + 0.4,
      vy: Math.random() * 0.00025 + 0.00008,
      vx: (Math.random() - 0.5) * 0.0001,
      tw: Math.random() * Math.PI * 2,
      tws: Math.random() * 0.03 + 0.01,
    }));

    let raf = 0;
    const draw = () => {
      const k = intensityRef.current;
      ctx.clearRect(0, 0, w, h);
      const scale = Math.min(w, h) / 1080;
      for (const p of parts) {
        p.y -= p.vy * (0.6 + k);
        p.x += p.vx;
        p.tw += p.tws;
        if (p.y < -0.02) {
          p.y = 1.02;
          p.x = Math.random();
        }
        const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.tw))) * Math.min(1, 0.4 + k * 0.6);
        const r = p.r * scale * 2.2;
        const g = ctx.createRadialGradient(p.x * w, p.y * h, 0, p.x * w, p.y * h, r * 3);
        g.addColorStop(0, `rgba(255, 236, 180, ${a})`);
        g.addColorStop(0.4, `rgba(233, 196, 106, ${a * 0.5})`);
        g.addColorStop(1, "rgba(233, 196, 106, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-ink">
      <motion.div
        className="absolute -top-1/3 -left-1/4 h-[90vh] w-[90vh] rounded-full bg-[radial-gradient(circle,rgba(233,196,106,0.22),transparent_65%)] blur-3xl"
        animate={{ x: ["0vw", "35vw", "10vw", "0vw"], y: ["0vh", "20vh", "45vh", "0vh"] }}
        transition={{ duration: 38, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -right-1/4 -bottom-1/3 h-[100vh] w-[100vh] rounded-full bg-[radial-gradient(circle,rgba(110,20,35,0.5),transparent_65%)] blur-3xl"
        animate={{ x: ["0vw", "-30vw", "-8vw", "0vw"], y: ["0vh", "-25vh", "-10vh", "0vh"] }}
        transition={{ duration: 46, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute top-1/4 left-1/3 h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(circle,rgba(168,121,42,0.18),transparent_65%)] blur-3xl"
        animate={{ x: ["0vw", "-20vw", "15vw", "0vw"], y: ["0vh", "10vh", "-15vh", "0vh"] }}
        transition={{ duration: 52, repeat: Infinity, ease: "easeInOut" }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.75)_100%)]" />
    </div>
  );
}
