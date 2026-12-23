// Retoucher une photo ou une vidéo avant l'envoi — plein écran, façon WhatsApp,
// avec en plus : flouter une zone, surligneur, rectangle, textes et stickers
// qu'on déplace / agrandit / fait tourner avec deux doigts.
import { useBackClose } from "../utils/backButton";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EMOJIS } from "../utils/stickers";
import "./MediaEditor.css";

const COLORS = ["#ffffff", "#0a0a0b", "#e0245e", "#ff8a00", "#ffd43b", "#17b26a", "#1d9bf0", "#7c5cff"];
const MAX = 1600;

// ---------------------------------------------------------------------------
// Vidéo : on garde les réglages, Cloudinary fabrique la version finale
export function applyVideoEdits(url, edits) {
  if (!edits || !url || !/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(url)) return url;
  const parts = [];
  if (edits.start > 0.05 || (edits.end && edits.duration && edits.end < edits.duration - 0.05)) {
    parts.push(`so_${edits.start.toFixed(1)},eo_${(edits.end || edits.duration).toFixed(1)}`);
  }
  if (edits.rotate) parts.push(`a_${edits.rotate}`);
  if (edits.aspect && edits.aspect !== "orig") parts.push(`ar_${edits.aspect},c_crop`);
  if (edits.mute) parts.push("ac_none");
  if (edits.text?.trim()) {
    const enc = encodeURIComponent(edits.text.trim().slice(0, 60)).replace(/%2C/g, "%252C").replace(/%2F/g, "%252F");
    parts.push(`l_text:Arial_64_bold:${enc},co_white,b_rgb:00000099,bo_12px_solid_rgb:00000099`);
    parts.push("fl_layer_apply,g_south,y_140");
  }
  if (!parts.length) return url;
  parts.push("q_auto");
  let out = url.replace("/video/upload/", `/video/upload/${parts.join("/")}/`);
  if (!/\.(mp4)(\?|$)/i.test(out)) out = out.replace(/\.(mov|webm|m4v|3gp|mkv)(\?|$)/i, ".mp4$2");
  return out;
}

const fmt = (t) => {
  const s = Math.max(0, Math.round(t || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function Round({ on, label, onClick, children, disabled }) {
  return (
    <button type="button" className={`med-round ${on ? "is-on" : ""}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Bottom({ caption, setCaption, withCaption, onDone, busy }) {
  return (
    <footer className="med-bottom">
      {withCaption ? (
        <input className="med-caption" placeholder="Ajouter une légende…" value={caption} onChange={(e) => setCaption(e.target.value)} />
      ) : (
        <span className="med-spacer" />
      )}
      <button type="button" className="med-send" onClick={onDone} disabled={busy} aria-label="Terminé">
        {withCaption ? "➤" : "✓"}
      </button>
    </footer>
  );
}

// ---------------------------------------------------------------------------
function VideoPanel({ file, initial, onCancel, onDone, withCaption, captionInit }) {
  const [src] = useState(() => URL.createObjectURL(file));
  const videoRef = useRef(null);
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(initial?.start || 0);
  const [end, setEnd] = useState(initial?.end || 0);
  const [panel, setPanel] = useState("trim");
  const [mute, setMute] = useState(Boolean(initial?.mute));
  const [rotate, setRotate] = useState(initial?.rotate || 0);
  const [aspect, setAspect] = useState(initial?.aspect || "orig");
  const [text, setText] = useState(initial?.text || "");
  const [caption, setCaption] = useState(captionInit || "");
  const [now, setNow] = useState(0);

  useEffect(() => () => URL.revokeObjectURL(src), [src]);
  const box = { orig: undefined, "1:1": "1 / 1", "4:5": "4 / 5", "9:16": "9 / 16", "16:9": "16 / 9" }[aspect];

  return (
    <>
      <header className="med-top">
        <Round label="Fermer" onClick={onCancel}>✕</Round>
        <div className="med-top__tools">
          <Round label="Couper la longueur" on={panel === "trim"} onClick={() => setPanel("trim")}>✂️</Round>
          <Round label="Format" on={panel === "crop"} onClick={() => setPanel(panel === "crop" ? "trim" : "crop")}>⬜</Round>
          <Round label="Pivoter" onClick={() => setRotate((r) => (r + 90) % 360)}>↻</Round>
          <Round label="Son" on={mute} onClick={() => setMute((m) => !m)}>{mute ? "🔇" : "🔊"}</Round>
          <Round label="Texte" on={panel === "text"} onClick={() => setPanel(panel === "text" ? "trim" : "text")}>Aa</Round>
        </div>
      </header>

      <div className="med-stage">
        <div className="med-vwrap" style={{ aspectRatio: box, transform: `rotate(${rotate}deg)` }}>
          <video
            ref={videoRef}
            src={src}
            playsInline
            muted={mute}
            autoPlay
            loop
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration || 0;
              setDur(d);
              if (!end) setEnd(initial?.end || d);
              e.currentTarget.currentTime = initial?.start || 0;
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              setNow(v.currentTime);
              if (end && v.currentTime >= end) v.currentTime = start;
            }}
            onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play() : e.currentTarget.pause())}
          />
          {text.trim() && <span className="med-vtext">{text.trim()}</span>}
        </div>
      </div>

      <div className="med-dock">
        {panel === "trim" && dur > 0 && (
          <div className="med-trim">
            <div className="med-trim__bar">
              <i className="med-trim__off" style={{ left: 0, width: `${(start / dur) * 100}%` }} />
              <i className="med-trim__off" style={{ right: 0, width: `${(1 - end / dur) * 100}%` }} />
              <i className="med-trim__sel" style={{ left: `${(start / dur) * 100}%`, right: `${(1 - end / dur) * 100}%` }} />
              <i className="med-trim__now" style={{ left: `${(now / dur) * 100}%` }} />
              <input type="range" min="0" max={dur} step="0.1" value={start} aria-label="Début"
                onChange={(e) => { const v = Math.min(Number(e.target.value), end - 1); setStart(v); if (videoRef.current) videoRef.current.currentTime = v; }} />
              <input type="range" min="0" max={dur} step="0.1" value={end} aria-label="Fin"
                onChange={(e) => { const v = Math.max(Number(e.target.value), start + 1); setEnd(v); if (videoRef.current) videoRef.current.currentTime = Math.max(start, v - 1.5); }} />
            </div>
            <div className="med-trim__labels"><span>{fmt(start)}</span><b>{Math.round(end - start)} s sur {Math.round(dur)} s</b><span>{fmt(end)}</span></div>
          </div>
        )}
        {panel === "crop" && (
          <div className="med-chips">
            {[["orig", "Original"], ["1:1", "Carré"], ["4:5", "4:5"], ["9:16", "9:16"], ["16:9", "16:9"]].map(([id, label]) => (
              <button key={id} type="button" className={aspect === id ? "is-on" : ""} onClick={() => setAspect(id)}>{label}</button>
            ))}
          </div>
        )}
        {panel === "text" && (
          <input className="med-input" maxLength={60} autoFocus placeholder="Texte affiché sur la vidéo" value={text} onChange={(e) => setText(e.target.value)} />
        )}
        <Bottom
          caption={caption}
          setCaption={setCaption}
          withCaption={withCaption}
          onDone={() => onDone({ file, caption, edits: { start, end, duration: dur, mute, rotate, aspect, text } })}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Photo
function drawLayer(ctx, layer, W, H) {
  ctx.save();
  ctx.translate(layer.x * W, layer.y * H);
  ctx.rotate(layer.rot || 0);
  const base = (W / 11) * (layer.scale || 1);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (layer.type === "emoji") {
    ctx.font = `${base * 1.6}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(layer.value, 0, 0);
  } else {
    ctx.font = `900 ${base}px Inter, system-ui, sans-serif`;
    const lines = String(layer.value).split("\n");
    const lh = base * 1.22;
    lines.forEach((line, i) => {
      const y = (i - (lines.length - 1) / 2) * lh;
      const w = ctx.measureText(line).width;
      if (layer.style === "bg") {
        ctx.fillStyle = layer.color;
        const pad = base * 0.3;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-w / 2 - pad, y - lh / 2, w + pad * 2, lh, base * 0.25); else ctx.rect(-w / 2 - pad, y - lh / 2, w + pad * 2, lh);
        ctx.fill();
        ctx.fillStyle = ["#ffffff", "#ffd43b"].includes(layer.color) ? "#0a0a0b" : "#fff";
        ctx.fillText(line, 0, y);
      } else {
        if (layer.style === "outline") {
          ctx.lineJoin = "round";
          ctx.lineWidth = base * 0.16;
          ctx.strokeStyle = layer.color === "#0a0a0b" ? "#fff" : "#0a0a0b";
          ctx.strokeText(line, 0, y);
        } else {
          ctx.shadowColor = "rgba(0,0,0,0.45)";
          ctx.shadowBlur = base * 0.18;
        }
        ctx.fillStyle = layer.color;
        ctx.fillText(line, 0, y);
      }
    });
  }
  ctx.restore();
}

function ImagePanel({ file, onCancel, onDone, withCaption, captionInit }) {
  const mainRef = useRef(null);
  const overRef = useRef(null);
  const boxRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState(null); // draw | shape | blur | crop
  const [drawTool, setDrawTool] = useState("pen"); // pen | marker
  const [shape, setShape] = useState("circle"); // circle | rect | arrow
  const [color, setColor] = useState("#ffd43b");
  const [size, setSize] = useState(8);
  const [layers, setLayers] = useState([]);
  const [history, setHistory] = useState([]);
  const [crop, setCrop] = useState(null);
  const [textEdit, setTextEdit] = useState(null); // {id?, value, color, style}
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [caption, setCaption] = useState(captionInit || "");
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);
  const gesture = useRef(null);
  const layerGesture = useRef(null);

  const snapshot = () => {
    const c = mainRef.current;
    const copy = document.createElement("canvas");
    copy.width = c.width;
    copy.height = c.height;
    copy.getContext("2d").drawImage(c, 0, 0);
    return { canvas: copy, layers: layers.map((l) => ({ ...l })) };
  };
  const setSize2 = (w, h) => {
    mainRef.current.width = w;
    mainRef.current.height = h;
    overRef.current.width = w;
    overRef.current.height = h;
  };
  const restore = (snap) => {
    setSize2(snap.canvas.width, snap.canvas.height);
    mainRef.current.getContext("2d").drawImage(snap.canvas, 0, 0);
    setLayers(snap.layers);
    force((n) => n + 1);
  };
  const commit = () => setHistory((h) => [...h.slice(-19), snapshot()]);
  const undo = () => {
    if (!history.length) return;
    restore(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, MAX / Math.max(im.width, im.height));
      setSize2(Math.round(im.width * k), Math.round(im.height * k));
      mainRef.current.getContext("2d").drawImage(im, 0, 0, mainRef.current.width, mainRef.current.height);
      URL.revokeObjectURL(url);
      setReady(true);
    };
    im.src = url;
  }, [file]);

  const at = (e) => {
    const c = overRef.current;
    const r = c.getBoundingClientRect();
    const t = e.touches?.[0] || e.changedTouches?.[0] || e;
    return { x: ((t.clientX - r.left) / r.width) * c.width, y: ((t.clientY - r.top) / r.height) * c.height };
  };
  const ratio = () => (mainRef.current ? mainRef.current.width / mainRef.current.getBoundingClientRect().width : 1);

  const pixelate = (ctx, x, y, w, h) => {
    if (w < 6 || h < 6) return;
    const cell = Math.max(10, Math.round(Math.max(w, h) / 14));
    const tmp = document.createElement("canvas");
    tmp.width = Math.max(1, Math.round(w / cell));
    tmp.height = Math.max(1, Math.round(h / cell));
    const t = tmp.getContext("2d");
    t.drawImage(mainRef.current, x, y, w, h, 0, 0, tmp.width, tmp.height);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, tmp.width, tmp.height, x, y, w, h);
    ctx.restore();
  };

  const paint = (ctx, g, preview) => {
    const lw = size * ratio() * 0.6;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    if (mode === "draw") {
      if (drawTool === "marker") {
        ctx.globalAlpha = 0.38;
        ctx.lineWidth = lw * 3.2;
        ctx.lineCap = "square";
      } else ctx.lineWidth = lw;
      ctx.beginPath();
      g.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    } else if (mode === "shape" && g.b) {
      const { a, b } = g;
      ctx.lineWidth = lw;
      if (shape === "circle") {
        ctx.beginPath();
        ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (shape === "rect") {
        ctx.beginPath();
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        if (ctx.roundRect) ctx.roundRect(x, y, Math.abs(b.x - a.x), Math.abs(b.y - a.y), lw * 1.5); else ctx.rect(x, y, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        ctx.stroke();
      } else {
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const head = Math.max(18, lw * 3.4);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x - Math.cos(ang) * head * 0.6, b.y - Math.sin(ang) * head * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - head * Math.cos(ang - 0.45), b.y - head * Math.sin(ang - 0.45));
        ctx.lineTo(b.x - head * Math.cos(ang + 0.45), b.y - head * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }
    } else if (mode === "blur" && g.b) {
      const x = Math.min(g.a.x, g.b.x);
      const y = Math.min(g.a.y, g.b.y);
      const w = Math.abs(g.b.x - g.a.x);
      const h = Math.abs(g.b.y - g.a.y);
      if (preview) {
        ctx.setLineDash([10 * ratio(), 8 * ratio()]);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2 * ratio();
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
      } else pixelate(ctx, x, y, w, h);
    }
    ctx.restore();
  };

  const down = (e) => {
    if (!ready || !mode) return;
    const p = at(e);
    if (mode === "crop") {
      const c = crop;
      const corner = c && [["nw", c.x, c.y], ["ne", c.x + c.w, c.y], ["sw", c.x, c.y + c.h], ["se", c.x + c.w, c.y + c.h]]
        .find(([, cx, cy]) => Math.hypot(cx - p.x, cy - p.y) < 46 * ratio());
      if (corner) gesture.current = { mode: corner[0], p, c };
      else if (c && p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) gesture.current = { mode: "move", p, c };
      else gesture.current = { mode: "new", p };
      return;
    }
    gesture.current = { a: p, pts: [p] };
  };
  const move = (e) => {
    const g = gesture.current;
    if (!g) return;
    const p = at(e);
    if (mode === "crop") {
      const W = mainRef.current.width;
      const H = mainRef.current.height;
      let c;
      if (g.mode === "new") c = { x: Math.min(g.p.x, p.x), y: Math.min(g.p.y, p.y), w: Math.abs(p.x - g.p.x), h: Math.abs(p.y - g.p.y) };
      else if (g.mode === "move") c = { ...g.c, x: Math.min(W - g.c.w, Math.max(0, g.c.x + p.x - g.p.x)), y: Math.min(H - g.c.h, Math.max(0, g.c.y + p.y - g.p.y)) };
      else {
        const x2 = g.c.x + g.c.w;
        const y2 = g.c.y + g.c.h;
        const nx = Math.max(0, g.mode.includes("w") ? Math.min(p.x, x2 - 40) : g.c.x);
        const ny = Math.max(0, g.mode.includes("n") ? Math.min(p.y, y2 - 40) : g.c.y);
        const ex = Math.min(W, g.mode.includes("e") ? Math.max(p.x, g.c.x + 40) : x2);
        const ey = Math.min(H, g.mode.includes("s") ? Math.max(p.y, g.c.y + 40) : y2);
        c = { x: nx, y: ny, w: ex - nx, h: ey - ny };
      }
      setCrop(c);
      return;
    }
    if (mode === "draw") g.pts.push(p);
    g.b = p;
    const ov = overRef.current.getContext("2d");
    ov.clearRect(0, 0, overRef.current.width, overRef.current.height);
    paint(ov, g, true);
  };
  const up = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || mode === "crop") return;
    overRef.current.getContext("2d").clearRect(0, 0, overRef.current.width, overRef.current.height);
    if (mode !== "draw" && !g.b) return;
    commit();
    paint(mainRef.current.getContext("2d"), g, false);
  };

  const setCropRatio = (r) => {
    const c = mainRef.current;
    if (!r) { setCrop({ x: c.width * 0.06, y: c.height * 0.06, w: c.width * 0.88, h: c.height * 0.88 }); return; }
    let w = c.width * 0.9;
    let h = w / r;
    if (h > c.height * 0.9) { h = c.height * 0.9; w = h * r; }
    setCrop({ x: (c.width - w) / 2, y: (c.height - h) / 2, w, h });
  };
  const applyCrop = () => {
    if (!crop || crop.w < 20 || crop.h < 20) { setMode(null); setCrop(null); return; }
    commit();
    const c = mainRef.current;
    const tmp = document.createElement("canvas");
    tmp.width = Math.round(crop.w);
    tmp.height = Math.round(crop.h);
    tmp.getContext("2d").drawImage(c, crop.x, crop.y, crop.w, crop.h, 0, 0, tmp.width, tmp.height);
    const sx = c.width / crop.w;
    const sy = c.height / crop.h;
    setSize2(tmp.width, tmp.height);
    c.getContext("2d").drawImage(tmp, 0, 0);
    setLayers((ls) => ls.map((l) => ({
      ...l,
      x: (l.x * (crop.w * sx) - crop.x) / crop.w,
      y: (l.y * (crop.h * sy) - crop.y) / crop.h,
    })));
    setCrop(null);
    setMode(null);
  };
  const rotate = () => {
    commit();
    const c = mainRef.current;
    const tmp = document.createElement("canvas");
    tmp.width = c.height;
    tmp.height = c.width;
    const ctx = tmp.getContext("2d");
    ctx.translate(tmp.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(c, 0, 0);
    setSize2(tmp.width, tmp.height);
    c.getContext("2d").drawImage(tmp, 0, 0);
    setLayers((ls) => ls.map((l) => ({ ...l, x: 1 - l.y, y: l.x, rot: (l.rot || 0) + Math.PI / 2 })));
    if (crop) setCropRatio(null);
  };

  // --- Calques texte / sticker : un doigt déplace, deux doigts agrandissent et tournent
  const layerDown = (e, layer) => {
    e.stopPropagation();
    const box = boxRef.current.getBoundingClientRect();
    const ts = e.touches ? [...e.touches] : [e];
    if (ts.length >= 2) {
      const [a, b] = ts;
      layerGesture.current = {
        id: layer.id, pinch: true, d0: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
        a0: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), s0: layer.scale || 1, r0: layer.rot || 0,
      };
    } else {
      layerGesture.current = { id: layer.id, x0: ts[0].clientX, y0: ts[0].clientY, lx: layer.x, ly: layer.y, box, moved: false, t: Date.now() };
    }
  };
  const layerMove = (e) => {
    const g = layerGesture.current;
    if (!g) return;
    const ts = e.touches ? [...e.touches] : [e];
    if (g.pinch && ts.length >= 2) {
      const [a, b] = ts;
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
      setLayers((ls) => ls.map((l) => (l.id === g.id ? { ...l, scale: Math.min(6, Math.max(0.3, g.s0 * (d / g.d0))), rot: g.r0 + ang - g.a0 } : l)));
    } else if (!g.pinch) {
      const dx = (ts[0].clientX - g.x0) / g.box.width;
      const dy = (ts[0].clientY - g.y0) / g.box.height;
      if (Math.abs(dx) + Math.abs(dy) > 0.01) g.moved = true;
      setLayers((ls) => ls.map((l) => (l.id === g.id ? { ...l, x: g.lx + dx, y: g.ly + dy } : l)));
    }
  };
  const layerUp = () => {
    const g = layerGesture.current;
    layerGesture.current = null;
    if (!g || g.pinch) return;
    const layer = layers.find((l) => l.id === g.id);
    if (!layer) return;
    // glissé en bas de l'écran : supprimé
    if (layer.y > 1.02) { commit(); setLayers((ls) => ls.filter((l) => l.id !== g.id)); return; }
    // simple toucher sur un texte : on le modifie
    if (!g.moved && Date.now() - g.t < 300 && layer.type === "text") setTextEdit({ ...layer });
  };

  const saveText = () => {
    const t = textEdit;
    setTextEdit(null);
    if (!t) return;
    if (!t.value.trim()) { if (t.id) setLayers((ls) => ls.filter((l) => l.id !== t.id)); return; }
    commit();
    if (t.id) setLayers((ls) => ls.map((l) => (l.id === t.id ? { ...l, value: t.value, color: t.color, style: t.style } : l)));
    else setLayers((ls) => [...ls, { id: Date.now(), type: "text", value: t.value, color: t.color, style: t.style, x: 0.5, y: 0.45, scale: 1, rot: 0 }]);
  };
  const addEmoji = (value) => {
    setEmojiOpen(false);
    commit();
    setLayers((ls) => [...ls, { id: Date.now(), type: "emoji", value, x: 0.5, y: 0.5, scale: 1, rot: 0 }]);
  };

  const done = () => {
    setBusy(true);
    const c = mainRef.current;
    const out = document.createElement("canvas");
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext("2d");
    ctx.drawImage(c, 0, 0);
    layers.forEach((l) => drawLayer(ctx, l, c.width, c.height));
    out.toBlob((blob) => {
      if (!blob) { setBusy(false); return; }
      const name = (file.name || "photo").replace(/\.[^.]+$/, "") + "-onvm.jpg";
      onDone({ file: new File([blob], name, { type: "image/jpeg" }), caption });
    }, "image/jpeg", 0.9);
  };

  const pct = (v, total) => `${(v / total) * 100}%`;
  const W = mainRef.current?.width || 1;
  const H = mainRef.current?.height || 1;
  const fontPx = () => (boxRef.current ? boxRef.current.getBoundingClientRect().width / 11 : 30);
  const drawing = mode === "draw" || mode === "shape";

  return (
    <>
      <header className="med-top">
        <Round label="Fermer" onClick={onCancel}>✕</Round>
        <div className="med-top__tools">
          {history.length > 0 && <Round label="Annuler" onClick={undo}>↶</Round>}
          <Round label="Rogner et pivoter" on={mode === "crop"} onClick={() => { if (mode === "crop") { setMode(null); setCrop(null); } else { setMode("crop"); setCropRatio(null); } }}>⬜</Round>
          <Round label="Sticker" onClick={() => { setMode(null); setEmojiOpen(true); }}>😀</Round>
          <Round label="Texte" onClick={() => { setMode(null); setTextEdit({ value: "", color: "#ffffff", style: "shadow" }); }}>Aa</Round>
          <Round label="Formes" on={mode === "shape"} onClick={() => setMode(mode === "shape" ? null : "shape")}>⭕</Round>
          <Round label="Flouter une zone" on={mode === "blur"} onClick={() => setMode(mode === "blur" ? null : "blur")}>▦</Round>
          <Round label="Dessin" on={mode === "draw"} onClick={() => setMode(mode === "draw" ? null : "draw")}>✏️</Round>
        </div>
      </header>

      <div className="med-stage" onTouchMove={layerMove} onTouchEnd={layerUp} onMouseMove={layerMove} onMouseUp={layerUp}>
        <div className="med-canvas" ref={boxRef}>
          <canvas ref={mainRef} />
          <canvas
            ref={overRef}
            className={`med-over ${mode ? "is-active" : ""}`}
            onMouseDown={down}
            onMouseMove={move}
            onMouseUp={up}
            onMouseLeave={up}
            onTouchStart={down}
            onTouchMove={move}
            onTouchEnd={up}
          />
          {layers.map((l) => (
            <span
              key={l.id}
              className={`med-layer is-${l.type} is-${l.style || "plain"} ${mode ? "is-locked" : ""}`}
              style={{
                left: `${l.x * 100}%`,
                top: `${l.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${l.rot || 0}rad) scale(${l.scale || 1})`,
                fontSize: l.type === "emoji" ? fontPx() * 1.6 : fontPx(),
                color: l.type === "text" ? (l.style === "bg" ? (["#ffffff", "#ffd43b"].includes(l.color) ? "#0a0a0b" : "#fff") : l.color) : undefined,
                background: l.style === "bg" ? l.color : undefined,
                WebkitTextStroke: l.style === "outline" ? `${fontPx() * 0.08}px ${l.color === "#0a0a0b" ? "#fff" : "#0a0a0b"}` : undefined,
              }}
              onTouchStart={(e) => layerDown(e, l)}
              onMouseDown={(e) => layerDown(e, l)}
            >
              {l.value}
            </span>
          ))}
          {mode === "crop" && crop && (
            <div className="med-crop" style={{ left: pct(crop.x, W), top: pct(crop.y, H), width: pct(crop.w, W), height: pct(crop.h, H) }}>
              <i className="nw" /><i className="ne" /><i className="sw" /><i className="se" />
              <b className="g1" /><b className="g2" /><b className="g3" /><b className="g4" />
            </div>
          )}
        </div>

        {drawing && (
          <div className="med-palette" onClick={(e) => e.stopPropagation()}>
            {COLORS.map((c) => (
              <button key={c} type="button" className={color === c ? "is-on" : ""} style={{ background: c }} onClick={() => setColor(c)} aria-label="Couleur" />
            ))}
            <input type="range" min="3" max="22" value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Épaisseur" />
          </div>
        )}
        {layerGesture.current && <div className="med-trash">🗑 Glisse ici pour supprimer</div>}
      </div>

      <div className="med-dock">
        {mode === "draw" && (
          <div className="med-chips">
            <button type="button" className={drawTool === "pen" ? "is-on" : ""} onClick={() => setDrawTool("pen")}>✏️ Stylo</button>
            <button type="button" className={drawTool === "marker" ? "is-on" : ""} onClick={() => setDrawTool("marker")}>🖍️ Surligneur</button>
          </div>
        )}
        {mode === "shape" && (
          <div className="med-chips">
            <button type="button" className={shape === "circle" ? "is-on" : ""} onClick={() => setShape("circle")}>⭕ Cercle</button>
            <button type="button" className={shape === "rect" ? "is-on" : ""} onClick={() => setShape("rect")}>⬜ Cadre</button>
            <button type="button" className={shape === "arrow" ? "is-on" : ""} onClick={() => setShape("arrow")}>➜ Flèche</button>
          </div>
        )}
        {mode === "blur" && <p className="med-hint">Trace un cadre sur ce qu’il faut cacher (numéro, visage, adresse…)</p>}
        {mode === "crop" && (
          <div className="med-chips">
            {[["Libre", null], ["1:1", 1], ["4:5", 0.8], ["16:9", 16 / 9], ["9:16", 9 / 16]].map(([label, r]) => (
              <button key={label} type="button" onClick={() => setCropRatio(r)}>{label}</button>
            ))}
            <button type="button" onClick={rotate} aria-label="Pivoter">↻</button>
            <button type="button" className="is-on" onClick={applyCrop}>✓ Valider</button>
          </div>
        )}
        {!mode && layers.length > 0 && <p className="med-hint">Glisse pour déplacer · 2 doigts pour agrandir ou tourner · touche un texte pour le modifier</p>}
        <Bottom caption={caption} setCaption={setCaption} withCaption={withCaption} onDone={done} busy={busy || !ready} />
      </div>

      {textEdit && (
        <div className="med-textedit">
          <div className="med-textedit__top">
            <button type="button" onClick={() => setTextEdit((t) => ({ ...t, style: t.style === "shadow" ? "bg" : t.style === "bg" ? "outline" : "shadow" }))}>
              {textEdit.style === "bg" ? "▣ Fond" : textEdit.style === "outline" ? "◌ Contour" : "A Simple"}
            </button>
            <button type="button" className="is-ok" onClick={saveText}>OK</button>
          </div>
          <textarea
            autoFocus
            rows={3}
            maxLength={120}
            value={textEdit.value}
            placeholder="Écris ton texte"
            onChange={(e) => setTextEdit((t) => ({ ...t, value: e.target.value }))}
            style={{
              color: textEdit.style === "bg" ? (["#ffffff", "#ffd43b"].includes(textEdit.color) ? "#0a0a0b" : "#fff") : textEdit.color,
              background: textEdit.style === "bg" ? textEdit.color : "transparent",
              WebkitTextStroke: textEdit.style === "outline" ? `1.5px ${textEdit.color === "#0a0a0b" ? "#fff" : "#0a0a0b"}` : undefined,
            }}
          />
          <div className="med-textedit__colors">
            {COLORS.map((c) => (
              <button key={c} type="button" className={textEdit.color === c ? "is-on" : ""} style={{ background: c }} onClick={() => setTextEdit((t) => ({ ...t, color: c }))} aria-label="Couleur" />
            ))}
          </div>
        </div>
      )}
      {emojiOpen && (
        <div className="med-sheet" onClick={() => setEmojiOpen(false)}>
          <div className="med-emojis" onClick={(e) => e.stopPropagation()}>
            <span className="med-grip" />
            <div>{EMOJIS.map((em) => <button key={em} type="button" onClick={() => addEmoji(em)}>{em}</button>)}</div>
          </div>
        </div>
      )}
    </>
  );
}

export default function MediaEditor({ file, edits, onCancel, onDone, caption, withCaption = false }) {
  useBackClose(onCancel);
  const isVideo = /^video\//.test(file?.type || "");
  if (!file) return null;
  return createPortal(
    <div className="med-root" role="dialog" aria-label="Retoucher">
      {isVideo ? (
        <VideoPanel file={file} initial={edits} onCancel={onCancel} onDone={onDone} withCaption={withCaption} captionInit={caption} />
      ) : (
        <ImagePanel file={file} onCancel={onCancel} onDone={onDone} withCaption={withCaption} captionInit={caption} />
      )}
    </div>,
    document.body
  );
}
