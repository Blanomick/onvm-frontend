// Créer un sticker : photo → détourer au doigt, rond ou carré, texte,
// contour blanc automatique → PNG transparent dans « Mes stickers ».
import { useBackClose } from "../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createSticker } from "../utils/stickers";
import "./StickerMaker.css";

const VIEW = 300;

export default function StickerMaker({ file, onClose, onCreated }) {
  useBackClose(() => onClose?.());
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const [img, setImg] = useState(null);
  const [mode, setMode] = useState("cut"); // cut | circle | square
  const [path, setPath] = useState([]);
  const [drawing, setDrawing] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef(null);

  const load = (f) => {
    if (!f || !/^image\//.test(f.type)) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => { setImg(im); setPath([]); setOffset({ x: 0, y: 0 }); setZoom(1); };
    im.src = url;
  };
  useEffect(() => { if (file) load(file); }, [file]);

  // Dessine le sticker dans un canvas de taille `size`
  const paint = useCallback((ctx, size, preview) => {
    const k = size / VIEW;
    ctx.clearRect(0, 0, size, size);
    if (!img) return;
    const base = Math.max(VIEW / img.width, VIEW / img.height) * zoom;
    const w = img.width * base * k;
    const h = img.height * base * k;
    const x = (size - w) / 2 + offset.x * k;
    const y = (size - h) / 2 + offset.y * k;

    const shape = () => {
      ctx.beginPath();
      if (mode === "circle") ctx.arc(size / 2, size / 2, size / 2 - 14 * k, 0, Math.PI * 2);
      else if (mode === "square") {
        const r = 34 * k;
        const m = 14 * k;
        ctx.roundRect ? ctx.roundRect(m, m, size - 2 * m, size - 2 * m, r) : ctx.rect(m, m, size - 2 * m, size - 2 * m);
      } else if (path.length > 2) {
        ctx.moveTo(path[0].x * k, path[0].y * k);
        path.forEach((p) => ctx.lineTo(p.x * k, p.y * k));
        ctx.closePath();
      } else return false;
      return true;
    };

    const closed = !(mode === "cut" && (drawing || path.length < 3));
    if (preview && !closed) {
      // pendant le détourage : la photo entière + le tracé
      ctx.drawImage(img, x, y, w, h);
      if (path.length > 1) {
        ctx.save();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 4 * k;
        ctx.setLineDash([10 * k, 8 * k]);
        ctx.beginPath();
        ctx.moveTo(path[0].x * k, path[0].y * k);
        path.forEach((p) => ctx.lineTo(p.x * k, p.y * k));
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    if (!shape()) return;
    // contour blanc
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 10 * k;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 18 * k;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();
    ctx.save();
    shape();
    ctx.clip();
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
    if (text.trim()) {
      const fs = Math.round(34 * k);
      ctx.save();
      ctx.font = `900 ${fs}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 9 * k;
      ctx.strokeStyle = "#fff";
      const ty = size - 46 * k;
      ctx.strokeText(text.trim().toUpperCase(), size / 2, ty, size - 30 * k);
      ctx.fillStyle = "#0a0a0b";
      ctx.fillText(text.trim().toUpperCase(), size / 2, ty, size - 30 * k);
      ctx.restore();
    }
  }, [img, mode, path, drawing, offset, zoom, text]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = VIEW * dpr;
    cv.height = VIEW * dpr;
    const ctx = cv.getContext("2d");
    paint(ctx, VIEW * dpr, true);
  }, [paint]);

  const point = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const t = e.touches?.[0] || e;
    return { x: ((t.clientX - r.left) / r.width) * VIEW, y: ((t.clientY - r.top) / r.height) * VIEW };
  };

  const down = (e) => {
    if (!img) return;
    const p = point(e);
    if (mode === "cut" && (path.length < 3 || drawing)) {
      setDrawing(true);
      setPath([p]);
    } else {
      drag.current = { p, o: offset };
    }
  };
  const moveEv = (e) => {
    if (!img) return;
    const p = point(e);
    if (drawing) setPath((list) => (list.length && Math.hypot(p.x - list[list.length - 1].x, p.y - list[list.length - 1].y) < 3 ? list : [...list, p]));
    else if (drag.current) setOffset({ x: drag.current.o.x + p.x - drag.current.p.x, y: drag.current.o.y + p.y - drag.current.p.y });
  };
  const up = () => {
    if (drawing) {
      setDrawing(false);
      setPath((list) => (list.length < 8 ? [] : list));
    }
    drag.current = null;
  };

  const save = async () => {
    if (!img) return;
    if (mode === "cut" && path.length < 3) { setError("Entoure d’abord la personne ou l’objet avec ton doigt."); return; }
    setBusy(true);
    setError("");
    try {
      const out = document.createElement("canvas");
      out.width = 512;
      out.height = 512;
      paint(out.getContext("2d"), 512, false);
      const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
      const saved = await createSticker(blob);
      onCreated?.(saved);
      onClose();
    } catch (e) {
      setError(e.message || "Création impossible.");
      setBusy(false);
    }
  };

  return createPortal(
    <div className="stm-root">
      <header className="stm-top">
        <button type="button" onClick={onClose} aria-label="Fermer">✕</button>
        <b>Nouveau sticker</b>
        <button type="button" className="stm-save" disabled={!img || busy} onClick={save}>{busy ? "…" : "Enregistrer"}</button>
      </header>

      <div className="stm-stage">
        <canvas
          ref={canvasRef}
          onMouseDown={down}
          onMouseMove={moveEv}
          onMouseUp={up}
          onMouseLeave={up}
          onTouchStart={down}
          onTouchMove={moveEv}
          onTouchEnd={up}
        />
        {!img && (
          <button type="button" className="stm-pick" onClick={() => inputRef.current?.click()}>
            <span>🖼️</span>Choisir une photo
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => load(e.target.files?.[0])} />

      <div className="stm-modes">
        {[["cut", "✂️ Détourer"], ["circle", "⭕ Rond"], ["square", "⬜ Carré"]].map(([id, label]) => (
          <button key={id} type="button" className={mode === id ? "is-on" : ""} onClick={() => { setMode(id); if (id !== "cut") setPath([]); }}>{label}</button>
        ))}
        {img && <button type="button" onClick={() => inputRef.current?.click()}>🔁 Photo</button>}
      </div>
      <p className="stm-help">
        {mode === "cut"
          ? path.length > 2 ? "Glisse pour déplacer la photo. Touche « Détourer » pour recommencer." : "Passe ton doigt tout autour de la personne ou de l’objet."
          : "Glisse pour placer la photo, et zoome avec la barre."}
      </p>
      {mode === "cut" && path.length > 2 && (
        <button type="button" className="stm-redo" onClick={() => setPath([])}>Recommencer le détourage</button>
      )}
      <label className="stm-zoom">🔍<input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      <input className="stm-text" maxLength={24} placeholder="Texte du sticker (facultatif)" value={text} onChange={(e) => setText(e.target.value)} />
      {error && <p className="stm-error">{error}</p>}
    </div>,
    document.body
  );
}
