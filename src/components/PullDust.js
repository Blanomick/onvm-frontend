import React, { useEffect, useRef } from "react";
import { calmMotion } from "../utils/inbox";

// Tirer vers le bas pour actualiser : des grains de poussière forment le logo ONVM
const HEIGHT = 104;
const NEED = 78;
const W = 30;
const STEP = 2.3;
let shape = null;

function loadShape() {
  if (!shape) {
    shape = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        const n = 96;
        c.width = n; c.height = n;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n).data;
        const on = [];
        let x0 = n; let x1 = 0; let y0 = n; let y1 = 0;
        for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
          const k = (y * n + x) * 4;
          if (d[k + 3] > 100 && d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11 < 195) {
            on.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          }
        }
        if (!on.length) { resolve([]); return; }
        const k = W / (x1 - x0 + 1);
        const cells = new Set(on.map(([x, y]) => `${Math.floor((x - x0) * k)},${Math.floor((y - y0) * k)}`));
        const h = Math.ceil((y1 - y0 + 1) * k);
        const r = () => Math.random() + Math.random() - 1;
        resolve([...cells].map((s) => {
          const [x, y] = s.split(",").map(Number);
          return { x: (x - W / 2) * STEP, y: (y - h / 2) * STEP, dx: r() * 170, dy: r() * 46, wait: (x / W) * 0.25 + Math.random() * 0.15, light: Math.random() < 0.35 };
        }));
      };
      img.onerror = () => resolve([]);
      img.src = "/logo512.png";
    });
  }
  return shape;
}

export default function PullDust({ onRefresh, children }) {
  const box = useRef(null);
  const moved = useRef(null);
  const canvas = useRef(null);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    const root = box.current;
    const slide = moved.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!root || !ctx) return undefined;
    let grains = [];
    loadShape().then((g) => { grains = g; });
    let raf = 0; let start = null; let pull = 0; let busy = false; let alive = true;

    const draw = (form, out = 0, shine = -1) => {
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const w = root.clientWidth;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(HEIGHT * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, HEIGHT);
      grains.forEach((g) => {
        const p = Math.min(1, Math.max(0, (form - g.wait) / 0.6));
        const e = 1 - (1 - p) ** 3;
        const a = Math.min(1, p * 2.4) * (1 - out);
        if (a <= 0.02) return;
        const lit = shine >= 0 && Math.abs(g.x / (W * STEP) + 0.5 - shine) < 0.13;
        ctx.globalAlpha = a;
        ctx.fillStyle = lit ? "#cdbbff" : g.light ? "#a78bff" : "#6a48f5";
        const s = lit ? 2.6 : 2.1;
        ctx.fillRect(w / 2 + g.x + g.dx * (1 - e) - g.dx * 0.6 * out, HEIGHT / 2 + g.y + g.dy * (1 - e) - (30 + Math.abs(g.dy)) * out, s, s);
      });
      ctx.globalAlpha = 1;
    };
    const place = (y, smooth) => {
      slide.style.transition = smooth ? "transform .42s cubic-bezier(.22,.9,.24,1)" : "none";
      slide.style.transform = y ? `translateY(${y}px)` : "";
      cv.style.opacity = y || smooth ? "1" : "0";
    };
    const run = async () => {
      busy = true;
      place(HEIGHT, true);
      try { navigator.vibrate?.(12); } catch { /* pas de vibreur */ }
      const t0 = performance.now();
      const from = Math.min(1, pull / NEED);
      let finished = false;
      const loop = (t) => {
        if (!alive || finished) return;
        const s = (t - t0) / 1000;
        draw(Math.min(1, from + s * 1.6), 0, s > 0.35 ? ((s - 0.35) % 1.1) / 1.1 : -1);
        raf = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(raf);
      if (calmMotion()) draw(1); else raf = requestAnimationFrame(loop);
      await Promise.all([Promise.resolve(refresh.current?.()).catch(() => undefined), new Promise((r) => setTimeout(r, 850))]);
      if (!alive) return;
      finished = true;
      cancelAnimationFrame(raf);
      place(0, true);
      const t1 = performance.now();
      const leave = (t) => {
        if (!alive) return;
        const o = Math.min(1, (t - t1) / 420);
        draw(1, o);
        if (o < 1) raf = requestAnimationFrame(leave);
        else { busy = false; slide.style.transform = ""; slide.style.transition = ""; }
      };
      raf = requestAnimationFrame(leave);
      pull = 0;
    };
    const down = (e) => { start = !busy && e.touches.length === 1 && window.scrollY <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false } : null; };
    const move = (e) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = Math.abs(e.touches[0].clientX - start.x);
      if (!start.on) {
        if (dx > 10 && dx > dy) { start = null; return; }
        if (dy < 10) { if (dy < -6) start = null; return; }
        start.on = true;
      }
      if (e.cancelable) e.preventDefault();
      pull = Math.max(0, Math.min(HEIGHT + 16, (dy - 10) * 0.5));
      place(pull);
      draw(pull / NEED);
    };
    const up = () => {
      const was = start?.on;
      start = null;
      if (!was || busy) return;
      if (pull >= NEED) run();
      else { pull = 0; place(0, true); setTimeout(() => { if (alive && !busy && !start) { ctx.clearRect(0, 0, cv.width, cv.height); slide.style.transition = ""; } }, 430); }
    };
    root.addEventListener("touchstart", down, { passive: true });
    root.addEventListener("touchmove", move, { passive: false });
    root.addEventListener("touchend", up);
    root.addEventListener("touchcancel", up);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      root.removeEventListener("touchstart", down);
      root.removeEventListener("touchmove", move);
      root.removeEventListener("touchend", up);
      root.removeEventListener("touchcancel", up);
    };
  }, []);

  return (
    <div className="ibx-pull" ref={box}>
      <canvas ref={canvas} aria-hidden="true" style={{ height: HEIGHT }} />
      <div className="ibx-pull__in" ref={moved}>{children}</div>
    </div>
  );
}
