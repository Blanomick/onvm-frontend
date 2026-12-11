// Média Premium caché façon Threads : flou très fort + petits points
// lumineux qui scintillent et flottent par-dessus.
import React, { useEffect, useRef } from "react";
import { openPremiumUpsell } from "../utils/premium";
import "../utils/premium.css";

export default function SpoilerMedia({ blurUrl, kind, label, className = "", style, onOpen }) {
  const wrap = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const box = wrap.current;
    const cv = canvas.current;
    if (!box || !cv) return undefined;
    const ctx = cv.getContext("2d");
    let dots = [];
    let raf = 0;
    let visible = true;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const r = box.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, r.width * dpr);
      cv.height = Math.max(1, r.height * dpr);
      cv.style.width = `${r.width}px`;
      cv.style.height = `${r.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(900, Math.round((r.width * r.height) / 140));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * r.width,
        y: Math.random() * r.height,
        r: 0.6 + Math.random() * 1.1,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        p: Math.random() * Math.PI * 2,
        s: 0.015 + Math.random() * 0.04,
      }));
    };

    const draw = () => {
      const w = cv.width / Math.min(2, window.devicePixelRatio || 1);
      const h = cv.height / Math.min(2, window.devicePixelRatio || 1);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff";
      for (const d of dots) {
        d.x += d.vx;
        d.y += d.vy;
        d.p += d.s;
        if (d.x < 0) d.x += w; else if (d.x > w) d.x -= w;
        if (d.y < 0) d.y += h; else if (d.y > h) d.y -= h;
        ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(d.p));
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (visible && !reduce) raf = requestAnimationFrame(draw);
    };

    resize();
    draw();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { resize(); if (reduce) draw(); }) : null;
    ro?.observe(box);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        cancelAnimationFrame(raf);
        if (visible && !reduce) raf = requestAnimationFrame(draw);
      })
      : null;
    io?.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
    };
  }, []);

  return (
    <div
      ref={wrap}
      className={`pm-spoiler ${className}`}
      style={style}
      role="button"
      tabIndex={0}
      aria-label="Contenu réservé aux membres Premium"
      onClick={(e) => {
        e.stopPropagation();
        if (onOpen) onOpen(); else openPremiumUpsell();
      }}
    >
      {blurUrl ? <img src={blurUrl} alt="" draggable={false} /> : <span className="pm-spoiler__fallback" />}
      <span className="pm-spoiler__veil" />
      <canvas ref={canvas} />
      <span className="pm-spoiler__tag">{label || (kind === "video" ? "▶ Premium" : "👑 Premium")}</span>
    </div>
  );
}
