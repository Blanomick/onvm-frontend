import React, { useEffect, useRef } from "react";

// ✨ Aperçu de la signature en poussière : le logo et le @nom se défont grain
// par grain, la traînée traverse l'image et se reforme à l'autre coin.
// (La vraie vidéo est fabriquée par le serveur avec le même dessin.)
const MOVE = 2.5;
const REST = 2.6;
const smooth = (t) => t * t * (3 - 2 * t);

function loadLogo() {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "/onvm-signature.png";
  });
}

export default function DustSign({ name }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d", { willReadFrequently: false });
    if (!ctx) return undefined;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let stopped = false;
    let scene = null;
    let begin = 0;
    let logo = null;

    const makeSprite = (right, unit, dpr) => {
      const w0 = unit * 0.31;
      const h0 = (w0 * logo.height) / logo.width;
      const size = Math.max(10, unit * 0.039);
      const c = document.createElement("canvas");
      const g = c.getContext("2d");
      const font = `700 ${size * dpr}px "Space Grotesk", Inter, sans-serif`;
      g.font = font;
      const text = `@${name}`;
      const tw = g.measureText(text).width / dpr;
      const w = Math.max(w0, tw + 10);
      const h = h0 + size * 1.5;
      c.width = Math.ceil(w * dpr);
      c.height = Math.ceil(h * dpr);
      g.drawImage(logo, (right ? w - w0 : 0) * dpr, 0, w0 * dpr, h0 * dpr);
      g.font = font;
      g.fillStyle = "#fff";
      g.shadowColor = "rgba(0,0,0,.6)";
      g.shadowBlur = 3 * dpr;
      g.textAlign = right ? "right" : "left";
      g.fillText(text, (right ? w - 5 : 5) * dpr, (h0 + size * 0.9) * dpr);
      const cell = Math.max(2, Math.round(1.6 * dpr));
      const data = g.getImageData(0, 0, c.width, c.height).data;
      const cells = [];
      const ink = [];
      for (let y = 0; y < c.height; y += cell) {
        for (let x = 0; x < c.width; x += cell) {
          let a = 0; let l = 0;
          for (let j = 0; j < cell; j += 1) {
            for (let i = 0; i < cell; i += 1) {
              if (x + i < c.width && y + j < c.height) {
                const k = ((y + j) * c.width + x + i) * 4;
                a += data[k + 3]; l += (data[k] * data[k + 3]) / 255;
              }
            }
          }
          if (a > 0) cells.push({ x, y, r: Math.random() * 0.22 });
          if (l / (cell * cell) > 80) ink.push(cells[cells.length - 1]);
        }
      }
      return { c, cell, cells, ink, w: c.width, h: c.height };
    };

    const layout = () => {
      const box = cv.parentElement.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(box.width * dpr);
      cv.height = Math.round(box.height * dpr);
      const unit = Math.min(box.width, box.height);
      const A = makeSprite(false, unit, dpr);
      const B = makeSprite(true, unit, dpr);
      A.X = Math.round(cv.width * 0.03); A.Y = Math.round(cv.height * 0.13);
      B.X = Math.round(cv.width * 0.97 - B.w); B.Y = Math.round(cv.height * 0.86 - B.h);
      const trip = (from, to) => {
        const dir = Math.sign(to.X - from.X) || 1;
        const leave = (p) => 0.62 * (dir > 0 ? 1 - p.x / from.w : p.x / from.w) + p.r;
        const land = (p) => 1.45 + 0.75 * (dir > 0 ? 1 - p.x / to.w : p.x / to.w) + p.r;
        const dx = to.X - from.X; const dy = to.Y - from.Y;
        const len = Math.hypot(dx, dy) || 1;
        const bend = 0.24 * Math.min(cv.width, len) * (dy >= 0 ? 1 : -1);
        const n = Math.min(2600, Math.max(1400, from.ink.length));
        const grains = Array.from({ length: from.ink.length && to.ink.length ? n : 0 }, () => {
          const p = from.ink[Math.floor(Math.random() * from.ink.length)];
          const q = to.ink[Math.floor(Math.random() * to.ink.length)];
          const wide = Math.random() < 0.22 ? 1 : 0.34;
          const s = (Math.random() + Math.random() + Math.random() - 1.5) * 0.9 * wide;
          return {
            x0: from.X + p.x, y0: from.Y + p.y, x1: to.X + q.x, y1: to.Y + q.y, t0: leave(p), t1: land(q),
            cx: (dy / len) * bend * (0.7 + s) + (Math.random() - 0.5) * 0.1 * cv.width * wide,
            cy: (-dx / len) * bend * (0.7 + s) + (Math.random() - 0.5) * 0.1 * cv.width * wide,
            w: 5 + Math.random() * 6, p: Math.random() * 6.28, r: (0.004 + Math.random() * 0.015) * cv.width,
            c: Math.random() < 0.3 ? "#b9a8ff" : "#fff", a: 0.65 + Math.random() * 0.35, d: (Math.random() < 0.4 ? 1.5 : 1) * Math.max(1, dpr * 0.7),
          };
        });
        return { from, to, leave, land, grains };
      };
      scene = [trip(A, B), trip(B, A)];
    };

    const logoAt = (s, seen) => {
      if (!seen) { ctx.drawImage(s.c, s.X, s.Y); return; }
      for (const p of s.cells) if (seen(p)) ctx.drawImage(s.c, p.x, p.y, s.cell, s.cell, s.X + p.x, s.Y + p.y, s.cell, s.cell);
    };

    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (!scene) return;
      if (!begin) begin = now;
      const total = (now - begin) / 1000;
      const lap = MOVE + REST;
      const trip = scene[Math.floor(total / lap) % 2];
      const t = (total % lap) - REST;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.globalAlpha = 1;
      if (t < 0 || calm) { logoAt(calm ? scene[0].from : trip.from); return; }
      logoAt(trip.from, (p) => t < trip.leave(p));
      logoAt(trip.to, (p) => t >= trip.land(p));
      for (const g of trip.grains) {
        if (t < g.t0 || t >= g.t1) continue;
        const raw = (t - g.t0) / (g.t1 - g.t0);
        const m = smooth(raw);
        const arch = 4 * m * (1 - m);
        const wob = Math.sin(Math.PI * raw) * g.r;
        ctx.globalAlpha = g.a * (0.75 + 0.25 * Math.sin(t * 13 + g.p));
        ctx.fillStyle = g.c;
        ctx.fillRect(g.x0 + (g.x1 - g.x0) * m + g.cx * arch + Math.cos(t * g.w + g.p) * wob, g.y0 + (g.y1 - g.y0) * m + g.cy * arch + Math.sin(t * g.w * 0.9 + g.p) * wob, g.d, g.d);
      }
      ctx.globalAlpha = 1;
    };

    let ro = null;
    loadLogo().then((img) => {
      if (stopped) return;
      logo = img;
      layout();
      if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(layout); ro.observe(cv.parentElement); }
      raf = requestAnimationFrame(draw);
    }).catch(() => undefined);
    return () => { stopped = true; cancelAnimationFrame(raf); ro?.disconnect(); };
  }, [name]);
  return <canvas ref={ref} className="ss-dust" aria-hidden="true" />;
}
