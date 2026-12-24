// ONVM — section commentaires nouvelle génération.
// Feuille plein écran, tri Top / Récents / Amis / Créateur, réactions,
// appui long, double tap, glisser pour répondre, direct, vocaux, GIF.
import { HideButton, HidePreview } from "./Spoiler";
import { encodeSpoilers, decodeSpoilers } from "../utils/spoiler";
import { useBackClose } from "../utils/backButton";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import io from "socket.io-client";
import {
  FiX, FiSend, FiMic, FiImage, FiCornerUpLeft, FiCopy, FiFlag,
  FiTrash2, FiEye, FiPlay, FiPause, FiSearch, FiChevronDown,
} from "react-icons/fi";
import { BsPinAngleFill, BsPinAngle } from "react-icons/bs";
import "./CommentsSection.css";
import RichText from "./discover/RichText";
import Translatable from "./Translatable";
import VerifiedBadge from "./VerifiedBadge";
import { applyPick, pruneMentions, encodeMentions, displayName, MentionMirror } from "../utils/mentions";
import ExpressionTray from "./ExpressionTray";
import { isStickerUrl } from "../utils/stickers";
import { Animoji, burstEmoji } from "../utils/animoji";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const SOCKET_URL = process.env.REACT_APP_WEBSOCKET_URL || API;
const QUICK = ["❤️", "😂", "🔥", "😮", "👏", "😢", "🙏"];
const PICK = ["❤️", "😂", "🔥", "😮", "👏", "😢"];
const MORE = ["😍", "🙏", "💯", "😭", "🤣", "👀", "🥰", "😎", "🤯", "😡", "🇨🇮", "💀"];
const SORTS = [
  ["top", "🔥 Top"],
  ["recent", "Récents"],
  ["friends", "Amis"],
  ["creator", "Créateur"],
];

let sharedSocket = null;
function commentsSocket() {
  if (!sharedSocket && SOCKET_URL) {
    sharedSocket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      withCredentials: true,
    });
  }
  return sharedSocket;
}

const token = () => localStorage.getItem("token") || "";
const authHeaders = () => (token() ? { Authorization: `Bearer ${token()}` } : {});
const buzz = (ms = 12) => { try { navigator.vibrate?.(ms); } catch { /* pas de vibreur */ } };

function abs(url) {
  if (!url || typeof url !== "string") return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (/^(data|blob|javascript):/i.test(url) || url.startsWith("//")) return "";
  return `${API}/${url.replace(/^\/+/, "")}`;
}

function mediaKind(url) {
  const path = String(url || "").split(/[?#]/)[0].toLowerCase();
  if (/giphy\.com|tenor\.com|\.gif$/.test(String(url))) return "gif";
  if (/\.(mp4|webm|mov|m4v|ogv)$/.test(path)) return "video";
  if (/\.(ogg|oga|mp3|wav|m4a|aac|opus)$/.test(path) || /comment-audio/.test(path)) return "audio";
  return "image";
}

function ago(value) {
  const t = new Date(value).getTime();
  if (!t) return "";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 50) return "à l’instant";
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} j`;
  return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",")}k` : String(n || ""));

function flatten(list) {
  const out = [];
  (list || []).forEach((c) => { out.push(c); (c.replies || []).forEach((r) => out.push(r)); });
  return out;
}

// Texte avec mentions/hashtags + horodatages « 0:32 » cliquables
function CommentText({ text, publicationId, onSeek }) {
  const parts = String(text || "").split(/(\b\d{1,2}:[0-5]\d\b)/g);
  if (parts.length === 1) return <RichText as="span" text={text} />;
  return (
    <span>
      {parts.map((part, i) => (/^\d{1,2}:[0-5]\d$/.test(part) ? (
        <button
          key={i}
          type="button"
          className="cx-stamp"
          onClick={(e) => {
            e.stopPropagation();
            const [m, s] = part.split(":").map(Number);
            window.dispatchEvent(new CustomEvent("onvm:seek", { detail: { publicationId, seconds: m * 60 + s } }));
            onSeek?.();
          }}
        >
          {part}
        </button>
      ) : (
        <RichText key={i} as="span" text={part} />
      )))}
    </span>
  );
}

function VoicePlayer({ src }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const bars = useMemo(() => Array.from({ length: 22 }, (_, i) => 6 + ((i * 37) % 17)), []);
  const pct = dur ? time / dur : 0;
  return (
    <div className={`cx-voice ${playing ? "is-playing" : ""}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label={playing ? "Pause" : "Écouter"}
        onClick={() => {
          const a = ref.current;
          if (!a) return;
          if (a.paused) a.play().catch(() => {}); else a.pause();
        }}
      >
        {playing ? <FiPause /> : <FiPlay />}
      </button>
      <span className="cx-voice__bars">
        {bars.map((h, i) => (
          <i key={i} style={{ height: h, opacity: i / bars.length <= pct ? 1 : 0.35, animationDelay: `${(i % 6) * 0.1}s` }} />
        ))}
      </span>
      <b>{`${Math.floor((playing ? time : dur) / 60)}:${String(Math.floor((playing ? time : dur) % 60)).padStart(2, "0")}`}</b>
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setTime(0); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
      />
    </div>
  );
}

function Media({ url, onOpen }) {
  const src = abs(url);
  if (!src) return null;
  const kind = mediaKind(url);
  if (isStickerUrl(url)) {
    return <span className="cx-sticker" onClick={(e) => e.stopPropagation()}><img src={src} alt="Sticker" loading="lazy" /></span>;
  }
  if (kind === "audio") return <VoicePlayer src={src} />;
  if (kind === "video") {
    return <video className="cx-media" src={src} controls playsInline preload="metadata" onClick={(e) => e.stopPropagation()} />;
  }
  return (
    <button type="button" className={`cx-media ${kind === "gif" ? "is-gif" : ""}`} onClick={(e) => { e.stopPropagation(); onOpen?.(src); }}>
      <img src={src} alt="" loading="lazy" />
      {kind === "gif" && <span>GIF</span>}
    </button>
  );
}

function Avatar({ c, size = 34, onClick }) {
  return (
    <button type="button" className="cx-av" style={{ width: size, height: size }} onClick={onClick} aria-label={`Profil de ${c.username}`}>
      <span>{(c.username || "O").slice(0, 1).toUpperCase()}</span>
      {c.profilePicture && <img src={abs(c.profilePicture)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />}
    </button>
  );
}

// ✂️ Montre où se trouve le morceau dans la photo d'origine
function PieceSpot({ publication, piece, onClose }) {
  useBackClose(() => onClose?.());
  const media = (Array.isArray(publication?.media) ? publication.media : []).filter((m) => m?.url);
  const item = media[piece?.i || 0] || media[0];
  if (!item) return null;
  return (
    <div className="cx-viewer cx-spot" onClick={onClose}>
      <div className="cx-spot__wrap">
        <img src={abs(item.url)} alt="" />
        <span className="cx-spot__box" style={{ left: `${piece.x * 100}%`, top: `${piece.y * 100}%`, width: `${piece.w * 100}%`, height: `${piece.h * 100}%` }} />
      </div>
      <p>✂️ Le morceau vient d’ici</p>
    </div>
  );
}

function Comment({ c, reply, publicationId, flash, onLike, onReply, onHold, onProfile, onOpenMedia, onReactors, onOpenPiece }) {
  const [burst, setBurst] = useState(0);
  const [dx, setDx] = useState(0);
  const touch = useRef(null);
  const holdTimer = useRef(null);
  const lastTap = useRef(0);
  const reactions = Object.entries(c.reactions || {}).sort((a, b) => b[1] - a[1]);
  const reactTotal = reactions.reduce((a, [, n]) => a + n, 0);

  const startHold = () => {
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      touch.current = null;
      buzz(18);
      onHold(c);
    }, 450);
  };
  const endHold = () => clearTimeout(holdTimer.current);

  return (
    <article
      className={`cx-c ${reply ? "is-reply" : ""} ${c.sending ? "is-sending" : ""} ${flash ? "is-new" : ""}`}
      style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
      onContextMenu={(e) => { e.preventDefault(); onHold(c); }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = { x: t.clientX, y: t.clientY, swiping: false };
        startHold();
      }}
      onTouchMove={(e) => {
        const s = touch.current;
        if (!s) return;
        const t = e.touches[0];
        const mx = t.clientX - s.x;
        const my = t.clientY - s.y;
        if (Math.abs(mx) > 8 || Math.abs(my) > 8) endHold();
        if (!s.swiping && mx > 12 && Math.abs(mx) > Math.abs(my) * 1.4) s.swiping = true;
        if (s.swiping) {
          const v = Math.min(90, Math.max(0, mx * 0.6));
          if (v >= 60 && dx < 60) buzz(10);
          setDx(v);
        }
      }}
      onTouchEnd={() => {
        endHold();
        if (dx >= 60) onReply(c);
        setDx(0);
        touch.current = null;
      }}
      onTouchCancel={() => { endHold(); setDx(0); }}
      onClick={() => {
        const now = Date.now();
        if (now - lastTap.current < 280) {
          lastTap.current = 0;
          if (!c.likedByMe) onLike(c);
          setBurst((b) => b + 1);
          buzz(10);
        } else lastTap.current = now;
      }}
    >
      <span className="cx-swipe" style={{ opacity: Math.min(1, dx / 60) }}><FiCornerUpLeft /></span>
      <Avatar c={c} size={reply ? 28 : 34} onClick={(e) => { e.stopPropagation(); onProfile(c.userId); }} />
      <div className="cx-c__body">
        {c.pinned && <div className="cx-pin"><BsPinAngleFill /> Épinglé par l’auteur</div>}
        <div className="cx-c__meta">
          <strong>{c.username}</strong>
          <VerifiedBadge userId={c.userId} size={13} />
          {c.isAuthor && <span className="cx-tag is-author">Auteur</span>}
          {!c.isAuthor && c.isTopFan && <span className="cx-tag is-fan">⭐ Top fan</span>}
          <time>{c.sending ? "envoi…" : ago(c.created_at)}</time>
        </div>
        {c.comment && (
          <div className="cx-c__text">
            <Translatable text={c.comment} compact>
              <CommentText text={c.comment} publicationId={publicationId} />
            </Translatable>
          </div>
        )}
        {c.media && <Media url={c.media} onOpen={onOpenMedia} />}
        {c.media && c.piece && onOpenPiece && (
          <button type="button" className="cx-piece-chip" onClick={(e) => { e.stopPropagation(); onOpenPiece(c.piece); }}>✂️ Voir dans la photo</button>
        )}
        <div className="cx-c__actions">
          <button type="button" onClick={(e) => { e.stopPropagation(); onReply(c); }}>Répondre</button>
          {reactTotal > 0 && (
            <button type="button" className={`cx-rx ${c.myReaction ? "is-mine" : ""}`} onClick={(e) => { e.stopPropagation(); onReactors(c); }}>
              {reactions.slice(0, 3).map(([emo]) => <Animoji key={emo} e={emo} size={16} />)}
              <b>{fmt(reactTotal)}</b>
            </button>
          )}
          {c.authorLiked && <span className="cx-loved">♥ aimé par l’auteur</span>}
        </div>
      </div>
      <button
        type="button"
        className={`cx-heart ${c.likedByMe ? "is-on" : ""}`}
        aria-label={c.likedByMe ? "Je n’aime plus" : "J’aime"}
        onClick={(e) => { e.stopPropagation(); onLike(c); if (!c.likedByMe) { setBurst((b) => b + 1); buzz(8); } }}
      >
        <span key={c.likedByMe ? `on${burst}` : "off"} className="cx-heart__icon">{c.likedByMe ? "♥" : "♡"}</span>
        <small>{fmt(c.likeCount)}</small>
      </button>
      {burst > 0 && (
        <span key={burst} className="cx-burst" aria-hidden="true">
          <b>♥</b><i />
        </span>
      )}
    </article>
  );
}

export default function CommentsSection({ publication, user, onClose, onUpdated, prefill }) {
  useBackClose(() => onClose?.());
  const navigate = useNavigate();
  const pubId = publication?.id;
  const me = Number(user?.id) || null;

  const [sort, setSort] = useState("top");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [typing, setTyping] = useState([]);
  const [viewers, setViewers] = useState(0);
  const [fresh, setFresh] = useState(0);
  const [flashIds, setFlashIds] = useState(() => new Set());
  const [holdOn, setHoldOn] = useState(null);
  const [moreEmoji, setMoreEmoji] = useState(false);
  const [reactorsOf, setReactorsOf] = useState(null);
  const [viewer, setViewer] = useState("");
  const [toast, setToast] = useState("");

  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [gif, setGif] = useState(null);
  // ✂️ Réponse préparée avec un morceau de la photo
  const [piece, setPiece] = useState(null);
  const [pieceView, setPieceView] = useState(null);
  useEffect(() => {
    if (!prefill) return;
    if (prefill.file) setFile(prefill.file);
    if (prefill.gif) setGif(prefill.gif);
    setPiece(prefill.piece ? { ...prefill.piece, source: prefill.source } : null);
    window.setTimeout(() => inputRef.current?.focus(), 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifQ, setGifQ] = useState("");
  const [gifs, setGifs] = useState([]);
  const [mentions, setMentions] = useState([]);
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  useBackClose(() => setHoldOn(null), Boolean(holdOn));
  useBackClose(() => setReactorsOf(null), Boolean(reactorsOf));
  useBackClose(() => setViewer(""), Boolean(viewer));
  const [voice, setVoice] = useState(null);
  const [sending, setSending] = useState(false);
  const [kb, setKb] = useState(0);
  const [drag, setDrag] = useState(0);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const recTimer = useRef(null);
  const typingSent = useRef(0);
  const reloadTimer = useRef(null);
  const knownIds = useRef(new Set());
  const lastTotal = useRef(null);
  const dragStart = useRef(null);
  const updatedRef = useRef(onUpdated);
  updatedRef.current = onUpdated;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  }, []);

  // --- Chargement -------------------------------------------------------
  const load = useCallback(async (mode = sort, { live = false } = {}) => {
    if (!pubId) return;
    try {
      const params = new URLSearchParams({ sort: mode });
      if (me) params.set("userId", me);
      const res = await fetch(`${API}/api/comments-plus/${pubId}?${params}`, { headers: authHeaders() });
      if (!res.ok) throw new Error();
      const next = await res.json();
      const all = flatten(next.comments);
      if (live) {
        const added = all.filter((c) => !knownIds.current.has(String(c.id)) && c.userId !== me);
        if (added.length) {
          setFlashIds(new Set(added.map((c) => String(c.id))));
          setTimeout(() => setFlashIds(new Set()), 1600);
          const list = listRef.current;
          if (list && list.scrollTop > 120 && mode !== "recent") setFresh((n) => n + added.length);
        }
      }
      knownIds.current = new Set(all.map((c) => String(c.id)));
      setData(next);
      setViewers(next.viewers || 0);
      setError("");
      if (lastTotal.current !== next.total) {
        lastTotal.current = next.total;
        updatedRef.current?.(all);
      }
    } catch {
      setError("Impossible de charger les commentaires.");
      setData((d) => d || { comments: [], total: 0 });
    }
  }, [pubId, me, sort]);

  useEffect(() => { load(sort); }, [sort]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    requestAnimationFrame(() => setOpen(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // --- Direct -------------------------------------------------------------
  useEffect(() => {
    const socket = commentsSocket();
    if (!socket || !pubId) return undefined;
    const join = () => socket.emit("comments:join", { publicationId: pubId });
    const mine = (p) => Number(p?.publicationId) === Number(pubId);
    const refresh = (p) => {
      if (!mine(p)) return;
      clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => load(undefined, { live: true }), 250);
    };
    const onTyping = (p) => {
      if (!mine(p) || Number(p.userId) === me) return;
      setTyping((list) => [...list.filter((t) => t.username !== p.username), { username: p.username, at: Date.now() }]);
    };
    const onViewers = (p) => { if (mine(p)) setViewers(p.count || 0); };
    if (socket.connected) join();
    socket.on("connect", join);
    socket.on("comments:new", refresh);
    socket.on("comments:update", refresh);
    socket.on("comments:typing", onTyping);
    socket.on("comments:viewers", onViewers);
    if (!socket.connected && !socket.active) socket.connect();
    const sweep = setInterval(() => setTyping((list) => list.filter((t) => Date.now() - t.at < 4000)), 1000);
    return () => {
      socket.emit("comments:leave", { publicationId: pubId });
      socket.off("connect", join);
      socket.off("comments:new", refresh);
      socket.off("comments:update", refresh);
      socket.off("comments:typing", onTyping);
      socket.off("comments:viewers", onViewers);
      clearInterval(sweep);
      clearTimeout(reloadTimer.current);
    };
  }, [pubId, me, load]);

  // --- Clavier : la barre reste collée au clavier -----------------------
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => { vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); };
  }, []);

  // --- Aperçu de la pièce jointe -----------------------------------------
  useEffect(() => {
    const blob = voice || file;
    if (!blob) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, voice]);

  // --- Mentions « @ » -----------------------------------------------------
  useEffect(() => {
    const m = /(^|\s)@([\w.]{0,30})$/.exec(text);
    if (!m) { setMentions([]); return undefined; }
    const q = m[2];
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q });
        if (me) params.set("userId", me);
        const res = await fetch(`${API}/api/comments-plus/mention/search?${params}`, { headers: authHeaders() });
        const list = res.ok ? await res.json() : [];
        setMentions(Array.isArray(list) ? list.filter((u) => Number(u.id) !== me).slice(0, 5) : []);
      } catch { setMentions([]); }
    }, 180);
    return () => clearTimeout(timer);
  }, [text, me]);

  // --- GIF ----------------------------------------------------------------
  useEffect(() => {
    if (!gifOpen) return undefined;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API}/api/comments-plus/gif/search?q=${encodeURIComponent(gifQ)}`);
        setGifs(res.ok ? await res.json() : []);
      } catch { setGifs([]); }
    }, 250);
    return () => clearTimeout(timer);
  }, [gifOpen, gifQ]);

  // --- Actions -------------------------------------------------------------
  const patch = (id, fn) => setData((d) => {
    if (!d) return d;
    const walk = (list) => list.map((c) => (String(c.id) === String(id)
      ? fn(c)
      : { ...c, replies: c.replies ? walk(c.replies) : c.replies }));
    return { ...d, comments: walk(d.comments) };
  });

  const needLogin = () => { if (!me) { showToast("Connecte-toi pour participer."); return true; } return false; };

  const like = async (c) => {
    if (needLogin() || c.legacy || c.sending) return;
    const liked = !c.likedByMe;
    patch(c.id, (x) => ({
      ...x,
      likedByMe: liked,
      likeCount: Math.max(0, x.likeCount + (liked ? 1 : -1)),
      authorLiked: me === data?.authorId && x.userId !== me ? liked : x.authorLiked,
    }));
    try {
      const res = await fetch(`${API}/api/comments-plus/c/${c.id}/like`, {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ userId: me }),
      });
      const out = await res.json();
      if (res.ok) patch(c.id, (x) => ({ ...x, likedByMe: out.liked, likeCount: out.likeCount }));
    } catch { /* l’état optimiste reste */ }
  };

  const react = async (c, emoji) => {
    setHoldOn(null);
    setMoreEmoji(false);
    if (needLogin() || c.legacy) return;
    buzz(10);
    const removing = c.myReaction === emoji;
    patch(c.id, (x) => {
      const r = { ...(x.reactions || {}) };
      if (x.myReaction) r[x.myReaction] = Math.max(0, (r[x.myReaction] || 1) - 1);
      if (!removing) r[emoji] = (r[emoji] || 0) + 1;
      Object.keys(r).forEach((k) => { if (!r[k]) delete r[k]; });
      return { ...x, reactions: r, myReaction: removing ? null : emoji };
    });
    try {
      const res = await fetch(`${API}/api/comments-plus/c/${c.id}/react`, {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ userId: me, emoji }),
      });
      const out = await res.json();
      if (res.ok) patch(c.id, (x) => ({ ...x, reactions: out.reactions, myReaction: out.myReaction }));
    } catch { /* rien */ }
  };

  const pin = async (c) => {
    setHoldOn(null);
    try {
      const res = await fetch(`${API}/api/comments-plus/c/${c.id}/pin`, {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ userId: me }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      showToast(out.pinned ? "Commentaire épinglé 📌" : "Commentaire désépinglé");
      load();
    } catch (e) { showToast(e.message || "Action impossible."); }
  };

  const remove = async (c) => {
    setHoldOn(null);
    if (!window.confirm("Supprimer ce commentaire ?")) return;
    try {
      const res = await fetch(`${API}/api/comments-plus/c/${c.id}`, {
        method: "DELETE", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify({ userId: me }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast("Commentaire supprimé");
      load();
    } catch (e) { showToast(e.message || "Suppression impossible."); }
  };

  const report = async (c) => {
    setHoldOn(null);
    try {
      await fetch(`${API}/api/safety-reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ target: `commentaire #${c.id} de @${c.username}`, description: decodeSpoilers(c.comment).slice(0, 500) }),
      });
    } catch { /* on remercie quand même */ }
    showToast("Merci, l’équipe ONVM va vérifier.");
  };

  const openReactors = async (c) => {
    setHoldOn(null);
    setReactorsOf({ c, list: null });
    try {
      const res = await fetch(`${API}/api/comments-plus/c/${c.id}/reactors`);
      const list = res.ok ? await res.json() : [];
      setReactorsOf({ c, list });
    } catch { setReactorsOf({ c, list: [] }); }
  };

  const startReply = (c) => {
    if (c.legacy) return;
    setHoldOn(null);
    const root = c.parentId ? flatten(data?.comments).find((x) => String(x.id) === String(c.parentId)) || c : c;
    setReplyTo({ id: root.id, username: c.username });
    if (c.parentId && c.username) {
      const label = displayName(c.username);
      if (!text.includes(label)) {
        setText((t) => `${label} ${t}`);
        setPicked((list) => [...list, { label, username: c.username }]);
      }
    }
    setExpanded((e) => ({ ...e, [root.id]: true }));
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const onType = (value) => {
    setText(value);
    const now = Date.now();
    if (value && now - typingSent.current > 2500 && user?.username) {
      typingSent.current = now;
      commentsSocket()?.emit("comments:typing", { publicationId: pubId, username: user.username, userId: me });
    }
  };

  const [picked, setPicked] = useState([]);
  const pickMention = (u) => {
    const el = inputRef.current;
    const out = applyPick(text, el?.selectionStart ?? text.length, u.username);
    setText(out.text);
    setPicked((list) => [...list, out.mention]);
    setMentions([]);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(out.caret, out.caret);
    });
  };
  const liveMentions = pruneMentions(text, picked);

  const startRec = async () => {
    if (needLogin()) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { showToast("Micro indisponible sur cet appareil."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(recTimer.current);
        setRecording(false);
        if (chunks.length) { setFile(null); setGif(null); setVoice(new Blob(chunks, { type: rec.mimeType || chunks[0].type })); }
      };
      recRef.current = rec;
      rec.start();
      buzz(15);
      setRecSecs(0);
      setRecording(true);
      const t0 = Date.now();
      recTimer.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000);
        setRecSecs(s);
        if (s >= 120) rec.state === "recording" && rec.stop();
      }, 500);
    } catch { showToast("Autorise le micro pour envoyer un vocal."); }
  };
  const stopRec = () => { if (recRef.current?.state === "recording") recRef.current.stop(); };
  const cancelRec = () => {
    const rec = recRef.current;
    if (rec?.state === "recording") { rec.onstop = null; rec.stop(); rec.stream?.getTracks().forEach((t) => t.stop()); }
    clearInterval(recTimer.current);
    setRecording(false);
  };

  useEffect(() => () => { clearInterval(recTimer.current); recRef.current?.stream?.getTracks().forEach((t) => t.stop()); }, []);

  const canSend = !!(text.trim() || file || voice || gif);

  const send = async () => {
    if (needLogin() || sending || !canSend) return;
    const body = encodeSpoilers(encodeMentions(text, picked).trim());
    const temp = {
      id: `tmp${Date.now()}`, sending: true, userId: me, username: user.username || "Moi",
      profilePicture: user.profilePicture, comment: body, media: gif?.url || preview || null,
      created_at: new Date().toISOString(), parentId: replyTo?.id || null, reactions: {}, likeCount: 0, replies: [],
    };
    setData((d) => {
      if (!d) return d;
      if (replyTo) {
        return { ...d, comments: d.comments.map((c) => (String(c.id) === String(replyTo.id) ? { ...c, replies: [...(c.replies || []), temp] } : c)) };
      }
      return { ...d, comments: [temp, ...d.comments] };
    });
    if (!replyTo) listRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setSending(true);
    const form = new FormData();
    form.append("userId", me);
    if (body) form.append("comment", body);
    if (replyTo) form.append("parentId", replyTo.id);
    if (gif) form.append("gifUrl", gif.url);
    if (piece && (gif || file)) {
      const { source, ...pos } = piece;
      form.append("piece", JSON.stringify(pos));
    }
    if (file) form.append("media", file);
    if (voice) {
      const ext = voice.type.includes("mp4") ? "m4a" : voice.type.includes("ogg") ? "ogg" : "webm";
      form.append("audio", voice, `comment-audio.${ext}`);
    }
    const keep = { text, replyTo, file, voice, gif };
    const keepPicked = picked;
    setText(""); setFile(null); setVoice(null); setGif(null); setReplyTo(null); setMentions([]); setPicked([]); setPiece(null);
    try {
      const res = await fetch(`${API}/api/publications/${pubId}/comment`, { method: "POST", headers: authHeaders(), body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message);
      buzz(10);
      await load();
    } catch (e) {
      setText(keep.text); setPicked(keepPicked); setReplyTo(keep.replyTo); setFile(keep.file); setVoice(keep.voice); setGif(keep.gif);
      setData((d) => d && { ...d, comments: d.comments.filter((c) => c.id !== temp.id).map((c) => ({ ...c, replies: (c.replies || []).filter((r) => r.id !== temp.id) })) });
      showToast(e.message || "Envoi impossible, réessaie.");
    } finally {
      setSending(false);
    }
  };

  const close = () => {
    if (recording) cancelRec();
    setOpen(false);
    setTimeout(() => onClose?.(), 220);
  };

  const isAuthorViewer = me && data && me === Number(data.authorId);
  const comments = data?.comments || [];
  const typingLabel = typing.length === 1
    ? `${typing[0].username} écrit…`
    : typing.length > 1 ? `${typing[0].username} et ${typing.length - 1} autre${typing.length > 2 ? "s" : ""} écrivent…` : "";

  const sheet = (
    <div className={`cx-root ${open ? "is-open" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section
        className="cx-sheet"
        role="dialog"
        aria-label="Commentaires"
        style={{ "--cx-kb": `${kb}px`, transform: drag ? `translateY(${drag}px)` : undefined }}
      >
        <header
          className="cx-head"
          onTouchStart={(e) => { dragStart.current = e.touches[0].clientY; }}
          onTouchMove={(e) => { if (dragStart.current != null) setDrag(Math.max(0, e.touches[0].clientY - dragStart.current)); }}
          onTouchEnd={() => { if (drag > 110) close(); setDrag(0); dragStart.current = null; }}
        >
          <span className="cx-grip" />
          <div className="cx-head__row">
            <h3>{data ? `${fmt(data.total) || 0} commentaire${data.total > 1 ? "s" : ""}` : "Commentaires"}</h3>
            {viewers > 1 && <span className="cx-live"><i />{viewers} personnes ici</span>}
            <button type="button" className="cx-x" onClick={close} aria-label="Fermer"><FiX /></button>
          </div>
          <div className="cx-tabs" role="tablist">
            {SORTS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={sort === id} className={sort === id ? "is-on" : ""} onClick={() => setSort(id)}>
                {label}
              </button>
            ))}
          </div>
        </header>

        <div
          className="cx-list"
          ref={listRef}
          onScroll={(e) => { if (e.currentTarget.scrollTop < 60 && fresh) setFresh(0); }}
        >
          {!data && Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="cx-skel"><i /><div><b /><b /></div></div>
          ))}
          {data && !comments.length && (
            <div className="cx-empty">
              <span>💬</span>
              <b>{sort === "friends" ? "Aucun de tes amis n’a commenté" : sort === "creator" ? "Le créateur n’a pas encore réagi" : "Sois le premier à commenter"}</b>
              <small>{error || "Un avis, une blague, une réaction ? Lance la conversation."}</small>
            </div>
          )}
          {comments.map((c) => {
            const replies = c.replies || [];
            const show = expanded[c.id];
            const common = {
              publicationId: pubId, onLike: like, onReply: startReply, onHold: setHoldOn,
              onProfile: (id) => { close(); navigate(`/profile/${id}`); }, onOpenMedia: setViewer, onReactors: openReactors, onOpenPiece: (pc) => setPieceView(typeof pc === "string" ? JSON.parse(pc) : pc),
            };
            return (
              <div key={c.id} className="cx-thread">
                <Comment c={c} flash={flashIds.has(String(c.id))} {...common} />
                {replies.length > 0 && (
                  <>
                    {show && replies.map((r) => <Comment key={r.id} c={r} reply flash={flashIds.has(String(r.id))} {...common} />)}
                    <button type="button" className="cx-more" onClick={() => setExpanded((e) => ({ ...e, [c.id]: !show }))}>
                      {!show && (
                        <span className="cx-stack">
                          {replies.slice(0, 3).map((r) => (
                            <i key={r.id}>{r.profilePicture ? <img src={abs(r.profilePicture)} alt="" /> : (r.username || "O")[0]}</i>
                          ))}
                        </span>
                      )}
                      {show ? "Masquer les réponses" : `Voir ${replies.length} réponse${replies.length > 1 ? "s" : ""}`}
                      <FiChevronDown className={show ? "is-up" : ""} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
          <div className="cx-pad" />
        </div>

        {fresh > 0 && (
          <button type="button" className="cx-fresh" onClick={() => { setFresh(0); listRef.current?.scrollTo({ top: 0, behavior: "smooth" }); }}>
            {fresh} nouveau{fresh > 1 ? "x" : ""} ↑
          </button>
        )}

        <footer className="cx-comp">
          {typingLabel && <div className="cx-typing"><span><i /><i /><i /></span>{typingLabel}</div>}
          {mentions.length > 0 && (
            <div className="cx-mentions">
              {mentions.map((u) => (
                <button key={u.id} type="button" onClick={() => pickMention(u)}>
                  <Avatar c={u} size={26} />
                  <b>{u.username}</b>
                  {u.followed && <small>abonnement</small>}
                </button>
              ))}
            </div>
          )}
          {replyTo && (
            <div className="cx-replying">
              <FiCornerUpLeft /> Réponse à <b>@{replyTo.username}</b>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Annuler la réponse"><FiX /></button>
            </div>
          )}
          {(preview || gif) && (
            <div className="cx-attach">
              {voice ? <VoicePlayer src={preview} /> : gif ? <img src={gif.preview || gif.url} alt="" />
                : file?.type.startsWith("video/") ? <video src={preview} muted playsInline /> : <img src={preview} alt="" />}
              <button type="button" onClick={() => { setFile(null); setVoice(null); setGif(null); setPiece(null); }} aria-label="Retirer"><FiX /></button>
              {piece && <span className="cx-piece-src">✂️ Morceau de la photo de {piece.source}</span>}
            </div>
          )}
          {gifOpen && (
            <ExpressionTray
              initialTab={gifOpen === "stickers" ? "stickers" : "gif"}
              showEmojis={false}
              onClose={() => setGifOpen(false)}
              onGif={(g) => { setGif(g); setFile(null); setVoice(null); setGifOpen(false); }}
              onSticker={(st) => {
                if (st.emoji) { onType(`${text}${st.emoji}`); return; }
                setGif({ id: st.url, url: st.url, preview: st.url, sticker: true });
                setFile(null); setVoice(null); setGifOpen(false);
              }}
            />
          )}
          {!recording && (
            <div className="cx-quick">
              {QUICK.map((e) => (
                <button key={e} type="button" onClick={() => { onType(`${text}${e}`); buzz(6); }}>{e}</button>
              ))}
            </div>
          )}
          {recording ? (
            <div className="cx-rec">
              <button type="button" className="cx-rec__x" onClick={cancelRec} aria-label="Annuler"><FiTrash2 /></button>
              <span className="cx-rec__dot" />
              <b>{`${Math.floor(recSecs / 60)}:${String(recSecs % 60).padStart(2, "0")}`}</b>
              <span className="cx-rec__wave">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.07}s` }} />)}</span>
              <button type="button" className="cx-send is-ready" onClick={stopRec} aria-label="Terminer"><FiSend /></button>
            </div>
          ) : (
            <>
            <HidePreview value={text} />
            <div className="cx-inp">
              <Avatar c={user || {}} size={32} />
              <div className="cx-field onvm-mention-field">
                {liveMentions.length > 0 && <MentionMirror text={text} mentions={liveMentions} inputRef={inputRef} />}
                <textarea
                  ref={inputRef}
                  className={liveMentions.length ? "has-mentions" : ""}
                  rows={1}
                  maxLength={2000}
                  value={text}
                  placeholder={replyTo ? `Répondre à @${replyTo.username}…` : "Ajoute un commentaire…"}
                  onChange={(e) => {
                    onType(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(110, e.target.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(); } }}
                />
                {text.trim() && <HideButton className="cx-ico" value={text} getInput={() => inputRef.current} onChange={setText} />}
                <button type="button" className={`cx-ico cx-stk ${gifOpen === "stickers" ? "is-on" : ""}`} aria-label="Stickers" onClick={() => setGifOpen((v) => (v === "stickers" ? false : "stickers"))}>🏷️</button>
                {data?.gif && (
                  <button type="button" className={`cx-gifbtn ${gifOpen === "gif" ? "is-on" : ""}`} onClick={() => setGifOpen((v) => (v === "gif" ? false : "gif"))}>GIF</button>
                )}
                <label className="cx-ico" aria-label="Photo ou vidéo">
                  <FiImage />
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      if (f.size > 200 * 1024 * 1024) { showToast("Fichier trop lourd (200 Mo max)."); return; }
                      setFile(f); setVoice(null); setGif(null);
                    }}
                  />
                </label>
              </div>
              {canSend ? (
                <button key="send" type="button" className="cx-send is-ready" onClick={send} disabled={sending} aria-label="Envoyer"><FiSend /></button>
              ) : (
                <button key="mic" type="button" className="cx-send is-mic" onClick={startRec} aria-label="Commentaire vocal"><FiMic /></button>
              )}
            </div>
            </>
          )}
        </footer>

        {holdOn && (
          <div className="cx-hold" onClick={() => { setHoldOn(null); setMoreEmoji(false); }}>
            <div className="cx-hold__box" onClick={(e) => e.stopPropagation()}>
              <div className="cx-hold__rx">
                {(moreEmoji ? MORE : PICK).map((e, i) => (
                  <button key={e} type="button" style={{ animationDelay: `${i * 0.03}s` }} className={holdOn.myReaction === e ? "is-mine" : ""} onClick={() => { if (holdOn.myReaction !== e) burstEmoji(e); react(holdOn, e); }}><Animoji e={e} size={30} /></button>
                ))}
                {!moreEmoji && <button type="button" className="cx-hold__plus" onClick={() => setMoreEmoji(true)}>＋</button>}
              </div>
              <div className="cx-hold__card">
                <Avatar c={holdOn} size={30} />
                <div>
                  <b>{holdOn.username}</b>
                  <p>{holdOn.comment || (holdOn.media ? "📎 Pièce jointe" : "")}</p>
                </div>
              </div>
              <div className="cx-hold__menu">
                {!holdOn.legacy && <button type="button" onClick={() => startReply(holdOn)}><span>Répondre</span><FiCornerUpLeft /></button>}
                {holdOn.comment && (
                  <button type="button" onClick={() => { navigator.clipboard?.writeText(holdOn.comment).catch(() => {}); setHoldOn(null); showToast("Copié"); }}>
                    <span>Copier</span><FiCopy />
                  </button>
                )}
                {isAuthorViewer && !holdOn.parentId && !holdOn.legacy && (
                  <button type="button" onClick={() => pin(holdOn)}>
                    <span>{holdOn.pinned ? "Désépingler" : "Épingler"}</span>{holdOn.pinned ? <BsPinAngle /> : <BsPinAngleFill />}
                  </button>
                )}
                {!holdOn.legacy && <button type="button" onClick={() => openReactors(holdOn)}><span>Voir qui a réagi</span><FiEye /></button>}
                {(holdOn.userId === me || isAuthorViewer) && !holdOn.legacy && (
                  <button type="button" className="is-red" onClick={() => remove(holdOn)}><span>Supprimer</span><FiTrash2 /></button>
                )}
                {holdOn.userId !== me && <button type="button" className="is-red" onClick={() => report(holdOn)}><span>Signaler</span><FiFlag /></button>}
              </div>
            </div>
          </div>
        )}

        {reactorsOf && (
          <div className="cx-hold" onClick={() => setReactorsOf(null)}>
            <div className="cx-who" onClick={(e) => e.stopPropagation()}>
              <span className="cx-grip" />
              <h4>Réactions</h4>
              {!reactorsOf.list && <small>Chargement…</small>}
              {reactorsOf.list && !reactorsOf.list.length && <small>Personne pour l’instant.</small>}
              {(reactorsOf.list || []).map((u, i) => (
                <button key={`${u.id}-${i}`} type="button" onClick={() => { close(); navigate(`/profile/${u.id}`); }}>
                  <Avatar c={u} size={36} />
                  <b>{u.username}</b>
                  <span>{u.emoji === "♥" ? <em>♥</em> : u.emoji}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {pieceView && <PieceSpot publication={publication} piece={pieceView} onClose={() => setPieceView(null)} />}

        {viewer && (
          <div className="cx-viewer" onClick={() => setViewer("")}>
            <img src={viewer} alt="" />
          </div>
        )}

        {toast && <div className="cx-toast">{toast}</div>}
      </section>
    </div>
  );

  return createPortal(sheet, document.body);
}
