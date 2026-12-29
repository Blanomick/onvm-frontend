import React, { useEffect, useRef } from "react";

// ✨ Aperçu de la signature en poussière : le logo et le @nom se défont grain
// par grain, la traînée traverse l'image et se reforme à l'autre coin.
// (La vraie vidéo est fabriquée par le serveur avec le même dessin.)
const MOVE = 3.6;
const REST = 2.6;
const smooth = (t) => t * t * (3 - 2 * t);
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.87;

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
      const w0 = unit * 0.19;
      const h0 = (w0 * logo.height) / logo.width;
      const size = Math.max(8.5, unit * 0.028);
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
          if (a > 0) cells.push({ x, y, r: Math.random() * 0.2 });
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
        const leave = (p) => 0.95 * (dir > 0 ? 1 - p.x / from.w : p.x / from.w) + p.r;
        const land = (p) => 2.3 + 0.8 * (dir > 0 ? 1 - p.x / to.w : p.x / to.w) + p.r;
        const dx = to.X - from.X; const dy = to.Y - from.Y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dy / len; const ny = -dx / len;
        const size = 0.2 * Math.min(cv.width, len);
        const mid = (from.X + from.w / 2 + to.X + to.w / 2) / 2;
        const bend = size * (Math.abs(mid + nx * size - cv.width / 2) <= Math.abs(mid - nx * size - cv.width / 2) + 1 ? 1 : -1);
        const wide = Math.min(0.146 * cv.width, len * 0.2);
        const grains = Array.from({ length: from.ink.length && to.ink.length ? 2600 : 0 }, () => {
          const p = from.ink[Math.floor(Math.random() * from.ink.length)];
          const q = to.ink[Math.floor(Math.random() * to.ink.length)];
          const depth = Math.random();
          return {
            x0: from.X + p.x, y0: from.Y + p.y, x1: to.X + q.x, y1: to.Y + q.y,
            t0: leave(p) + Math.random() * 0.12, t1: land(q) + Math.random() * 0.12,
            side: bend * (0.75 + depth * 0.5) + gauss() * wide, along: gauss() * 0.13 * len,
            pace: 0.82 + Math.random() * 0.4, wave: Math.random() * 0.9, sway: (0.014 + depth * 0.028) * cv.width,
            c: Math.random() < 0.22 ? "#b9a8ff" : "#fff", a: 0.5 + Math.random() * 0.5, p: Math.random() * 6.28,
            d: (0.6 + depth * depth * 0.6) * dpr,
          };
        });
        const nxy = { nx, ny, ax: dx / len, ay: dy / len };
        return { from, to, leave, land, grains, ...nxy };
      };
      scene = [trip(A, B), trip(B, A)];
    };

    const logoAt = (s, seen) => {
      if (!seen) { ctx.drawImage(s.c, s.X, s.Y); return; }
      for (const p of s.cells) {
        const here = seen(p); // 0 … 1 : le logo fond au lieu de clignoter
        if (here <= 0.02) continue;
        ctx.globalAlpha = here;
        ctx.drawImage(s.c, p.x, p.y, s.cell, s.cell, s.X + p.x, s.Y + p.y, s.cell, s.cell);
      }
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
      logoAt(trip.from, (p) => 1 - smooth(clamp01((t - trip.leave(p)) / 0.3)));
      logoAt(trip.to, (p) => smooth(clamp01((t - trip.land(p) + 0.21) / 0.3)));
      for (const g of trip.grains) {
        if (t < g.t0 || t >= g.t1) continue;
        const raw = (t - g.t0) / (g.t1 - g.t0);
        const e = raw ** g.pace;
        const m = 0.35 * smoother(e) + 0.65 * smooth(e);
        const open = Math.sin(Math.PI * raw) ** 0.75;
        const side = (g.side + Math.sin(m * 7 - t * 1.5 + g.wave) * g.sway) * open;
        const along = g.along * open;
        ctx.globalAlpha = g.a * Math.min(1, raw / 0.2, (1 - raw) / 0.2) * (0.85 + 0.15 * Math.sin(t * 3 + g.p));
        ctx.fillStyle = g.c;
        ctx.fillRect(g.x0 + (g.x1 - g.x0) * m + trip.nx * side + trip.ax * along, g.y0 + (g.y1 - g.y0) * m + trip.ny * side + trip.ay * along, g.d, g.d);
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
