import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCheck, FiCornerUpLeft, FiDownload, FiPlay, FiShare2, FiX } from "react-icons/fi";
import { useBackClose } from "../../utils/backButton";
import { fastImage, saveToDevice, videoPoster } from "../../utils/fastMedia";
import "./MediaGallery.css";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clock = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, "0")}`;

// Vidéo en grand : toucher = lecture / pause, barre pour avancer
function VideoSlide({ url, active, videoRef }) {
  const own = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  useEffect(() => { if (!active) own.current?.pause(); }, [active]);
  return (
    <>
      <video
        ref={(el) => { own.current = el; if (active) videoRef.current = el; }}
        src={active ? url : undefined}
        poster={videoPoster(url)}
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
      />
      {!playing && <span className="mg-play"><FiPlay /></span>}
      {active && length > 0 && (
        <label className="mg-seek" data-still="true">
          <span>{clock(time)}</span>
          <input type="range" min={0} max={length} step={0.1} value={Math.min(time, length)} aria-label="Avancer dans la vidéo"
            onChange={(e) => { const v = Number(e.target.value); setTime(v); if (own.current) own.current.currentTime = v; }} />
          <span>{clock(length)}</span>
        </label>
      )}
    </>
  );
}

// Photos et vidéos d'une discussion en plein écran : glisser à gauche ou à
// droite pour passer à la suivante, pincer pour zoomer, glisser vers le bas pour fermer.
// items : [{ id, url, kind, author, when, msg }]
export default function MediaGallery({ items, start = 0, onReply, onForward, onClose }) {
  useBackClose(() => onClose?.());
  const [list] = useState(items); // la liste ne bouge pas pendant qu'on regarde
  const [index, setIndex] = useState(clamp(start, 0, items.length - 1));
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [moving, setMoving] = useState(false);
  const [bare, setBare] = useState(false); // un toucher cache les boutons
  const [saved, setSaved] = useState(() => new Set());
  const stage = useRef(null);
  const strip = useRef(null);
  const videoRef = useRef(null);
  const pointers = useRef(new Map());
  const g = useRef(null);
  const tap = useRef({ at: 0, timer: null });
  const live = useRef({});
  live.current = { view, drag, index };
  const item = list[index];

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timers = tap.current;
    return () => { document.body.style.overflow = overflow; clearTimeout(timers.timer); };
  }, []);
  useLayoutEffect(() => {
    const el = strip.current;
    const on = el?.children[index];
    if (on) el.scrollTo({ left: on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2, behavior: "smooth" });
  }, [index]);

  const go = (i) => {
    if (i === live.current.index || !list[i]) return;
    videoRef.current?.pause?.();
    videoRef.current = null;
    setIndex(i);
    setView({ k: 1, x: 0, y: 0 });
  };
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
      if (e.key === "ArrowRight") go(live.current.index + 1);
      if (e.key === "ArrowLeft") go(live.current.index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const size = () => ({ w: stage.current?.clientWidth || window.innerWidth, h: stage.current?.clientHeight || window.innerHeight });
  // la photo zoomée ne sort pas de l'écran
  const fit = ({ k, x, y }) => {
    const el = stage.current?.querySelector(".mg-slide.is-on img");
    const { w, h } = size();
    const mx = Math.max(0, ((el?.offsetWidth || w) * k - w) / 2);
    const my = Math.max(0, ((el?.offsetHeight || h) * k - h) / 2);
    return { k, x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
  };
  const points = () => {
    const [a, b = a] = [...pointers.current.values()];
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const begin = (keep) => {
    const p = points();
    g.current = { ...p, v: live.current.view, at: performance.now(), axis: keep?.axis || null, moved: Boolean(keep) };
  };

  const down = (e) => {
    if (e.target.closest("button, [data-still]")) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* rien */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin(pointers.current.size > 1 ? { axis: "zoom" } : null);
  };
  const move = (e) => {
    const s = g.current;
    if (!s || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = points();
    const dx = p.cx - s.cx;
    const dy = p.cy - s.cy;
    if (pointers.current.size > 1 && item.kind === "image" && s.d) {
      s.axis = "zoom"; s.moved = true;
      setMoving(true);
      setDrag({ x: 0, y: 0 });
      const { w, h } = size();
      const k = clamp((s.v.k * p.d) / s.d, 1, 5);
      setView(fit({ k, x: p.cx - w / 2 - ((s.cx - w / 2 - s.v.x) * k) / s.v.k, y: p.cy - h / 2 - ((s.cy - h / 2 - s.v.y) * k) / s.v.k }));
      return;
    }
    if (!s.moved && Math.hypot(dx, dy) < 8) return;
    s.moved = true;
    setMoving(true);
    if (s.v.k > 1.02 || s.axis === "zoom") { setView(fit({ k: s.v.k, x: s.v.x + dx, y: s.v.y + dy })); return; }
    if (!s.axis) s.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    if (s.axis === "x") {
      const end = (index === 0 && dx > 0) || (index === list.length - 1 && dx < 0);
      setDrag({ x: end ? dx * 0.3 : dx, y: 0 }); // résistance au bout de la liste
    } else setDrag({ x: 0, y: Math.max(0, dy) });
  };
  const up = (e) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const s = g.current;
    if (pointers.current.size) { begin({ axis: "zoom" }); return; }
    setMoving(false);
    const d = live.current.drag;
    setDrag({ x: 0, y: 0 });
    if (!s || e.type === "pointercancel") return;
    if (s.moved) {
      if (s.axis === "x") {
        const speed = Math.abs(d.x) / Math.max(1, performance.now() - s.at);
        if (Math.abs(d.x) > size().w * 0.25 || (speed > 0.35 && Math.abs(d.x) > 24)) go(index + (d.x < 0 ? 1 : -1));
      } else if (s.axis === "y" && d.y > 110) onClose?.();
      if (live.current.view.k < 1.03) setView({ k: 1, x: 0, y: 0 });
      return;
    }
    // Vidéo : lecture / pause
    if (item.kind === "video") {
      const v = videoRef.current;
      if (v) { if (v.paused) v.play().catch(() => undefined); else v.pause(); }
      return;
    }
    // Photo : deux touchers = zoom, un seul = cacher ou montrer les boutons
    const now = Date.now();
    if (now - tap.current.at < 300) {
      clearTimeout(tap.current.timer);
      tap.current.at = 0;
      const { w, h } = size();
      setView(live.current.view.k > 1 ? { k: 1, x: 0, y: 0 } : fit({ k: 2.5, x: (w / 2 - e.clientX) * 1.5, y: (h / 2 - e.clientY) * 1.5 }));
    } else {
      tap.current.at = now;
      tap.current.timer = setTimeout(() => setBare((b) => !b), 300);
    }
  };

  const save = () => {
    if (!saveToDevice(item.url, `onvm-${item.id || Date.now()}`)) return;
    setSaved((old) => new Set(old).add(index));
  };
  const isSaved = saved.has(index);
  const stop = (e) => e.stopPropagation();

  return createPortal(
    <div
      className={`mg ${bare ? "is-bare" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Photos de la discussion"
      style={{ background: `rgba(0, 0, 0, ${Math.max(0.35, 1 - drag.y / 450)})` }}
      onClick={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onContextMenu={(e) => { stop(e); e.preventDefault(); }}
    >
      <div className="mg-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {[index - 1, index, index + 1].filter((i) => list[i]).map((i) => {
          const it = list[i];
          const on = i === index;
          return (
            <div
              key={`${i}-${it.url}`}
              className={`mg-slide ${on ? "is-on" : ""}`}
              style={{ transform: `translate3d(calc(${(i - index) * 100}% + ${drag.x + (i - index) * 16}px), ${on ? drag.y : 0}px, 0)`, transition: moving ? "none" : undefined }}
            >
              {it.kind === "video" ? (
                <VideoSlide url={it.url} active={on} videoRef={videoRef} />
              ) : (
                <img
                  src={fastImage(it.url, 1600)}
                  alt=""
                  draggable={false}
                  onError={(e) => { if (e.currentTarget.src !== it.url) e.currentTarget.src = it.url; }}
                  style={on ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transition: moving ? "none" : undefined } : undefined}
                />
              )}
            </div>
          );
        })}
      </div>

      <header>
        <button type="button" className="mg-round" onClick={onClose} aria-label="Fermer"><FiX /></button>
        <div className="mg-who">
          <b>{item.author || "Photo"}</b>
          {item.when && <small>{item.when}</small>}
        </div>
        {list.length > 1 && <span className="mg-count">{index + 1} sur {list.length}</span>}
      </header>

      <div className="mg-foot">
        {list.length > 1 && (
          <div className="mg-strip" ref={strip}>
            {list.map((it, i) => (
              <button key={`${i}-${it.url}`} type="button" className={i === index ? "is-on" : ""} onClick={() => go(i)} aria-label={`Aller à la photo ${i + 1}`}>
                <img src={it.kind === "video" ? videoPoster(it.url, 160) : fastImage(it.url, 160)} alt="" loading="lazy" />
                {it.kind === "video" && <FiPlay />}
              </button>
            ))}
          </div>
        )}
        <div className="mg-acts">
          {item.msg && onReply && <button type="button" className="mg-round" onClick={() => onReply(item.msg)} aria-label="Répondre"><FiCornerUpLeft /></button>}
          <button type="button" className={`mg-save ${isSaved ? "is-done" : ""}`} onClick={save}>
            {isSaved ? <FiCheck /> : <FiDownload />}{isSaved ? "Enregistrée" : "Enregistrer"}
          </button>
          {item.msg && onForward && <button type="button" className="mg-round" onClick={() => onForward(item.msg)} aria-label="Transférer"><FiShare2 /></button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
