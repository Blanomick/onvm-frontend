import React, { useEffect, useRef, useState } from "react";
import { encodeSpoilers, hasMarks, splitSpoilers, toggleHidden } from "../utils/spoiler";
import "./Spoiler.css";

// Texte caché sous une poussière animée : on touche, elle s'envole.
export function SpoilerText({ children }) {
  const [shown, setShown] = useState(false);
  const wrap = useRef(null);
  const canvasRef = useRef(null);
  const shownRef = useRef(false);
  const wake = useRef(null);
  shownRef.current = shown;

  useEffect(() => {
    const box = wrap.current;
    const cv = canvasRef.current;
    if (!box || !cv) return undefined;
    const ctx = cv.getContext("2d");
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const PAD = 10;
    let dots = [];
    let color = "#333";
    let size = { w: 0, h: 0 };
    let raf = 0;
    let visible = true;
    let burst = shownRef.current ? 1 : 0; // 0 = poussière, 1 = envolée
    let before = 0;

    const layout = () => {
      cv.style.transform = "none";
      const rects = Array.from(box.querySelector(".sp-ink").getClientRects()).filter((r) => r.width > 1);
      if (!rects.length) return;
      const left = Math.min(...rects.map((r) => r.left)) - PAD;
      const top = Math.min(...rects.map((r) => r.top)) - PAD;
      const w = Math.max(...rects.map((r) => r.right)) - left + PAD;
      const h = Math.max(...rects.map((r) => r.bottom)) - top + PAD;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.ceil(w * dpr);
      cv.height = Math.ceil(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      const origin = cv.getBoundingClientRect();
      cv.style.transform = `translate(${left - origin.left}px, ${top - origin.top}px)`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { w, h };
      color = window.getComputedStyle(box).color;
      const area = rects.reduce((n, r) => n + r.width * r.height, 0);
      const step = Math.max(11, area / 1600); // 1600 grains au maximum
      dots = rects.flatMap((r) => {
        const x0 = r.left - left;
        const y0 = r.top - top + r.height * 0.14;
        const rh = r.height * 0.72;
        return Array.from({ length: Math.round((r.width * r.height) / step) }, () => ({
          x: x0 + Math.random() * r.width,
          y: y0 + Math.random() * rh,
          x0, x1: x0 + r.width, y0, y1: y0 + rh,
          vx: (Math.random() - 0.5) * 9,
          vy: (Math.random() - 0.5) * 7,
          fx: (Math.random() - 0.5) * 46,
          fy: (Math.random() - 0.75) * 34,
          r: 0.9 + Math.random() * 0.9,
          p: Math.random() * 6.28,
          s: 1.5 + Math.random() * 3,
        }));
      });
    };

    const draw = (now) => {
      raf = 0;
      const dt = Math.min(0.05, (now - before) / 1000 || 0.016);
      before = now;
      const goal = shownRef.current ? 1 : 0;
      burst += Math.sign(goal - burst) * Math.min(Math.abs(goal - burst), dt / 0.5);
      ctx.clearRect(0, 0, size.w + 2, size.h + 2);
      if (burst < 1) {
        const out = 1 - (1 - burst) ** 2;
        ctx.fillStyle = color;
        dots.forEach((d) => {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.x < d.x0) d.x = d.x1; else if (d.x > d.x1) d.x = d.x0;
          if (d.y < d.y0) d.y = d.y1; else if (d.y > d.y1) d.y = d.y0;
          d.p += d.s * dt;
          ctx.globalAlpha = (0.2 + 0.75 * Math.abs(Math.sin(d.p))) * (1 - burst);
          ctx.fillRect(d.x + d.fx * out, d.y + d.fy * out, d.r, d.r);
        });
        ctx.globalAlpha = 1;
      }
      const settled = burst === goal && (goal === 1 || calm);
      if (visible && !settled) raf = requestAnimationFrame(draw);
    };
    const run = () => { if (!raf) { before = performance.now(); raf = requestAnimationFrame(draw); } };
    wake.current = run;

    layout();
    run();
    const again = () => { layout(); run(); };
    document.fonts?.ready?.then(again);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(again) : null;
    if (box.parentElement) ro?.observe(box.parentElement);
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); })
      : null;
    io?.observe(cv);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); io?.disconnect(); wake.current = null; };
  }, [children]);

  useEffect(() => { wake.current?.(); }, [shown]);

  const toggle = (e) => {
    e.stopPropagation();
    // un lien dans le texte révélé s'ouvre normalement
    if (e.target.closest?.("a, button")) return;
    e.preventDefault();
    try { navigator.vibrate?.(8); } catch { /* pas de vibreur */ }
    setShown((v) => !v);
  };

  return (
    <span
      ref={wrap}
      className={`sp ${shown ? "is-shown" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={shown ? undefined : "Texte caché, touche pour le voir"}
      onClick={toggle}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggle(e); }}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      <span className="sp-ink" aria-hidden={!shown}>{children}</span>
    </span>
  );
}

// Découpe un texte et confie chaque morceau à `render`
export function spoilerNodes(text, render) {
  return splitSpoilers(text).map((part, i) =>
    part.hidden
      ? <SpoilerText key={i}>{render(part.text, i)}</SpoilerText>
      : <React.Fragment key={i}>{render(part.text, i)}</React.Fragment>);
}

// Bouton « ✨ Cacher » d'une zone d'écriture
export function HideButton({ value, getInput, onChange, className = "", label = "", disabled }) {
  const on = hasMarks(value);
  return (
    <button
      type="button"
      className={`${className} sp-btn ${on ? "is-on" : ""}`}
      aria-label={on ? "Ne plus cacher le texte" : "Cacher le texte sélectionné"}
      aria-pressed={on}
      disabled={disabled}
      // garde la sélection et le clavier ouverts
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        const input = getInput?.();
        onChange(toggleHidden(value, input?.selectionStart, input?.selectionEnd));
      }}
    >
      ✨{label && <span>{label}</span>}
    </button>
  );
}

// Aperçu sous la zone d'écriture : la poussière telle que les autres la verront
export function HidePreview({ value }) {
  if (!hasMarks(value)) return null;
  return (
    <div className="sp-preview">
      <small>✨ Les autres verront</small>
      <p>{spoilerNodes(encodeSpoilers(value), (t) => t)}</p>
    </div>
  );
}
