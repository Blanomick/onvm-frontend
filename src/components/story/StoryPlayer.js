import { useBackClose } from "../../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { FiX, FiSend, FiEye, FiTrash2, FiStar, FiBookmark, FiHeart, FiMic, FiMessageCircle } from "react-icons/fi";
import { StoryInsights, HighlightSheet } from "./StoryInsights";
import StoryCanvas from "./StoryCanvas";
import { playMusic, stopMusic } from "../moment/music";
import { sendToOnvmFriend } from "../../utils/share";
import { showToast } from "../../utils/toast";
import { usePresence } from "../../utils/presence";
import { guessLang } from "../Translatable";
import { getLang } from "../../utils/nouchi";
import "../moment/MomentViewer.css";
import "./Story.css";
import VerifiedBadge from "../VerifiedBadge";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const EMOJIS = ["😂", "😍", "🔥", "👏", "😎", "❤️", "🤣", "😮", "💯", "🇨🇮", "😭", "🙏"];
const HEART_PICK = ["❤️", "😂", "😍", "🔥", "😮", "😭", "👏", "💯"];
const trCache = new Map();

function authHeaders(json = true) {
  const token = localStorage.getItem("token");
  return { ...(json ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

async function openConversation(fromId, toId) {
  const r = await fetch(`${API}/api/conversations/create`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ sender_id: fromId, receiver_id: toId }),
  });
  const convo = await r.json().catch(() => null);
  if (!r.ok || !convo?.id) throw new Error(convo?.error || "Discussion impossible à ouvrir.");
  return convo.id;
}

async function translateText(text, to) {
  const key = `${to}:${text}`;
  if (trCache.has(key)) return trCache.get(key);
  const r = await fetch(`${API}/api/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, to }) });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data?.text) throw new Error("traduction");
  trCache.set(key, data.text);
  return data.text;
}
export const SEEN_KEY = "onvm_seen_stories";

export function seenStories() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]").map(String));
  } catch {
    return new Set();
  }
}

function markSeen(id) {
  const set = seenStories();
  set.add(String(id));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...set].slice(-400)));
}

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

function ago(value) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 60 ? `il y a ${minutes} min` : `il y a ${Math.round(minutes / 60)} h`;
}

function parse(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// Stories en plein écran : groupes par personne, progression, musique, réponse
export default function StoryPlayer({ groups, startGroup = 0, currentUser, onClose, onDeleted, highlight }) {
  useBackClose(() => onClose?.());
  const [g, setG] = useState(startGroup);
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [videoLength, setVideoLength] = useState(0);
  const [reply, setReply] = useState("");
  const [views, setViews] = useState(null);
  const [results, setResults] = useState(null);
  const [sheet, setSheet] = useState(null); // 'insights' | 'highlight'
  const holdRef = useRef(null);
  const navigate = useNavigate();
  const [tray, setTray] = useState(false);
  const [drag, setDrag] = useState(null); // { emoji, x, y }
  const dragRef = useRef(null);
  const [stuck, setStuck] = useState([]); // emojis collés (spectateur : les miens ; auteur : tous)
  const [hearts, setHearts] = useState([]);
  // Cœurs : le bouton reste rouge ; tapoter vite plusieurs fois = plusieurs cœurs
  const [liked, setLiked] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("onvm_story_liked") || "[]"));
    } catch {
      return new Set();
    }
  });
  const heartBatch = useRef({ points: [], timer: null, story: null, group: null });
  const burstRef = useRef(0);
  const flushRef = useRef(null);
  // En quittant les stories, les cœurs en attente partent quand même
  useEffect(() => () => flushRef.current?.(), []);
  const [rec, setRec] = useState(null); // { seconds, cancel, levels }
  const recRef = useRef(null);
  const tapRef = useRef({ timer: null, last: 0, sx: 0, sy: 0 });
  const replyRef = useRef(null);
  const [tr, setTr] = useState({ map: {}, original: false });
  const [pick, setPick] = useState(null); // { hover } : choix d'emoji en maintenant le ❤️
  const pickRef = useRef(null);
  const group = groups[g];
  const raw = group?.stories[i];
  const story = raw ? { ...raw, overlays: parse(raw.overlays) || [], music: parse(raw.music) } : null;
  const mine = Number(group?.userId) === Number(currentUser?.id);
  const presence = usePresence(!mine && group?.userId ? group.userId : null);
  const total = story?.type === "video" ? videoLength || 15000 : story?.music ? 15000 : 6000;

  const next = useCallback(() => {
    if (i < group.stories.length - 1) setI((v) => v + 1);
    else if (g < groups.length - 1) {
      setG((v) => v + 1);
      setI(0);
    } else onClose();
  }, [i, g, group, groups.length, onClose]);

  const prev = () => {
    if (i > 0) setI((v) => v - 1);
    else if (g > 0) {
      setG((v) => v - 1);
      setI(0);
    }
  };

  useEffect(() => {
    if (!story) return;
    setElapsed(0);
    setVideoLength(0);
    setViews(null);
    markSeen(story.id);
    if (story.music) playMusic(story.music, { key: `story-${story.id}` });
    else stopMusic();
    setResults(null);
    setStuck([]);
    setTray(false);
    setTr({ map: {}, original: false });
    // Textes de la story dans la langue de celui qui regarde
    const target = getLang() === "nouchi" ? "fr" : getLang();
    const texts = [
      story.type === "text" ? story.text : null,
      ...(story.overlays || []).filter((o) => ["text", "sticker", "question", "poll", "slider"].includes(o.kind)).map((o) => o.text),
    ].filter((t) => t && guessLang(t) && guessLang(t) !== target);
    if (texts.length && !mine) {
      Promise.all(texts.map((t) => translateText(t, target).then((v) => [t, v]).catch(() => null))).then((pairs) => {
        const map = Object.fromEntries(pairs.filter(Boolean));
        if (Object.keys(map).length) setTr({ map, original: false });
      });
    }
    const token = localStorage.getItem("token");
    const auth = { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    if (!mine && currentUser?.id && !highlight) {
      fetch(`${API}/api/stories/${story.id}/seen`, { method: "POST", headers: auth, body: JSON.stringify({ userId: currentUser.id }) }).catch(() => undefined);
    }
    if (mine) {
      fetch(`${API}/api/stories/${story.id}/insights`, { headers: auth })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          setViews(data);
          setStuck(data?.stuck || []);
        })
        .catch(() => setViews(null));
    }
    if ((story.overlays || []).some((o) => ["question", "poll", "slider"].includes(o.kind))) {
      fetch(`${API}/api/stories/${story.id}/answers?viewer=${currentUser?.id || ""}`, { headers: auth })
        .then((r) => (r.ok ? r.json() : null))
        .then(setResults)
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);

  useEffect(() => () => stopMusic(), []);

  useEffect(() => {
    if (paused || sheet || tray || drag || rec || pick || !story) return undefined;
    const timer = setInterval(() => {
      setElapsed((value) => {
        if (value + 50 >= total) {
          clearInterval(timer);
          setTimeout(next, 0);
          return total;
        }
        return value + 50;
      });
    }, 50);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, sheet, tray, drag, rec, pick, total, next, story?.id]);

  if (!story) return null;

  const point = (event) => {
    const t = event.changedTouches?.[0] || event.touches?.[0] || event;
    return { x: t.clientX, y: t.clientY };
  };

  const pressStart = (event) => {
    const p = point(event);
    tapRef.current.sx = p.x;
    tapRef.current.sy = p.y;
    holdRef.current = Date.now();
    setPaused(true);
  };

  const pressEnd = (event) => {
    const held = holdRef.current ? Date.now() - holdRef.current : 0;
    holdRef.current = null;
    setPaused(false);
    const p = point(event);
    const dx = p.x - tapRef.current.sx;
    const dy = p.y - tapRef.current.sy;
    // Glisser vers le haut : réagir ; vers le bas : fermer
    if (dy < -60 && Math.abs(dy) > Math.abs(dx)) {
      if (!mine) setTray(true);
      return;
    }
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) {
      onClose();
      return;
    }
    if (held > 250) return;
    const now = Date.now();
    const t = tapRef.current;
    // Double-tap, puis chaque tap rapide : un cœur de plus là où on tape
    if (!mine && (now - t.last < 280 || now < burstRef.current)) {
      clearTimeout(t.timer);
      t.last = 0;
      burstRef.current = now + 900;
      addHeart((p.x / window.innerWidth) * 100, (p.y / window.innerHeight) * 100);
      return;
    }
    t.last = now;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = p.x - rect.left;
    const go = () => (x < rect.width * 0.3 ? prev() : next());
    if (mine) go();
    else t.timer = setTimeout(go, 260);
  };

  // Envoie d'un coup tous les cœurs tapotés (un seul message « ❤️ ×5 »)
  const flushHearts = () => {
    const batch = heartBatch.current;
    clearTimeout(batch.timer);
    const points = batch.points;
    const s0 = batch.story;
    const g0 = batch.group;
    heartBatch.current = { points: [], timer: null, story: null, group: null };
    if (!points.length || !s0 || !g0) return;
    sendToOnvmFriend({
      fromId: currentUser.id,
      toId: g0.userId,
      url: "",
      text: points.length > 1 ? `❤️ ×${points.length} sur ta story` : "❤️ collé sur ta story",
      metadata: {
        kind: "story",
        action: "reaction",
        storyId: s0.id,
        media: s0.media || null,
        mediaType: s0.type,
        background: s0.background || null,
        text: s0.text ? String(s0.text).slice(0, 140) : null,
        storyAt: s0.created_at,
        owner: g0.username,
        emoji: "❤️",
        x: points[0].x,
        y: points[0].y,
        points,
      },
    }).catch(() => undefined);
  };

  flushRef.current = flushHearts;

  const addHeart = (x, y) => {
    const id = Date.now() + Math.random();
    setHearts((list) => [...list, { id, x, y }]);
    setTimeout(() => setHearts((list) => list.filter((h) => h.id !== id)), 900);
    setStuck((list) => [...list, { id: `h${id}`, emoji: "❤️", x, y, username: "" }]);
    setLiked((set) => {
      const next = new Set(set);
      next.add(String(story.id));
      try {
        localStorage.setItem("onvm_story_liked", JSON.stringify([...next].slice(-300)));
      } catch {
        // stockage plein
      }
      return next;
    });
    navigator.vibrate?.(10);
    // Chaque cœur compte pour l'auteur ; le message part après la rafale
    const token = localStorage.getItem("token");
    fetch(`${API}/api/stories/${story.id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ emoji: "❤️", x, y, userId: currentUser.id }),
    }).catch(() => undefined);
    const batch = heartBatch.current;
    if (batch.story && batch.story.id !== story.id) flushHearts();
    heartBatch.current.story = story;
    heartBatch.current.group = group;
    heartBatch.current.points.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    clearTimeout(heartBatch.current.timer);
    heartBatch.current.timer = setTimeout(flushHearts, 1300);
  };

  // Ce qui accompagne le message : la carte de la story dans la discussion
  const storyMeta = (extra) => ({
    kind: "story",
    storyId: story.id,
    media: story.media || null,
    mediaType: story.type,
    background: story.background || null,
    text: story.text ? String(story.text).slice(0, 140) : null,
    storyAt: story.created_at,
    owner: group.username,
    ...extra,
  });

  // Emoji envoyé (et collé si une position est donnée)
  const react = async (emoji, x = null, y = null, silent = false) => {
    if (x != null) setStuck((list) => [...list, { id: `me${Date.now()}`, emoji, x, y, username: "" }]);
    try {
      await fetch(`${API}/api/stories/${story.id}/react`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ emoji, x, y, userId: currentUser.id }),
      });
      await sendToOnvmFriend({
        fromId: currentUser.id,
        toId: group.userId,
        url: "",
        text: x != null ? `${emoji} collé sur ta story` : `${emoji} Réaction à ta story`,
        metadata: storyMeta({ action: "reaction", emoji, x, y }),
      });
      if (!silent) showToast(`${emoji} envoyé à ${group.username}`, "success");
    } catch (error) {
      if (!silent) showToast(error.message || "Envoi impossible.", "error");
    }
  };

  /* --- Glisser un emoji du panneau pour le coller sur la story --- */
  const emojiDown = (emoji, event) => {
    event.preventDefault();
    const p = point(event);
    dragRef.current = { emoji, sx: p.x, sy: p.y, moved: false };
    const move = (e) => {
      const q = point(e);
      const d = dragRef.current;
      if (!d) return;
      if (!d.moved && Math.abs(q.x - d.sx) + Math.abs(q.y - d.sy) > 12) d.moved = true;
      if (d.moved) setDrag({ emoji, x: q.x, y: q.y });
    };
    const up = (e) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d) return;
      const q = point(e);
      setTray(false);
      if (d.moved) {
        react(emoji, (q.x / window.innerWidth) * 100, (q.y / window.innerHeight) * 100);
      } else {
        react(emoji);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  /* --- Réponse vocale : rester appuyé, parler, lâcher --- */
  const micDown = async (event) => {
    event.preventDefault();
    if (recRef.current) return;
    const start = point(event);
    const state = { start, cancel: false, chunks: [], begun: Date.now(), released: false };
    recRef.current = state;
    const move = (e) => {
      const q = point(e);
      const cancel = q.x - start.x < -80;
      if (cancel !== state.cancel) {
        state.cancel = cancel;
        setRec((r) => (r ? { ...r, cancel } : r));
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      state.released = true;
      if (state.recorder && state.recorder.state !== "inactive") state.recorder.stop();
      else stopRec(state);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      showToast("Le micro n’est pas disponible ici.", "error");
      recRef.current = null;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      state.stream = stream;
      if (state.released) {
        stopRec(state);
        showToast("Reste appuyé pour enregistrer 🎙️", "info");
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"].find((f) => window.MediaRecorder.isTypeSupported(f));
      const recorder = new window.MediaRecorder(stream, mimeType ? { mimeType } : {});
      state.recorder = recorder;
      recorder.ondataavailable = (e) => e.data?.size && state.chunks.push(e.data);
      recorder.onstop = () => finishRec(state);
      recorder.start(250);
      state.begun = Date.now();
      // Onde du son en direct
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        ctx.createMediaStreamSource(stream).connect(analyser);
        state.ctx = ctx;
        const data = new Uint8Array(analyser.frequencyBinCount);
        const levels = [];
        state.tick = setInterval(() => {
          analyser.getByteFrequencyData(data);
          const level = data.reduce((a, b) => a + b, 0) / data.length / 255;
          levels.push(Math.max(0.12, Math.min(1, level * 2.4)));
          const seconds = Math.floor((Date.now() - state.begun) / 1000);
          setRec((r) => ({ ...(r || {}), seconds, levels: levels.slice(-24), cancel: state.cancel }));
          if (seconds >= 60 && recorder.state !== "inactive") recorder.stop();
        }, 120);
      } catch {
        state.tick = setInterval(() => setRec((r) => ({ ...(r || {}), seconds: Math.floor((Date.now() - state.begun) / 1000) })), 250);
      }
      setRec({ seconds: 0, levels: [], cancel: false });
    } catch {
      recRef.current = null;
      showToast("Autorise le micro pour répondre en vocal.", "error");
    }
  };

  const stopRec = (state) => {
    clearInterval(state.tick);
    state.stream?.getTracks().forEach((t) => t.stop());
    state.ctx?.close?.().catch(() => undefined);
    recRef.current = null;
    setRec(null);
  };

  const finishRec = async (state) => {
    const duration = Math.round((Date.now() - state.begun) / 1000);
    const type = state.recorder?.mimeType || state.chunks[0]?.type || "audio/webm";
    stopRec(state);
    if (state.cancel) return showToast("Vocal annulé", "info");
    if (duration < 1 || !state.chunks.length) return showToast("Trop court : reste appuyé en parlant 🎙️", "info");
    try {
      showToast("Envoi du vocal…", "info");
      const blob = new Blob(state.chunks, { type });
      const conversationId = await openConversation(currentUser.id, group.userId);
      const form = new FormData();
      form.append("conversation_id", String(conversationId));
      form.append("userId", String(currentUser.id));
      form.append("duration", String(duration));
      form.append("metadata", JSON.stringify(storyMeta({ action: "voice" })));
      form.append("voice", blob, `story_reply_${Date.now()}.${/mp4/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm"}`);
      const r = await fetch(`${API}/api/voice-notes`, { method: "POST", headers: authHeaders(false), body: form });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Vocal non envoyé.");
      const voiceUrl = data?.voice_url || data?.message?.voice_url;
      if (voiceUrl) {
        fetch(`${API}/api/stories/${story.id}/react`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ voice_url: voiceUrl, duration, userId: currentUser.id }),
        }).catch(() => undefined);
      }
      showToast(`🎙️ Vocal envoyé à ${group.username}`, "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  /* --- ❤️ : touche = cœur ; maintenir = choisir un autre emoji en glissant le doigt --- */
  const heartDown = (event) => {
    event.preventDefault();
    const state = { open: false, hover: null };
    pickRef.current = state;
    state.timer = setTimeout(() => {
      state.open = true;
      navigator.vibrate?.(15);
      setPick({ hover: null });
    }, 320);
    const under = (e) => {
      const q = point(e);
      const el = document.elementFromPoint(q.x, q.y)?.closest?.("[data-pick]");
      return el ? el.getAttribute("data-pick") : null;
    };
    const move = (e) => {
      if (!state.open) return;
      const hover = under(e);
      if (hover !== state.hover) {
        state.hover = hover;
        if (hover) navigator.vibrate?.(8);
        setPick({ hover });
      }
    };
    const up = (e) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      clearTimeout(state.timer);
      pickRef.current = null;
      if (!state.open) {
        addHeart(42 + Math.random() * 16, 38 + Math.random() * 14);
        return;
      }
      const chosen = e.type === "pointercancel" ? null : under(e) || state.hover;
      if (chosen) {
        setPick(null);
        react(chosen);
      } else {
        // Doigt relâché à côté : le choix reste ouvert, on peut toucher un emoji
        setPick({ hover: null, sticky: true });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const talkNow = async () => {
    try {
      const id = await openConversation(currentUser.id, group.userId);
      stopMusic();
      onClose();
      navigate(`/chat/${id}`);
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const send = async (text) => {
    const value = String(text || "").trim();
    if (!value) return;
    try {
      const token = localStorage.getItem("token");
      fetch(`${API}/api/stories/${story.id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ reply: value, userId: currentUser.id }),
      }).catch(() => undefined);
      await sendToOnvmFriend({
        fromId: currentUser.id,
        toId: group.userId,
        url: "",
        text: value,
        metadata: storyMeta({ action: "reply" }),
      });
      setReply("");
      showToast(`Envoyé à ${group.username}`, "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const answer = async (overlayId, value) => {
    try {
      const token = localStorage.getItem("token");
      const r = await fetch(`${API}/api/stories/${story.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ overlayId, value, userId: currentUser.id }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Réponse impossible.");
      setResults(data);
      showToast("Réponse envoyée ✓", "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const remove = async () => {
    if (!window.confirm(highlight?.id ? "Retirer cette story de « À la une » ?" : "Supprimer cette story ?")) return;
    try {
      const token = localStorage.getItem("token");
      const url = highlight?.id
        ? `${API}/api/stories/highlights/${highlight.id}?storyId=${story.id}`
        : `${API}/api/stories/${story.id}`;
      const r = await fetch(url, { method: "DELETE", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!r.ok) throw new Error("Suppression impossible.");
      showToast("Story supprimée", "success");
      onDeleted?.(story.id);
      onClose();
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const translated = Object.keys(tr.map).length > 0;
  const swap = (text) => (translated && !tr.original && tr.map[text]) || text;
  const shown = translated
    ? {
        ...story,
        text: swap(story.text),
        overlays: (story.overlays || []).map((o) => (o.text ? { ...o, text: swap(o.text) } : o)),
      }
    : story;

  return createPortal(
    <div className="onvm-viewer-moment onvm-storyplayer" role="dialog" aria-label={`Story de ${group.username}`}>
      <StoryCanvas
        key={story.id}
        story={{ ...shown, mediaUrl: story.media }}
        muted={Boolean(story.music)}
        results={results}
        onAnswer={answer}
        isOwner={mine}
        onVideoMeta={(e) => setVideoLength(Math.min(30000, (e.currentTarget.duration || 15) * 1000))}
      />
      <div className="onvm-viewer-moment__tap onvm-storyplayer__tap" onMouseDown={pressStart} onMouseUp={pressEnd} onTouchStart={pressStart} onTouchEnd={(e) => { e.preventDefault(); pressEnd(e); }} />

      {/* Emojis collés sur la story */}
      <div className="onvm-stuck" aria-hidden={!mine}>
        {stuck.map((item) => (
          <span key={item.id} className="onvm-stuck__item" style={{ left: `${item.x}%`, top: `${item.y}%` }}>
            {item.emoji}
            {mine && item.username && <small>{item.username}</small>}
          </span>
        ))}
        {hearts.map((h) => (
          <span key={h.id} className="onvm-stuck__heart" style={{ left: `${h.x}%`, top: `${h.y}%` }}>
            ❤️
          </span>
        ))}
      </div>

      {translated && (
        <button type="button" className="onvm-storyplayer__tr" onClick={() => setTr((v) => ({ ...v, original: !v.original }))}>
          🌍 {tr.original ? "Voir la traduction" : "Traduit · Voir l’original"}
        </button>
      )}

      <div className="onvm-viewer-moment__bars">
        {group.stories.map((item, n) => (
          <span key={item.id}>
            <i style={{ width: n < i ? "100%" : n === i ? `${Math.min(100, (elapsed / total) * 100)}%` : "0%" }} />
          </span>
        ))}
      </div>

      <header className="onvm-viewer-moment__head">
        <span className={`onvm-storyplayer__av ${story.source_group_name ? "is-group" : ""}`}>
          {story.source_group_name && (
            <img className="onvm-storyplayer__gav" src={avatar(story.source_group_photo)} alt="" data-avatar="true" />
          )}
          <img src={avatar(group.profilePicture)} alt="" data-avatar="true" />
          {presence.online && <i className="onvm-online-dot" aria-label="En ligne" />}
        </span>
        <span>
          <b>
            {story.source_group_name
              ? `${story.source_group_name} & ${mine ? "toi" : group.username}`
              : mine
                ? "Ta story"
                : group.username}
            <VerifiedBadge userId={group.userId} size={15} />
            {story.audience === "close" && (
              <em className="is-close">
                <FiStar /> Cercle proche
              </em>
            )}
          </b>
          <small>{ago(story.created_at)}</small>
        </span>
        {presence.online && !highlight && (
          <button type="button" className="onvm-storyplayer__talk" onClick={talkNow}>
            <i /> Lui parler
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Fermer">
          <FiX />
        </button>
      </header>

      <footer className="onvm-viewer-moment__foot">
        {mine ? (
          <div className="onvm-storyplayer__mine">
            <button type="button" className="onvm-storyplayer__views" onClick={() => setSheet("insights")}>
              <span className="onvm-storyplayer__faces">
                {(views?.people || []).slice(0, 3).map((p) => (
                  <img key={p.id} src={avatar(p.profilePicture)} alt="" data-avatar="true" />
                ))}
              </span>
              <span>
                <b>
                  <FiEye /> {views ? `${views.counts.views} vue${views.counts.views > 1 ? "s" : ""}` : "…"}
                </b>
                <small>
                  {views?.counts.reactions ? `${views.counts.reactions} réaction${views.counts.reactions > 1 ? "s" : ""} · ` : ""}
                  {views?.counts.voices ? `🎙️ ${views.counts.voices} · ` : ""}
                  Voir qui
                </small>
              </span>
            </button>
            {!highlight && (
              <button type="button" onClick={() => setSheet("highlight")} aria-label="Mettre à la une">
                <FiBookmark />
              </button>
            )}
            <button type="button" onClick={remove} aria-label="Supprimer la story">
              <FiTrash2 />
            </button>
          </div>
        ) : (
          <div className="onvm-storyplayer__bar">
            {!tray && !rec && (
              <button type="button" className="onvm-storyplayer__hint" onClick={() => setTray(true)}>
                ⌃ Glisse vers le haut pour réagir
              </button>
            )}
            {rec ? (
              <div className={`onvm-storyplayer__rec ${rec.cancel ? "is-cancel" : ""}`}>
                <span className="onvm-storyplayer__recdot" />
                <b>
                  {Math.floor((rec.seconds || 0) / 60)}:{String((rec.seconds || 0) % 60).padStart(2, "0")}
                </b>
                <span className="onvm-storyplayer__wave">
                  {Array.from({ length: 24 }).map((_, n) => (
                    <i key={n} style={{ height: `${Math.round(((rec.levels || [])[n] || 0.12) * 100)}%` }} />
                  ))}
                </span>
                <small>{rec.cancel ? "Lâche pour annuler" : "← annuler"}</small>
                <span className="onvm-storyplayer__micbig">
                  <FiMic />
                </span>
              </div>
            ) : (
              <div className="onvm-storyplayer__row">
                <label className="onvm-storyplayer__input">
                  <input
                    ref={replyRef}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onFocus={() => setPaused(true)}
                    onBlur={() => setPaused(false)}
                    onKeyDown={(e) => e.key === "Enter" && send(reply)}
                    placeholder="Répondre…"
                    maxLength={500}
                  />
                  {reply.trim() ? (
                    <button type="button" className="is-send" onClick={() => send(reply)} aria-label="Envoyer">
                      <FiSend />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="onvm-storyplayer__mic"
                      onPointerDown={micDown}
                      onContextMenu={(e) => e.preventDefault()}
                      aria-label="Reste appuyé pour un vocal"
                    >
                      <FiMic />
                    </button>
                  )}
                </label>
                <button
                  type="button"
                  className={`onvm-storyplayer__ic ${pick ? "is-holding" : ""} ${liked.has(String(story.id)) ? "is-liked" : ""}`}
                  onPointerDown={heartDown}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label="J’aime (maintiens pour choisir un emoji)"
                >
                  <FiHeart />
                </button>
                {pick && (
                  <>
                    {pick.sticky && <span className="onvm-heartpick__back" onClick={() => setPick(null)} role="presentation" />}
                    <div className="onvm-heartpick" role="listbox" aria-label="Choisis ta réaction">
                      {HEART_PICK.map((emoji, n) => (
                        <button
                          key={emoji}
                          type="button"
                          data-pick={emoji}
                          className={pick.hover === emoji ? "is-hover" : ""}
                          style={{ animationDelay: `${n * 25}ms` }}
                          onClick={() => {
                            setPick(null);
                            react(emoji);
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </footer>

      {tray && !mine && (
        <div className="onvm-storytray__back" onClick={() => setTray(false)} role="presentation">
          <div className={`onvm-storytray ${drag ? "is-dragging" : ""}`} onClick={(e) => e.stopPropagation()}>
            <span className="onvm-storytray__grip" />
            <p>Touche pour envoyer · fais glisser pour coller sur la story</p>
            <div className="onvm-storytray__grid">
              {EMOJIS.map((emoji) => (
                <button key={emoji} type="button" onPointerDown={(e) => emojiDown(emoji, e)} onContextMenu={(e) => e.preventDefault()}>
                  {emoji}
                </button>
              ))}
            </div>
            <div className="onvm-storytray__quick">
              <button
                type="button"
                onClick={() => {
                  setTray(false);
                  showToast("Reste appuyé sur 🎙️ et parle", "info");
                }}
              >
                <FiMic /> Vocal
              </button>
              <button
                type="button"
                onClick={() => {
                  setTray(false);
                  setTimeout(() => replyRef.current?.focus(), 60);
                }}
              >
                <FiMessageCircle /> Message
              </button>
            </div>
          </div>
        </div>
      )}
      {drag && (
        <span className="onvm-storytray__ghost" style={{ left: drag.x, top: drag.y }}>
          {drag.emoji}
        </span>
      )}

      {sheet === "insights" && (
        <StoryInsights story={story} data={views} results={results} currentUser={currentUser} onClose={() => setSheet(null)} />
      )}
      {sheet === "highlight" && <HighlightSheet story={story} onClose={() => setSheet(null)} />}
    </div>,
    document.body
  );
}
