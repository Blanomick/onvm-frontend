// Retoucher une photo ou une vidéo avant de l'envoyer (messages, publications, stories).
// Photo : rogner, pivoter, entourer, flèche, dessin, texte, sticker emoji.
// Vidéo : couper la longueur, format, pivoter, son, texte (appliqué par Cloudinary).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EMOJIS } from "../utils/stickers";
import "./MediaEditor.css";

const COLORS = ["#ffffff", "#0a0a0b", "#e0245e", "#ffd43b", "#17b26a", "#7c5cff", "#1d9bf0"];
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

function fmt(t) {
  const s = Math.max(0, Math.round(t || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function VideoPanel({ file, initial, onCancel, onDone }) {
  const [src] = useState(() => URL.createObjectURL(file));
  const videoRef = useRef(null);
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(initial?.start || 0);
  const [end, setEnd] = useState(initial?.end || 0);
  const [tool, setTool] = useState("trim");
  const [mute, setMute] = useState(Boolean(initial?.mute));
  const [rotate, setRotate] = useState(initial?.rotate || 0);
  const [aspect, setAspect] = useState(initial?.aspect || "orig");
  const [text, setText] = useState(initial?.text || "");
  const [now, setNow] = useState(0);

  useEffect(() => () => URL.revokeObjectURL(src), [src]);

  const loop = () => {
    const v = videoRef.current;
    if (!v) return;
    setNow(v.currentTime);
    if (end && v.currentTime >= end) v.currentTime = start;
  };

  const box = { orig: undefined, "1:1": "1 / 1", "4:5": "4 / 5", "9:16": "9 / 16", "16:9": "16 / 9" }[aspect];

  return (
    <>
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
            onTimeUpdate={loop}
            onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play() : e.currentTarget.pause())}
          />
          {text.trim() && <span className="med-vtext">{text.trim()}</span>}
        </div>
        <span className="med-badge">{fmt(start)} → {fmt(end)} · {Math.max(0, Math.round(end - start))} s</span>
      </div>

      {tool === "trim" && dur > 0 && (
        <div className="med-trim">
          <div className="med-trim__bar">
            <i className="med-trim__off" style={{ left: 0, width: `${(start / dur) * 100}%` }} />
            <i className="med-trim__off" style={{ right: 0, width: `${(1 - end / dur) * 100}%` }} />
            <i className="med-trim__sel" style={{ left: `${(start / dur) * 100}%`, right: `${(1 - end / dur) * 100}%` }} />
            <i className="med-trim__now" style={{ left: `${(now / dur) * 100}%` }} />
            <input
              type="range"
              min="0"
              max={dur}
              step="0.1"
              value={start}
              aria-label="Début"
              onChange={(e) => {
                const v = Math.min(Number(e.target.value), end - 1);
                setStart(v);
                if (videoRef.current) videoRef.current.currentTime = v;
              }}
            />
            <input
              type="range"
              min="0"
              max={dur}
              step="0.1"
              value={end}
              aria-label="Fin"
              onChange={(e) => {
                const v = Math.max(Number(e.target.value), start + 1);
                setEnd(v);
                if (videoRef.current) videoRef.current.currentTime = Math.max(start, v - 1.5);
              }}
            />
          </div>
          <div className="med-trim__labels"><span>0:00</span><b>{Math.round(end - start)} s gardées sur {Math.round(dur)} s</b><span>{fmt(dur)}</span></div>
        </div>
      )}
      {tool === "crop" && (
        <div className="med-chips">
          {[["orig", "Original"], ["1:1", "Carré"], ["4:5", "4:5"], ["9:16", "9:16"], ["16:9", "16:9"]].map(([id, label]) => (
            <button key={id} type="button" className={aspect === id ? "is-on" : ""} onClick={() => setAspect(id)}>{label}</button>
          ))}
        </div>
      )}
      {tool === "text" && (
        <input className="med-input" maxLength={60} autoFocus placeholder="Texte affiché sur la vidéo" value={text} onChange={(e) => setText(e.target.value)} />
      )}

      <div className="med-tools">
        {[["trim", "✂️", "Couper"], ["crop", "⬜", "Format"], ["rotate", "↻", "Pivoter"], ["mute", mute ? "🔇" : "🔊", "Son"], ["text", "Aa", "Texte"]].map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={tool === id || (id === "mute" && mute) ? "is-on" : ""}
            onClick={() => {
              if (id === "rotate") setRotate((r) => (r + 90) % 360);
              else if (id === "mute") setMute((m) => !m);
              else setTool(id);
            }}
          >
            <span>{icon}</span>{label}
          </button>
        ))}
      </div>
      <footer className="med-foot">
        <button type="button" onClick={onCancel}>Annuler</button>
        <button
          type="button"
          className="is-primary"
          onClick={() => onDone({ file, edits: { start, end, duration: dur, mute, rotate, aspect, text } })}
        >
          Terminé
        </button>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------------------
function ImagePanel({ file, onCancel, onDone }) {
  const mainRef = useRef(null);
  const overRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState("circle");
  const [color, setColor] = useState("#ffd43b");
  const [size, setSize] = useState(8);
  const [history, setHistory] = useState([]);
  const [future, setFuture] = useState([]);
  const [crop, setCrop] = useState(null); // {x,y,w,h} en px du canvas
  const [pending, setPending] = useState(null); // {x,y} pour texte / emoji
  const [textValue, setTextValue] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const gesture = useRef(null);

  const snapshot = () => {
    const c = mainRef.current;
    const copy = document.createElement("canvas");
    copy.width = c.width;
    copy.height = c.height;
    copy.getContext("2d").drawImage(c, 0, 0);
    return copy;
  };
  const restore = (copy) => {
    const c = mainRef.current;
    c.width = copy.width;
    c.height = copy.height;
    overRef.current.width = copy.width;
    overRef.current.height = copy.height;
    c.getContext("2d").drawImage(copy, 0, 0);
  };
  const commit = () => { setHistory((h) => [...h.slice(-14), snapshot()]); setFuture([]); };

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, MAX / Math.max(im.width, im.height));
      const c = mainRef.current;
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      overRef.current.width = c.width;
      overRef.current.height = c.height;
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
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
  const scale = () => (mainRef.current ? mainRef.current.width / mainRef.current.getBoundingClientRect().width : 1);

  const drawShape = (ctx, kind, a, b, pts) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size * scale() * 0.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (kind === "circle") {
      ctx.beginPath();
      ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2 || 1, Math.abs(b.y - a.y) / 2 || 1, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === "arrow") {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const head = Math.max(18, ctx.lineWidth * 3.2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - head * Math.cos(ang - 0.5), b.y - head * Math.sin(ang - 0.5));
      ctx.lineTo(b.x - head * Math.cos(ang + 0.5), b.y - head * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
    } else if (kind === "pen" && pts?.length) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.stroke();
    }
    ctx.restore();
  };

  const down = (e) => {
    if (!ready) return;
    const p = at(e);
    if (tool === "text" || tool === "emoji") {
      setPending(p);
      if (tool === "emoji") setEmojiOpen(true);
      return;
    }
    if (tool === "crop") {
      const c = crop;
      if (c && p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) {
        // près d'un coin : on redimensionne, sinon on déplace
        const corner = [["nw", c.x, c.y], ["ne", c.x + c.w, c.y], ["sw", c.x, c.y + c.h], ["se", c.x + c.w, c.y + c.h]]
          .find(([, cx, cy]) => Math.hypot(cx - p.x, cy - p.y) < 40 * scale());
        gesture.current = { mode: corner ? corner[0] : "move", p, c };
      } else {
        gesture.current = { mode: "new", p };
      }
      return;
    }
    gesture.current = { a: p, pts: [p] };
  };

  const move = (e) => {
    const g = gesture.current;
    if (!g) return;
    const p = at(e);
    const W = mainRef.current.width;
    const H = mainRef.current.height;
    if (tool === "crop") {
      let c;
      if (g.mode === "new") c = { x: Math.min(g.p.x, p.x), y: Math.min(g.p.y, p.y), w: Math.abs(p.x - g.p.x), h: Math.abs(p.y - g.p.y) };
      else if (g.mode === "move") c = { ...g.c, x: Math.min(W - g.c.w, Math.max(0, g.c.x + p.x - g.p.x)), y: Math.min(H - g.c.h, Math.max(0, g.c.y + p.y - g.p.y)) };
      else {
        const x2 = g.c.x + g.c.w;
        const y2 = g.c.y + g.c.h;
        const nx = g.mode.includes("w") ? Math.min(p.x, x2 - 40) : g.c.x;
        const ny = g.mode.includes("n") ? Math.min(p.y, y2 - 40) : g.c.y;
        const ex = g.mode.includes("e") ? Math.max(p.x, g.c.x + 40) : x2;
        const ey = g.mode.includes("s") ? Math.max(p.y, g.c.y + 40) : y2;
        c = { x: Math.max(0, nx), y: Math.max(0, ny), w: Math.min(W, ex) - Math.max(0, nx), h: Math.min(H, ey) - Math.max(0, ny) };
      }
      setCrop(c);
      return;
    }
    const ov = overRef.current.getContext("2d");
    ov.clearRect(0, 0, overRef.current.width, overRef.current.height);
    if (tool === "pen") g.pts.push(p);
    drawShape(ov, tool, g.a, p, g.pts);
    g.b = p;
  };

  const up = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || tool === "crop") return;
    overRef.current.getContext("2d").clearRect(0, 0, overRef.current.width, overRef.current.height);
    if (!g.b) return;
    commit();
    drawShape(mainRef.current.getContext("2d"), tool, g.a, g.b, g.pts);
  };

  const applyCrop = () => {
    if (!crop || crop.w < 20 || crop.h < 20) { setCrop(null); return; }
    commit();
    const c = mainRef.current;
    const tmp = document.createElement("canvas");
    tmp.width = Math.round(crop.w);
    tmp.height = Math.round(crop.h);
    tmp.getContext("2d").drawImage(c, crop.x, crop.y, crop.w, crop.h, 0, 0, tmp.width, tmp.height);
    restore(tmp);
    setCrop(null);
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
    restore(tmp);
    setCrop(null);
  };

  const stamp = (value, isEmoji) => {
    if (!pending || !value.trim()) { setPending(null); return; }
    commit();
    const ctx = mainRef.current.getContext("2d");
    const base = Math.max(28, mainRef.current.width / 12);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (isEmoji) {
      ctx.font = `${base * 1.6}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.fillText(value, pending.x, pending.y);
    } else {
      ctx.font = `900 ${base}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(value).width;
      const pad = base * 0.35;
      ctx.fillStyle = color === "#ffffff" ? "rgba(0,0,0,0.55)" : color;
      ctx.beginPath();
      const rx = pending.x - w / 2 - pad;
      const ry = pending.y - base * 0.7;
      ctx.roundRect ? ctx.roundRect(rx, ry, w + pad * 2, base * 1.4, base * 0.3) : ctx.rect(rx, ry, w + pad * 2, base * 1.4);
      ctx.fill();
      ctx.fillStyle = ["#ffd43b", "#ffffff"].includes(color) && color !== "#ffffff" ? "#0a0a0b" : "#fff";
      ctx.fillText(value, pending.x, pending.y);
    }
    ctx.restore();
    setPending(null);
    setTextValue("");
    setEmojiOpen(false);
  };

  const undo = () => {
    if (!history.length) return;
    setFuture((f) => [snapshot(), ...f]);
    restore(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setHistory((h) => [...h, snapshot()]);
    restore(future[0]);
    setFuture((f) => f.slice(1));
  };

  const done = () => {
    mainRef.current.toBlob((blob) => {
      if (!blob) return onCancel();
      const name = (file.name || "photo").replace(/\.[^.]+$/, "") + "-onvm.jpg";
      onDone({ file: new File([blob], name, { type: "image/jpeg" }) });
    }, "image/jpeg", 0.9);
  };

  const cropStyle = useCallback(() => {
    if (!crop || !mainRef.current) return null;
    const c = mainRef.current;
    return {
      left: `${(crop.x / c.width) * 100}%`,
      top: `${(crop.y / c.height) * 100}%`,
      width: `${(crop.w / c.width) * 100}%`,
      height: `${(crop.h / c.height) * 100}%`,
    };
  }, [crop]);

  return (
    <>
      <div className="med-undo">
        <button type="button" onClick={undo} disabled={!history.length} aria-label="Annuler">↶</button>
        <button type="button" onClick={redo} disabled={!future.length} aria-label="Rétablir">↷</button>
      </div>
      <div className="med-stage">
        <div className="med-canvas">
          <canvas ref={mainRef} />
          <canvas
            ref={overRef}
            className="med-over"
            onMouseDown={down}
            onMouseMove={move}
            onMouseUp={up}
            onMouseLeave={up}
            onTouchStart={down}
            onTouchMove={move}
            onTouchEnd={up}
          />
          {tool === "crop" && crop && (
            <div className="med-crop" style={cropStyle()}>
              <i className="nw" /><i className="ne" /><i className="sw" /><i className="se" />
            </div>
          )}
        </div>
      </div>

      {tool === "crop" && (
        <div className="med-chips">
          <span className="med-hint">{crop ? "Déplace ou ajuste le cadre" : "Trace le cadre à garder"}</span>
          {crop && <button type="button" className="is-on" onClick={applyCrop}>✓ Rogner</button>}
        </div>
      )}
      {["circle", "arrow", "pen", "text"].includes(tool) && (
        <div className="med-colors">
          {COLORS.map((c) => (
            <button key={c} type="button" className={color === c ? "is-on" : ""} style={{ background: c }} onClick={() => setColor(c)} aria-label="Couleur" />
          ))}
          {tool !== "text" && (
            <input type="range" min="3" max="20" value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Épaisseur" />
          )}
        </div>
      )}

      <div className="med-tools">
        {[["crop", "⬜", "Rogner"], ["rotate", "↻", "Pivoter"], ["circle", "⭕", "Entourer"], ["arrow", "➡️", "Flèche"], ["pen", "🖌️", "Dessin"], ["text", "Aa", "Texte"], ["emoji", "😀", "Sticker"]].map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={tool === id ? "is-on" : ""}
            onClick={() => {
              if (id === "rotate") { rotate(); return; }
              setTool(id);
              if (id === "crop" && mainRef.current) {
                const c = mainRef.current;
                setCrop({ x: c.width * 0.08, y: c.height * 0.08, w: c.width * 0.84, h: c.height * 0.84 });
              } else setCrop(null);
            }}
          >
            <span>{icon}</span>{label}
          </button>
        ))}
      </div>
      <p className="med-hint med-hint--center">
        {{ circle: "Fais glisser ton doigt pour entourer", arrow: "Fais glisser pour tracer une flèche", pen: "Dessine avec ton doigt", text: "Touche l’endroit où écrire", emoji: "Touche l’endroit où coller le sticker", crop: "" }[tool]}
      </p>

      <footer className="med-foot">
        <button type="button" onClick={onCancel}>Annuler</button>
        <button type="button" className="is-primary" onClick={done} disabled={!ready}>Terminé</button>
      </footer>

      {pending && tool === "text" && (
        <div className="med-ask" onClick={() => setPending(null)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); stamp(textValue, false); }}>
            <input autoFocus maxLength={60} placeholder="Ton texte" value={textValue} onChange={(e) => setTextValue(e.target.value)} />
            <button type="submit">OK</button>
          </form>
        </div>
      )}
      {pending && emojiOpen && (
        <div className="med-ask" onClick={() => { setPending(null); setEmojiOpen(false); }}>
          <div className="med-emojis" onClick={(e) => e.stopPropagation()}>
            {EMOJIS.map((em) => <button key={em} type="button" onClick={() => stamp(em, true)}>{em}</button>)}
          </div>
        </div>
      )}
    </>
  );
}

export default function MediaEditor({ file, edits, onCancel, onDone }) {
  const isVideo = /^video\//.test(file?.type || "");
  if (!file) return null;
  return createPortal(
    <div className="med-root" role="dialog" aria-label="Retoucher">
      {isVideo ? (
        <VideoPanel file={file} initial={edits} onCancel={onCancel} onDone={onDone} />
      ) : (
        <ImagePanel file={file} onCancel={onCancel} onDone={onDone} />
      )}
    </div>,
    document.body
  );
}
