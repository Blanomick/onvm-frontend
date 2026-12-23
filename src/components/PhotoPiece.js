import { useBackClose } from "../utils/backButton";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { loadImage, cropToBlob, cutoutSticker, warmUpCutout } from "../utils/pieceCut";
import { createSticker } from "../utils/stickers";
import "./PhotoPiece.css";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ✂️ Appui long sur une photo : un cadre se pose sur le détail touché.
// onDone({ kind: "crop" | "sticker", blob, piece })
export default function PhotoPiece({ src, point, index = 0, onClose, onDone }) {
  useBackClose(() => onClose?.());
  const [img, setImg] = useState(null);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState(null); // zone affichée de l'image (px)
  const [rect, setRect] = useState(null); // cadre en proportions de l'image
  const [mode, setMode] = useState("crop");
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState("");
  const [closing, setClosing] = useState(false);
  const stageRef = useRef(null);
  const drag = useRef(null);
  const start = useRef(null);

  useEffect(() => {
    let alive = true;
    try { navigator.vibrate?.(14); } catch { /* ignore */ }
    loadImage(src).then((i) => alive && setImg(i)).catch(() => alive && setFailed(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { alive = false; document.body.style.overflow = prev; };
  }, [src]);

  // Place l'image et le cadre de départ autour du point touché
  const initial = useRef(null);
  useEffect(() => {
    if (!img || !stageRef.current) return undefined;
    const layout = () => {
      const s = stageRef.current.getBoundingClientRect();
      const r = img.naturalWidth / img.naturalHeight;
      let w = s.width;
      let h = w / r;
      if (h > s.height) { h = s.height; w = h * r; }
      setBox({ left: (s.width - w) / 2, top: (s.height - h) / 2, w, h });
      if (!initial.current) {
        const side = 0.46 * Math.min(w, h);
        const rw = side / w;
        const rh = side / h;
        const px = point?.x ?? 0.5;
        const py = point?.y ?? 0.5;
        initial.current = { x: clamp(px - rw / 2, 0, 1 - rw), y: clamp(py - rh / 2, 0, 1 - rh), w: rw, h: rh };
        setRect(initial.current);
      }
    };
    layout();
    window.addEventListener("resize", layout);
    return () => window.removeEventListener("resize", layout);
  }, [img, point]);

  const close = () => { setClosing(true); window.setTimeout(onClose, 200); };
  const flash = (t) => { setToast(t); window.setTimeout(() => setToast(""), 2400); };

  // Déplacer / agrandir le cadre (un doigt) ; pincer (deux doigts)
  const pointers = useRef(new Map());
  const onDown = (e, handle) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag.current = { handle, rect: { ...rect }, x: e.clientX, y: e.clientY, dist: null };
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d || !box) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const min = 0.08;
    if (pointers.current.size === 2 && d.dist) {
      const [a, b] = [...pointers.current.values()];
      const k = Math.hypot(a.x - b.x, a.y - b.y) / d.dist;
      const w = clamp(d.rect.w * k, min, 1);
      const h = clamp(d.rect.h * k, min, 1);
      const cx = d.rect.x + d.rect.w / 2;
      const cy = d.rect.y + d.rect.h / 2;
      setRect({ x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h });
      return;
    }
    const dx = (e.clientX - d.x) / box.w;
    const dy = (e.clientY - d.y) / box.h;
    const r = d.rect;
    if (d.handle === "move") {
      setRect({ ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) });
    } else {
      let { x, y, w, h } = r;
      if (d.handle.includes("l")) { const nx = clamp(x + dx, 0, x + w - min); w += x - nx; x = nx; }
      if (d.handle.includes("r")) w = clamp(w + dx, min, 1 - x);
      if (d.handle.includes("t")) { const ny = clamp(y + dy, 0, y + h - min); h += y - ny; y = ny; }
      if (d.handle.includes("b")) h = clamp(h + dy, min, 1 - y);
      setRect({ x, y, w, h });
    }
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size) drag.current = null;
  };

  const touch = () => {
    // le point de départ s'il est dans le cadre, sinon le centre du cadre
    const p = point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h
      ? point
      : { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
    return p;
  };

  const make = async (kind) => {
    if (kind === "sticker") {
      setBusy("🪄 Détourage… (la première fois, ça peut prendre quelques secondes)");
      try {
        return { kind: "sticker", blob: await cutoutSticker(img, rect, touch()) };
      } catch (e) {
        flash("Le détourage n’a pas marché ici : on garde le morceau carré.");
        return { kind: "crop", blob: await cropToBlob(img, rect) };
      }
    }
    return { kind: "crop", blob: await cropToBlob(img, rect) };
  };

  const reply = async () => {
    if (!rect || busy) return;
    try {
      const out = await make(mode);
      setBusy("");
      onDone({ ...out, piece: { i: index, ...rect, sticker: out.kind === "sticker" } });
    } catch {
      setBusy("");
      flash("Impossible de découper cette photo.");
    }
  };

  const keep = async () => {
    if (!rect || busy) return;
    try {
      const out = await make("sticker");
      if (out.kind !== "sticker") { setBusy(""); return; }
      setBusy("⭐ Ajout à tes stickers…");
      await createSticker(out.blob);
      setBusy("");
      flash("⭐ Ajouté à tes stickers !");
    } catch (e) {
      setBusy("");
      flash(e.message || "Enregistrement impossible.");
    }
  };

  const view = rect && box && {
    left: box.left + rect.x * box.w,
    top: box.top + rect.y * box.h,
    width: rect.w * box.w,
    height: rect.h * box.h,
  };

  return createPortal(
    <div className={`pp ${closing ? "is-closing" : ""}`} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="pp__top">
        <button type="button" onClick={close} aria-label="Fermer">✕</button>
        <button type="button" onClick={() => initial.current && setRect(initial.current)} aria-label="Recommencer">↺</button>
      </div>
      <p className="pp__hint">{failed ? "Cette photo ne peut pas être découpée." : "Déplace ou pince le cadre pour ajuster"}</p>

      <div className="pp__stage" ref={stageRef}>
        {img && box && (
          <img className="pp__img" src={img.src} alt="" style={{ left: box.left, top: box.top, width: box.w, height: box.h }} draggable={false} />
        )}
        {view && (
          <div className="pp__sel" style={view} onPointerDown={(e) => onDown(e, "move")}>
            {["tl", "tr", "bl", "br"].map((h) => (
              <i key={h} className={`pp__h is-${h}`} onPointerDown={(e) => onDown(e, h)} />
            ))}
          </div>
        )}
        {!img && !failed && <div className="pp__spin" />}
      </div>

      <div className="pp__modes">
        <button type="button" className={mode === "crop" ? "is-on" : ""} onClick={() => setMode("crop")}>✂️ Morceau</button>
        <button type="button" className={mode === "sticker" ? "is-on" : ""} onClick={() => { setMode("sticker"); warmUpCutout(); }}>🪄 Sticker détouré</button>
      </div>
      <div className="pp__go">
        {mode === "sticker" && <button type="button" className="is-ghost" disabled={!rect || Boolean(busy)} onClick={keep}>⭐ Garder</button>}
        <button type="button" className="is-main" disabled={!rect || Boolean(busy) || failed} onClick={reply}>
          {mode === "sticker" ? "Répondre avec" : "Répondre avec ce morceau"}
        </button>
      </div>

      {busy && <div className="pp__busy"><span className="pp__spin" />{busy}</div>}
      {toast && <div className="pp__toast">{toast}</div>}
    </div>,
    document.body
  );
}

// Présentation, une seule fois
export function PieceIntro({ src, onClose }) {
  useBackClose(() => onClose?.());
  return createPortal(
    <div className="pp-intro" onClick={onClose}>
      <div className="pp-intro__card" onClick={(e) => e.stopPropagation()}>
        {src && <img src={src} alt="" />}
        <div className="pp-intro__shade" />
        <h2>Réponds avec un morceau de photo ✂️</h2>
        <p>Appuie longtemps sur n’importe quel détail d’une image : il devient ta réponse, ou même un sticker.</p>
        <span className="pp-intro__touch" />
        <button type="button" onClick={onClose}>Compris</button>
      </div>
    </div>,
    document.body
  );
}
