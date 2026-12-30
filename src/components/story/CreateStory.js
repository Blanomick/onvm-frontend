import { useBackClose } from "../../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiX, FiRefreshCw, FiImage, FiChevronLeft, FiArrowRight, FiCheck, FiUsers, FiStar, FiCircle, FiMusic, FiSmile, FiMaximize, FiMinimize } from "react-icons/fi";
import StoryCanvas, { fitModeOf } from "./StoryCanvas";
import { BACKGROUNDS, FONTS, COLORS, fontStyle } from "./storyStyles";
import { fastImage, videoPoster } from "../../utils/fastMedia";
import MusicSheet from "../moment/MusicSheet";
import { playMusic, stopMusic } from "../moment/music";
import { getUploadSignature, uploadToCloudinary } from "../../utils/cloudinaryUpload";
import { readUser } from "../../utils/currentUser";
import { showToast } from "../../utils/toast";
import "./Story.css";
import { ScheduleSheet, scheduleSend, whenLabel } from "../../utils/schedule";
import MediaEditor, { applyVideoEdits } from "../MediaEditor";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const EMOJIS = ["😂", "🔥", "❤️", "😍", "🎉", "👀", "💯", "🙏", "😎", "🥳", "✨", "🇨🇮"];
let seq = 0;
const newId = () => `ov${Date.now()}${(seq += 1)}`;

function headers(json) {
  const token = localStorage.getItem("token");
  return { ...(json ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

async function shrinkImage(file, max = 1600) {
  if (!/^image\//.test(file.type) || /gif/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ? new File([blob], "story.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/* ---------------- Étape 1 : la caméra ---------------- */
function Camera({ onCaptured, onTextOnly, onClose }) {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const holdRef = useRef(null);
  const galleryRef = useRef(null);
  const [facing, setFacing] = useState("environment");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [recording, setRecording] = useState(0);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stopped = false;
    const start = async () => {
      setReady(false);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: facing, width: { ideal: 1080 }, height: { ideal: 1920 } },
            audio: true,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
        }
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    start();
    return () => {
      stopped = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
    canvas.toBlob((blob) => blob && onCaptured(new File([blob], "story.jpg", { type: "image/jpeg" })), "image/jpeg", 0.9);
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") return;
    const type = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    const chunks = [];
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
      const ext = /mp4/.test(blob.type) ? "mp4" : "webm";
      onCaptured(new File([blob], `story.${ext}`, { type: blob.type }));
    };
    recorder.start(250);
    recorderRef.current = recorder;
    const began = Date.now();
    setRecording(0.001);
    holdRef.current.timer = setInterval(() => {
      const elapsed = (Date.now() - began) / 30000;
      setRecording(Math.min(1, elapsed));
      if (elapsed >= 1) stopRecording();
    }, 100);
  };

  const stopRecording = () => {
    clearInterval(holdRef.current?.timer);
    setRecording(0);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recorderRef.current = null;
  };

  const pressStart = () => {
    holdRef.current = { at: Date.now() };
    holdRef.current.wait = setTimeout(startRecording, 350);
  };
  const pressEnd = () => {
    if (!holdRef.current) return;
    clearTimeout(holdRef.current.wait);
    if (recorderRef.current) stopRecording();
    else takePhoto();
    holdRef.current = null;
  };

  return (
    <div className="onvm-cam">
      <div className="onvm-cam__view">
        {!failed && <video ref={videoRef} playsInline muted className={facing === "user" ? "is-mirror" : ""} />}
        {failed && (
          <div className="onvm-cam__fallback">
            <p>La caméra n’est pas disponible. Autorise-la dans les réglages, ou choisis une photo.</p>
            <button type="button" onClick={() => galleryRef.current?.click()}>
              <FiImage /> Ouvrir la galerie
            </button>
          </div>
        )}
        {flash && <span className="onvm-cam__flash" />}
      </div>

      <div className="onvm-cam__top">
        <button type="button" onClick={onClose} aria-label="Fermer">
          <FiX />
        </button>
        <span />
      </div>

      <div className="onvm-cam__side">
        <button type="button" onClick={onTextOnly}>
          <span>Texte seul</span>
          <i>Aa</i>
        </button>
      </div>

      <button type="button" className="onvm-cam__gallery" onClick={() => galleryRef.current?.click()} aria-label="Galerie">
        <FiImage />
      </button>
      <button
        type="button"
        className={`onvm-cam__shutter ${recording ? "is-rec" : ""}`}
        disabled={!ready}
        onPointerDown={pressStart}
        onPointerUp={pressEnd}
        onPointerLeave={() => recorderRef.current && pressEnd()}
        aria-label="Prendre une photo (garder appuyé pour une vidéo)"
        style={recording ? { "--rec": `${recording * 360}deg` } : undefined}
      >
        <span />
      </button>
      <button type="button" className="onvm-cam__flip" onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} aria-label="Changer de caméra">
        <FiRefreshCw />
      </button>
      <p className="onvm-cam__hint">{recording ? "Enregistrement… relâche pour arrêter" : "Touche pour une photo · garde appuyé pour une vidéo"}</p>

      <nav className="onvm-cam__modes">
        <button type="button" onClick={() => navigate("/create-publication")}>Publication</button>
        <button type="button" className="is-on">Story</button>
        <button type="button" onClick={() => navigate("/moment")}>Moment</button>
        <button type="button" onClick={() => navigate("/lives/new")}>Live</button>
      </nav>

      <input
        ref={galleryRef}
        type="file"
        accept="image/*,video/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onCaptured(file);
        }}
      />
    </div>
  );
}

/* ---------------- Outils de l'éditeur ---------------- */
function TextTool({ initial, onDone, onCancel }) {
  const [text, setText] = useState(initial?.text || "");
  const [color, setColor] = useState(initial?.color || "#FFFFFF");
  const [font, setFont] = useState(initial?.font || "classique");
  const [boxed, setBoxed] = useState(initial?.boxed ?? false);
  return (
    <div className="onvm-texttool">
      <div className="onvm-texttool__top">
        <button type="button" onClick={onCancel}>Annuler</button>
        <button type="button" className="is-box" onClick={() => setBoxed((b) => !b)} aria-pressed={boxed}>
          <span style={{ background: boxed ? color : "transparent", color: boxed ? (color === "#FFFFFF" ? "#0A0A0B" : "#fff") : color }}>A</span>
        </button>
        <button type="button" className="is-ok" onClick={() => onDone(text.trim() ? { text: text.trim(), color, font, boxed } : null)}>
          OK
        </button>
      </div>
      <textarea
        autoFocus
        value={text}
        maxLength={160}
        onChange={(e) => setText(e.target.value)}
        placeholder="Écris…"
        style={{ ...fontStyle(font, color), color: boxed ? (color === "#FFFFFF" ? "#0A0A0B" : "#fff") : color, background: boxed ? color : "transparent" }}
      />
      <div className="onvm-texttool__fonts">
        {Object.entries(FONTS).map(([id, f]) => (
          <button key={id} type="button" className={font === id ? "is-on" : ""} style={fontStyle(id, "#fff")} onClick={() => setFont(id)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="onvm-texttool__colors">
        {COLORS.map((c) => (
          <button key={c} type="button" className={color === c ? "is-on" : ""} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
        ))}
      </div>
    </div>
  );
}

function StickerSheet({ onAdd, onClose }) {
  useBackClose(() => onClose?.());
  const user = readUser();
  const [ask, setAsk] = useState(null); // { kind, value }
  const [ix, setIx] = useState(null); // { kind, text, a, b, emoji }
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    fetch(`${API}/api/moments/today`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setStreak(d.streak || 0))
      .catch(() => undefined);
  }, []);

  const time = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const items = [
    { id: "lieu", label: "📍 Lieu", ask: user?.commune || "" },
    { id: "mention", label: "@ Mention", ask: "" },
    { id: "hashtag", label: "# Hashtag", ask: "" },
    { id: "heure", label: `🕒 ${time}` },
    ...(streak > 0 ? [{ id: "serie", label: `⚡ Série ${streak} j` }] : []),
  ];
  const interactive = [
    { id: "question", label: "❓ Question", hint: "Pose une question, tes abonnés répondent" },
    { id: "poll", label: "📊 Sondage", hint: "Deux choix, résultats en direct" },
    { id: "slider", label: "😍 Curseur", hint: "On glisse l’emoji pour noter" },
  ];

  const finish = (kind, value) => {
    const v = String(value || "").trim();
    if (!v && !["heure", "serie"].includes(kind)) return;
    const map = {
      lieu: { text: `📍 ${v}`, style: "white" },
      mention: { text: `@${v.replace(/^@/, "")}`, style: "violet" },
      hashtag: { text: `#${v.replace(/^#/, "").replace(/\s+/g, "")}`, style: "white" },
      heure: { text: `🕒 ${time}`, style: "white" },
      serie: { text: `⚡ ${streak} jour${streak > 1 ? "s" : ""} de série`, style: "yellow" },
    };
    onAdd({ kind: "sticker", ...map[kind] });
  };

  return (
    <div className="onvm-sheet2__back" onClick={onClose} role="presentation">
      <div className="onvm-sheet2" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet2__grip" />
        <h3>Stickers</h3>
        {ix ? (
          <div className="onvm-sheet2__ix">
            <input
              autoFocus
              value={ix.text}
              onChange={(e) => setIx({ ...ix, text: e.target.value })}
              placeholder={{ question: "Pose ta question…", poll: "Ta question…", slider: "Tu kiffes le nouveau son ?" }[ix.kind]}
              maxLength={80}
            />
            {ix.kind === "poll" && (
              <div className="onvm-sheet2__two">
                <input value={ix.a} onChange={(e) => setIx({ ...ix, a: e.target.value })} placeholder="Choix 1" maxLength={24} />
                <input value={ix.b} onChange={(e) => setIx({ ...ix, b: e.target.value })} placeholder="Choix 2" maxLength={24} />
              </div>
            )}
            {ix.kind === "slider" && (
              <div className="onvm-sheet2__emojipick">
                {["😍", "🔥", "😂", "🤤", "💯", "🥵"].map((emoji) => (
                  <button key={emoji} type="button" className={ix.emoji === emoji ? "is-on" : ""} onClick={() => setIx({ ...ix, emoji })}>
                    {emoji}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="onvm-sheet2__go"
              disabled={!ix.text.trim() || (ix.kind === "poll" && (!ix.a.trim() || !ix.b.trim()))}
              onClick={() =>
                onAdd({
                  kind: ix.kind,
                  text: ix.text.trim(),
                  ...(ix.kind === "poll" ? { options: [ix.a.trim(), ix.b.trim()] } : {}),
                  ...(ix.kind === "slider" ? { emoji: ix.emoji } : {}),
                  rotate: 0,
                })
              }
            >
              Ajouter le sticker
            </button>
          </div>
        ) : ask ? (
          <div className="onvm-sheet2__ask">
            <input
              autoFocus
              value={ask.value}
              onChange={(e) => setAsk({ ...ask, value: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && finish(ask.kind, ask.value)}
              placeholder={{ lieu: "Quartier, lieu…", mention: "pseudo", hashtag: "hashtag", question: "Ta question…" }[ask.kind]}
              maxLength={60}
            />
            <button type="button" onClick={() => finish(ask.kind, ask.value)}>
              <FiCheck />
            </button>
          </div>
        ) : (
          <>
            <div className="onvm-sheet2__grid">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (item.ask !== undefined ? setAsk({ kind: item.id, value: item.ask }) : finish(item.id))}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="onvm-sheet2__label">Tes abonnés répondent</p>
            <div className="onvm-sheet2__grid">
              {interactive.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="is-ix"
                  onClick={() => setIx({ kind: item.id, text: "", a: item.id === "poll" ? "Oui" : "", b: item.id === "poll" ? "Non" : "", emoji: "😍" })}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="onvm-sheet2__emojis">
              {EMOJIS.map((emoji) => (
                <button key={emoji} type="button" onClick={() => onAdd({ kind: "emoji", text: emoji })}>
                  {emoji}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function AudienceSheet({ initial, onSend, onClose, busy, progress }) {
  useBackClose(() => onClose?.());
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState(initial || "followers");
  const [circleId, setCircleId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [close, setClose] = useState([]);

  useEffect(() => {
    fetch(`${API}/api/stories/audiences`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : { closeFriends: [], people: [], circles: [] }))
      .then((d) => {
        setData(d);
        setClose(d.closeFriends || []);
      })
      .catch(() => setData({ closeFriends: [], people: [], circles: [] }));
  }, []);

  const saveClose = async () => {
    try {
      await fetch(`${API}/api/stories/close-friends`, { method: "PUT", headers: headers(true), body: JSON.stringify({ ids: close }) });
      setData((d) => ({ ...d, closeFriends: close }));
      setEditing(false);
      setChoice("close");
    } catch {
      showToast("Enregistrement impossible.", "error");
    }
  };

  if (editing) {
    return (
      <div className="onvm-sheet2__back" onClick={() => setEditing(false)} role="presentation">
        <div className="onvm-sheet2" onClick={(e) => e.stopPropagation()}>
          <span className="onvm-sheet2__grip" />
          <h3>Mon cercle proche</h3>
          <p className="onvm-sheet2__sub">Ils verront les stories que tu partages en « Cercle proche ».</p>
          <div className="onvm-sheet2__people">
            {(data?.people || []).map((p) => {
              const on = close.includes(Number(p.id));
              return (
                <button key={p.id} type="button" className={on ? "is-on" : ""} onClick={() => setClose((list) => (on ? list.filter((id) => id !== Number(p.id)) : [...list, Number(p.id)]))}>
                  <img src={/^https?:/.test(p.profilePicture || "") ? p.profilePicture : "/default-profile.svg"} alt="" data-avatar="true" />
                  <span>{p.username}</span>
                  <em>{on && <FiCheck />}</em>
                </button>
              );
            })}
            {data && !data.people.length && <p className="onvm-sheet2__sub">Suis des personnes pour créer ton cercle proche.</p>}
          </div>
          <button type="button" className="onvm-sheet2__go" onClick={saveClose}>
            Enregistrer ({close.length})
          </button>
        </div>
      </div>
    );
  }

  const options = [
    { id: "followers", icon: <FiUsers />, tone: "violet", title: "Mes abonnés", sub: "Tout le monde qui te suit" },
    {
      id: "close",
      icon: <FiStar />,
      tone: "green",
      title: "Cercle proche",
      sub: data ? `${data.closeFriends.length} ami${data.closeFriends.length > 1 ? "s" : ""} choisi${data.closeFriends.length > 1 ? "s" : ""} · modifier` : "Seulement tes amis choisis",
    },
    { id: "circle", icon: <FiCircle />, tone: "orange", title: "Un cercle", sub: "Famille, collègues, la team…" },
  ];

  return (
    <div className="onvm-sheet2__back" onClick={() => !busy && onClose()} role="presentation">
      <div className="onvm-sheet2" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet2__grip" />
        <h3>Qui peut voir ta story ?</h3>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`onvm-aud ${choice === o.id ? "is-on" : ""}`}
            onClick={() => {
              if (o.id === "close" && (choice === "close" || !data?.closeFriends.length)) setEditing(true);
              setChoice(o.id);
            }}
          >
            <i className={`is-${o.tone}`}>{o.icon}</i>
            <span>
              <b>{o.title}</b>
              <small>{o.sub}</small>
            </span>
            <em />
          </button>
        ))}
        {choice === "circle" && (
          <div className="onvm-sheet2__circles">
            {(data?.circles || []).map((c) => (
              <button key={c.id} type="button" className={circleId === c.id ? "is-on" : ""} onClick={() => setCircleId(c.id)}>
                {c.name}
              </button>
            ))}
            {data && !data.circles.length && <p className="onvm-sheet2__sub">Tu n’es dans aucun cercle pour l’instant.</p>}
          </div>
        )}
        <button
          type="button"
          className="onvm-sheet2__go"
          disabled={busy || (choice === "circle" && !circleId) || (choice === "close" && !data?.closeFriends.length)}
          onClick={() => onSend(choice, circleId)}
        >
          {busy ? `Envoi… ${progress ? `${progress} %` : ""}` : "Partager · disparaît dans 24 h"}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Page complète ---------------- */
export default function CreateStory() {
  const navigate = useNavigate();
  const user = readUser();
  const [story, setStory] = useState(null); // { type, file, mediaUrl, text, background, font, overlays }
  const [mediaRatio, setMediaRatio] = useState(null);
  const [music, setMusic] = useState(null);
  const [tool, setTool] = useState(null); // 'text' | 'stickers' | 'music' | 'audience'
  const [editingText, setEditingText] = useState(null);
  const [audience, setAudience] = useState("followers");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [choices, setChoices] = useState([]); // publication à plusieurs photos
  const leaveRef = useRef(false); // venu d'une publication : retour = on y retourne

  useEffect(() => () => stopMusic(), []);

  // Story préparée ailleurs (réponse à une question, récap de la semaine…)
  useEffect(() => {
    try {
      const prefill = JSON.parse(sessionStorage.getItem("onvm_story_prefill") || "null");
      if (prefill) {
        sessionStorage.removeItem("onvm_story_prefill");
        const first = prefill.media?.[0];
        if (prefill.back) leaveRef.current = true;
        if (first) {
          // publication partagée : sa photo ou sa vidéo est déjà en ligne
          setChoices(prefill.media);
          setStory({ type: first.kind === "video" ? "video" : "image", mediaUrl: first.url, remote: true, overlays: prefill.overlays || [] });
        } else setStory({ type: "text", text: prefill.text || "", background: prefill.background || "violet", font: prefill.font || "classique", overlays: prefill.overlays || [] });
        if (prefill.music) {
          const m = { ...prefill.music, start: prefill.music.start || 0, duration: 15 };
          setMusic(m);
          setStory((s) => ({ ...s, overlays: [...s.overlays, { id: newId(), kind: "music", x: 50, y: 78, rotate: -3 }] }));
        }
      }
    } catch {
      // ignore
    }
  }, []);
  useEffect(() => () => story?.mediaUrl?.startsWith("blob:") && URL.revokeObjectURL(story.mediaUrl), [story?.mediaUrl]);

  const captured = (file) => {
    const kind = /^video\//.test(file.type) || /\.(mp4|webm|mov)$/i.test(file.name) ? "video" : "image";
    if (kind === "video" && file.size > 100 * 1024 * 1024) {
      showToast("Vidéo trop lourde : 100 Mo maximum.", "error");
      return;
    }
    setStory({ type: kind, file, mediaUrl: URL.createObjectURL(file), overlays: [] });
  };

  const setOverlays = useCallback((overlays) => setStory((s) => ({ ...s, overlays })), []);

  const addOverlay = (overlay) => {
    setStory((s) => ({
      ...s,
      overlays: [...(s.overlays || []), { id: newId(), x: 50, y: 40 + Math.random() * 15, rotate: Math.round(Math.random() * 8 - 4), ...overlay }],
    }));
    setTool(null);
  };

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [retouch, setRetouch] = useState(false);
  const leave = () => {
    if (busy) return;
    stopMusic();
    if (leaveRef.current) { navigate(-1); return; }
    setMusic(null);
    setStory(null);
  };
  useBackClose(leave, Boolean(story));
  useBackClose(() => setEditingText(null), Boolean(editingText));
  const publish = async (choice, circleId, scheduleAt) => {
    const when = scheduleAt instanceof Date ? scheduleAt : null;
    if (!user?.id || busy) return;
    if (story.type === "text" && !story.text?.trim()) {
      showToast("Écris quelque chose avant de partager.", "error");
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      let mediaUrl = null;
      if (story.remote) mediaUrl = story.mediaUrl;
      else if (story.type !== "text") {
        const token = localStorage.getItem("token");
        const signature = await getUploadSignature(API, token, story.type);
        const file = story.type === "image" ? await shrinkImage(story.file) : story.file;
        const uploaded = await uploadToCloudinary(file, signature, story.type, (loaded, total) =>
          setProgress(total ? Math.min(99, Math.round((loaded / total) * 100)) : 0)
        );
        mediaUrl = story.edits ? applyVideoEdits(uploaded.url, story.edits) : uploaded.url;
      }
      const storyBody = {
          userId: user.id,
          type: story.type,
          mediaUrl,
          text: story.type === "text" ? story.text.trim() : null,
          background: story.background,
          font: story.font,
          overlays: story.overlays || [],
          music: music ? { ...music, preview: music.source === "onvm" ? music.preview : null } : null,
          audience: choice,
          circleId,
          mediaFit: story.type !== "text" ? fitModeOf(story, mediaRatio) : undefined,
        };
      if (when) {
        // ⏰ Story programmée : le serveur la partagera à l'heure choisie
        await scheduleSend({
          kind: "story",
          body: storyBody,
          sendAt: when,
          preview: { text: story.type === "text" ? story.text.trim() : "", media: mediaUrl, mediaType: story.type },
        });
        stopMusic();
        showToast(`⏰ Story programmée pour ${whenLabel(when)}`, "success");
        navigate("/programmes");
        return;
      }
      const response = await fetch(`${API}/api/stories`, {
        method: "POST",
        headers: headers(true),
        body: JSON.stringify(storyBody),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Partage impossible.");
      stopMusic();
      showToast("Story partagée · visible 24 h", "success");
      navigate("/autour");
    } catch (error) {
      showToast(error.message || "Partage impossible.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (!story) {
    return (
      <Camera
        onCaptured={captured}
        onTextOnly={() => setStory({ type: "text", text: "", background: "violet", font: "classique", overlays: [] })}
        onClose={() => navigate(-1)}
      />
    );
  }

  const isText = story.type === "text";

  return (
    <div className="onvm-editor">
      <StoryCanvas
        onRatio={setMediaRatio}
        story={{ ...story, music }}
        editable
        muted={Boolean(music)}
        onChange={setOverlays}
        onMainText={(text) => setStory((s) => ({ ...s, text }))}
        onEditOverlay={(overlay) => overlay.kind === "text" && setEditingText(overlay)}
      />

      <div className="onvm-editor__top">
        <button type="button" onClick={leave} aria-label="Retour">
          <FiChevronLeft />
        </button>
        {isText && (
          <div className="onvm-editor__fonts">
            {Object.entries(FONTS).map(([id, f]) => (
              <button key={id} type="button" className={story.font === id ? "is-on" : ""} onClick={() => setStory((s) => ({ ...s, font: id }))}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {choices.length > 1 && (
        <div className="onvm-editor__pick" role="group" aria-label="Choisir la photo ou la vidéo">
          {choices.map((m, i) => (
            <button
              key={m.url}
              type="button"
              className={story.mediaUrl === m.url ? "is-on" : ""}
              aria-label={`Média ${i + 1}`}
              onClick={() => setStory((s) => ({ ...s, type: m.kind === "video" ? "video" : "image", mediaUrl: m.url, mediaFit: undefined }))}
            >
              <img src={m.kind === "video" ? videoPoster(m.thumb || m.url, 160) : fastImage(m.thumb || m.url, 160)} alt="" />
            </button>
          ))}
        </div>
      )}

      <div className="onvm-editor__rail">
        <button type="button" onClick={() => setEditingText({})} aria-label="Ajouter du texte">Aa</button>
        {story.file && (
          <button type="button" onClick={() => setRetouch(true)} aria-label="Retoucher (rogner, entourer, couper)">✏️</button>
        )}
        <button type="button" onClick={() => setTool("stickers")} aria-label="Stickers"><FiSmile /></button>
        <button type="button" className={music ? "is-on" : ""} onClick={() => setTool("music")} aria-label="Musique"><FiMusic /></button>
        {story.type !== "text" && (
          <button
            type="button"
            className={`onvm-fit-btn ${fitModeOf(story, mediaRatio) === "fill" ? "is-on" : ""}`}
            onClick={() =>
              setStory((s) => ({ ...s, mediaFit: fitModeOf(s, mediaRatio) === "fit" ? "fill" : "fit" }))
            }
            aria-label={fitModeOf(story, mediaRatio) === "fit" ? "Remplir l’écran" : "Voir la photo entière"}
          >
            {fitModeOf(story, mediaRatio) === "fit" ? <FiMaximize /> : <FiMinimize />}
          </button>
        )}
        {music && (
          <button type="button" onClick={() => { stopMusic(); setMusic(null); setStory((s) => ({ ...s, overlays: s.overlays.filter((o) => o.kind !== "music") })); }} aria-label="Retirer la musique">
            <FiX />
          </button>
        )}
      </div>

      {isText && (
        <div className="onvm-editor__swatches">
          {Object.entries(BACKGROUNDS).map(([id, bg]) => (
            <button key={id} type="button" className={story.background === id ? "is-on" : ""} style={{ background: bg }} onClick={() => setStory((s) => ({ ...s, background: id }))} aria-label={id} />
          ))}
        </div>
      )}

      <div className="onvm-editor__bar">
        <button type="button" className="onvm-editor__aud" onClick={() => { setAudience("followers"); publish("followers"); }} disabled={busy}>
          <i><FiUsers /></i> {busy && audience === "followers" ? `Envoi… ${progress ? `${progress} %` : ""}` : "Ma story"}
        </button>
        <button type="button" className="onvm-editor__aud is-close" onClick={() => { setAudience("close"); setTool("audience"); }} disabled={busy}>
          <i><FiStar /></i> Cercle proche
        </button>
        <button type="button" className="onvm-editor__schedule" onClick={() => setScheduleOpen(true)} disabled={busy} aria-label="Programmer la story">
          ⏰
        </button>
        <button type="button" className="onvm-editor__send" onClick={() => setTool("audience")} disabled={busy} aria-label="Choisir qui peut voir">
          <FiArrowRight />
        </button>
      </div>

      {editingText && (
        <TextTool
          initial={editingText.id ? editingText : null}
          onCancel={() => setEditingText(null)}
          onDone={(value) => {
            if (editingText.id) {
              setStory((s) => ({
                ...s,
                overlays: value ? s.overlays.map((o) => (o.id === editingText.id ? { ...o, ...value } : o)) : s.overlays.filter((o) => o.id !== editingText.id),
              }));
            } else if (value) addOverlay({ kind: "text", ...value });
            setEditingText(null);
          }}
        />
      )}
      {tool === "stickers" && <StickerSheet onAdd={addOverlay} onClose={() => setTool(null)} />}
      {tool === "music" && (
        <MusicSheet
          onClose={() => setTool(null)}
          onPick={(picked) => {
            const next = { ...picked, start: 0, duration: 15 };
            setMusic(next);
            playMusic(next, { key: "story-draft" });
            setStory((s) => ({
              ...s,
              overlays: s.overlays.some((o) => o.kind === "music") ? s.overlays : [...s.overlays, { id: newId(), kind: "music", x: 50, y: 72, rotate: -3 }],
            }));
            setTool(null);
          }}
        />
      )}
      {retouch && story?.file && (
        <MediaEditor
          file={story.file}
          edits={story.edits}
          onCancel={() => setRetouch(false)}
          onDone={(result) => {
            setRetouch(false);
            if (result.edits) setStory((st) => ({ ...st, edits: result.edits }));
            else setStory((st) => {
              URL.revokeObjectURL(st.mediaUrl);
              return { ...st, file: result.file, mediaUrl: URL.createObjectURL(result.file) };
            });
          }}
        />
      )}
      {scheduleOpen && (
        <ScheduleSheet
          title="Programmer la story"
          what="ta story"
          onClose={() => setScheduleOpen(false)}
          onConfirm={async (date) => {
            setScheduleOpen(false);
            await publish(audience === "close" ? "followers" : audience, undefined, date);
          }}
        />
      )}
      {tool === "audience" && (
        <AudienceSheet initial={audience} busy={busy} progress={progress} onClose={() => setTool(null)} onSend={(choice, circleId) => { setAudience(choice); publish(choice, circleId); }} />
      )}
    </div>
  );
}

