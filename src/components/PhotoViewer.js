import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";
import { useBackClose } from "../utils/backButton";
import "./PhotoViewer.css";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Photo de profil en grand écran : pincer ou toucher deux fois pour zoomer,
// glisser vers le bas, toucher le fond, ✕ ou « retour » pour fermer.
export default function PhotoViewer({ src, title, onClose }) {
  useBackClose(() => onClose?.());
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const imgRef = useRef(null);
  const pointers = useRef(new Map());
  const start = useRef(null);
  const lastTap = useRef(0);
  const closeOnClick = useRef(false);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [moving, setMoving] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeRef.current?.();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  // la photo zoomée ne sort pas de l'écran
  const fit = ({ k, x, y }) => {
    const el = imgRef.current;
    const mx = Math.max(0, ((el?.offsetWidth || 0) * k - window.innerWidth) / 2);
    const my = Math.max(0, ((el?.offsetHeight || 0) * k - window.innerHeight) / 2);
    return { k, x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
  };

  const begin = () => {
    const pts = [...pointers.current.values()];
    const v = viewRef.current;
    if (!pts.length) { start.current = null; return; }
    const [a, b = a] = pts;
    start.current = {
      v,
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      d: pts.length > 1 ? Math.hypot(a.x - b.x, a.y - b.y) : 0,
      moved: start.current?.moved || false,
    };
  };

  const down = (e) => {
    if (e.target.closest("button")) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* rien */ }
    if (!pointers.current.size) start.current = null;
    closeOnClick.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin();
  };

  const move = (e) => {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const s = start.current;
    const [a, b = a] = pts;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    if (!s.moved && pts.length < 2 && Math.hypot(cx - s.cx, cy - s.cy) < 8) return;
    s.moved = true;
    setMoving(true);
    if (pts.length > 1 && s.d) {
      const k = clamp((s.v.k * Math.hypot(a.x - b.x, a.y - b.y)) / s.d, 1, 5);
      const ox = window.innerWidth / 2;
      const oy = window.innerHeight / 2;
      setView(fit({
        k,
        x: cx - ox - ((s.cx - ox - s.v.x) * k) / s.v.k,
        y: cy - oy - ((s.cy - oy - s.v.y) * k) / s.v.k,
      }));
    } else if (s.v.k > 1) {
      setView(fit({ k: s.v.k, x: s.v.x + cx - s.cx, y: s.v.y + cy - s.cy }));
    } else {
      setView({ k: 1, x: 0, y: Math.max(0, cy - s.cy) });
    }
  };

  const up = (e) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const s = start.current;
    if (pointers.current.size) { begin(); return; }
    setMoving(false);
    const v = viewRef.current;
    if (e.type === "pointercancel") { setView((o) => (o.k > 1 ? o : { k: 1, x: 0, y: 0 })); return; }
    if (s?.moved) {
      if (v.k <= 1.02) {
        if (v.y > 110) closeRef.current?.();
        else setView({ k: 1, x: 0, y: 0 });
      }
      return;
    }
    const r = imgRef.current?.getBoundingClientRect();
    const onPhoto = r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    // toucher le fond ferme, mais au « clic » qui suit : sinon ce clic
    // tomberait sur le bouton situé dessous
    if (!onPhoto) { closeOnClick.current = true; return; }
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      const k = 2.5;
      setView(v.k > 1 ? { k: 1, x: 0, y: 0 } : fit({
        k,
        x: (window.innerWidth / 2 - e.clientX) * (k - 1),
        y: (window.innerHeight / 2 - e.clientY) * (k - 1),
      }));
    } else lastTap.current = now;
  };

  const fade = view.k === 1 ? Math.max(0.35, 1 - view.y / 450) : 1;
  // les clics ne doivent pas toucher l'écran qui est dessous
  const stop = (e) => e.stopPropagation();

  return createPortal(
    <div
      className="onvm-photo"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo de ${title || "profil"}`}
      style={{ background: `rgba(0, 0, 0, ${fade})` }}
      onClick={(e) => {
        e.stopPropagation();
        if (closeOnClick.current) { closeOnClick.current = false; closeRef.current?.(); }
      }}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <header>
        <button type="button" onClick={() => onClose?.()} aria-label="Fermer"><FiX /></button>
        <b>{title}</b>
      </header>
      {!ready && !failed && <span className="onvm-photo__wait" />}
      {failed ? (
        <p>La photo ne se charge pas. Vérifie ta connexion.</p>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt=""
          draggable="false"
          className={ready ? "is-ready" : ""}
          onLoad={() => setReady(true)}
          onError={() => setFailed(true)}
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
            transition: moving ? "none" : undefined,
          }}
        />
      )}
    </div>,
    document.body
  );
}
