import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  FiEdit3, FiSearch, FiPlus, FiX, FiPhone, FiVideo, FiPhoneMissed, FiChevronRight, FiChevronLeft,
  FiBellOff, FiBell, FiArchive, FiMapPin,
} from "react-icons/fi";
import "./Conversations.css";
import BottomNav from "./BottomNav";
import PullDust from "./PullDust";
import { MessagingContext } from "./MessagingProvider";
import { personName } from "../utils/mentions";
import { showToast } from "../utils/toast";
import { useBackClose } from "../utils/backButton";
import { kept, chatKeyOf, draftOf, setFlight, takeFlight, fly, leaveGhost, calmMotion } from "../utils/inbox";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const TAB_KEY = "onvm_inbox_tab";
const TABS = [{ id: "principal", label: "Discussions" }, { id: "groupes", label: "Cercles" }];

function resolveMediaUrl(value) {
  if (!value) return null;
  try {
    if (/default-profile/i.test(value)) return null;
    const url = new URL(value, `${apiUrl}/`);
    if (url.protocol === "http:" && !/^(localhost|127\.)/.test(url.hostname)) url.protocol = "https:";
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function InboxAvatar({ source, group, story, online }) {
  const [failed, setFailed] = useState(null);
  const url = resolveMediaUrl(source);
  return (
    <span className={`ibx-av ${group ? "is-group" : ""} ${story ? "has-story" : ""}`}>
      <span className="ibx-av__in">
        <img src="/default-profile.svg" alt="" aria-hidden="true" />
        {url && failed !== url && <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} />}
      </span>
      {online && <i className="ibx-av__on" aria-label="En ligne" />}
    </span>
  );
}

function formatTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Hier";
  return date.toLocaleDateString("fr-FR", {
    day: "numeric", month: "short", ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
}

function previewText(value) {
  if (!value) return "Commence la discussion.";
  const text = String(value);
  return /<(img|video|audio)\b/i.test(text) ? "Média partagé" : text;
}

function Ticks({ read }) {
  return (
    <svg className={`ibx-ticks ${read ? "is-read" : ""}`} viewBox="0 0 24 16" width="17" height="12" aria-label={read ? "Vu" : "Envoyé"}>
      {read ? (<><path d="M1.5 8.5l3.5 3.5L13.5 3.5" /><path d="M8 11l1 1L19.5 3.5" /></>) : <path d="M4 8.5l3.5 3.5L16 3.5" />}
    </svg>
  );
}

export const Dots = () => <span className="ibx-dots" aria-hidden="true"><i /><i /><i /></span>;

function LastLine({ c, typing, draft }) {
  if (typing) return <span className="ibx-typing">{c.is_group && typing !== true ? `${typing} écrit` : "écrit"} <Dots /></span>;
  if (draft) return <span className="ibx-cut"><b className="ibx-draft">Brouillon :</b> {draft}</span>;
  if (c.last_call) {
    const video = c.last_call.type === "video";
    const kind = video ? "vidéo" : "vocal";
    const { status } = c.last_call;
    const missed = !c.last_from_me && (status === "missed" || status === "declined");
    const text = status === "completed"
      ? c.last_message || `Appel ${kind}`
      : c.last_from_me ? `Appel ${kind} ${status === "declined" ? "refusé" : "sans réponse"}` : `Appel ${kind} manqué`;
    const Icon = missed ? FiPhoneMissed : video ? FiVideo : FiPhone;
    return <span className={`ibx-call ${missed ? "is-missed" : ""}`}><Icon aria-hidden="true" /><span className="ibx-cut">{text}</span></span>;
  }
  let text = previewText(c.last_message);
  const s = c.last_story;
  if (s?.action === "reaction") {
    const emoji = `${s.emoji || "❤️"}${s.count > 1 ? ` ×${s.count}` : ""}`;
    text = c.last_from_me ? `Tu as réagi ${emoji} à sa story` : `A réagi ${emoji} à ta story`;
  }
  return <>{c.last_from_me && <Ticks read={c.last_read} />}<span className="ibx-cut">{text}</span></>;
}

/* ---------- Une ligne, à glisser ---------- */
const OPEN = 156;
let openRow = null; // une seule ligne ouverte à la fois
function Row({ c, typing, draft, onOpen, onPref, hint }) {
  const body = useRef(null);
  const left = useRef(null);
  const drag = useRef(null);
  const at = useRef(0);
  const skipClick = useRef(false);
  const key = chatKeyOf(c);

  const place = useCallback((x, smooth = true) => {
    at.current = x;
    const el = body.current;
    if (!el) return;
    el.style.transition = smooth ? "transform .34s cubic-bezier(.2,1,.3,1)" : "none";
    el.style.transform = x ? `translateX(${x}px)` : "";
    el.parentElement.dataset.side = x < 0 ? "right" : x > 0 ? "left" : "";
    left.current?.classList.toggle("is-ready", x > 72);
  }, []);
  const close = useCallback(() => { place(0); if (openRow === close) openRow = null; }, [place]);
  useEffect(() => () => { if (openRow === close) openRow = null; }, [close]);

  // La toute première fois, la première ligne bouge un peu pour montrer le geste
  useEffect(() => {
    if (!hint || calmMotion()) return undefined;
    const a = setTimeout(() => place(-64), 900);
    const b = setTimeout(() => { place(0); try { localStorage.setItem("onvm_swipe_seen", "1"); } catch { /* ignore */ } }, 1700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [hint, place]);

  const down = (e) => {
    if (e.button) return;
    if (openRow && openRow !== close) openRow();
    drag.current = { x: e.clientX, y: e.clientY, from: at.current, on: false };
    skipClick.current = false;
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(e.clientY - d.y) > 10) { drag.current = null; return; }
      if (Math.abs(dx) < 10) return;
      d.on = true;
      skipClick.current = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    let x = d.from + dx;
    if (x < -OPEN) x = -OPEN + (x + OPEN) * 0.25;
    if (x > 96) x = 96 + (x - 96) * 0.25;
    const ready = x > 72;
    if (ready && !d.ready) { try { navigator.vibrate?.(10); } catch { /* ignore */ } }
    d.ready = ready;
    place(x, false);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    if (at.current > 72) { close(); onPref(c, "pinned", !c.pinned); }
    else if (at.current < -OPEN / 2.4) { place(-OPEN); openRow = close; }
    else close();
  };
  const act = (name, value) => { close(); onPref(c, name, value); };
  const name = c.groupName || (c.username ? personName(c.username) : "Compte indisponible");
  const unread = Number(c.unread_count) || 0;

  return (
    <li className="ibx-item" data-key={key}>
      <span className="ibx-side is-left" ref={left} aria-hidden="true"><span className="ibx-pin">📌</span>{c.pinned ? "Détacher" : "Épingler"}</span>
      <span className="ibx-side is-right">
        <button type="button" tabIndex={-1} onClick={() => act("muted", !c.muted)}>{c.muted ? <FiBell /> : <FiBellOff />}{c.muted ? "Son" : "Silence"}</button>
        <button type="button" tabIndex={-1} className="is-main" onClick={() => act("archived", !c.archived)}><FiArchive />{c.archived ? "Ressortir" : "Archiver"}</button>
      </span>
      <button
        type="button"
        ref={body}
        className={`ibx-row ${unread ? "is-unread" : ""} ${c.muted ? "is-muted" : ""}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { if (drag.current?.on) close(); drag.current = null; }}
        onClick={(e) => {
          if (skipClick.current) { skipClick.current = false; return; }
          if (at.current) { close(); return; }
          onOpen(c, e.currentTarget.querySelector(".ibx-av__in"));
        }}
      >
        <InboxAvatar source={c.profilePicture || c.groupPicture} group={c.is_group} story={c.has_story} online={c.online} />
        <span className="ibx-text">
          <span className="ibx-name">{name}</span>
          <span className="ibx-last"><LastLine c={c} typing={typing} draft={draft} /></span>
        </span>
        <span className="ibx-meta">
          <span>{c.muted && <FiBellOff aria-label="En silence" />}{c.pinned && <em aria-label="Épinglée">📌</em>}{formatTime(c.last_message_time)}</span>
          {unread > 0 && <b className="ibx-count" key={unread}>{unread > 98 ? "99+" : unread}<span className="ibx-sr"> non lus</span></b>}
        </span>
      </button>
    </li>
  );
}

const auth = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/* ---------- La liste ---------- */
export default function Conversations({ currentUser }) {
  const navigate = useNavigate();
  const userId = currentUser?.id;
  const { socket } = useContext(MessagingContext) || {};
  const known = kept.userId === userId ? kept.list : null;
  const [list, setList] = useState(known || []);
  const [loading, setLoading] = useState(!known);
  const [error, setError] = useState("");
  const [tab, setTabState] = useState(() => {
    try { return sessionStorage.getItem(TAB_KEY) === "groupes" ? "groupes" : "principal"; } catch { return "principal"; }
  });
  const [slide, setSlide] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [archives, setArchives] = useState(false);
  const [typing, setTyping] = useState({});
  const [needPhone, setNeedPhone] = useState(false);
  const page = useRef(null);
  const listRef = useRef(null);
  useBackClose(() => { setSearching(false); setQuery(""); }, searching);
  useBackClose(() => setArchives(false), archives);

  useEffect(() => {
    if (localStorage.getItem("onvm_phone_banner_off") || !localStorage.getItem("token")) return;
    fetch(`${apiUrl}/api/phone/me`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && !d.phone && setNeedPhone(true))
      .catch(() => {});
  }, []);

  const setTab = (id) => {
    if (id === tab) return;
    setSlide(id === "groupes" ? "is-next" : "is-prev");
    setTabState(id);
    setArchives(false);
    try { sessionStorage.setItem(TAB_KEY, id); } catch { /* stockage indisponible */ }
  };

  /* --- Chargement : tout de suite, puis dès qu'un message arrive --- */
  const fetching = useRef(null);
  const load = useCallback(() => {
    if (!userId) return Promise.resolve();
    if (fetching.current) return fetching.current;
    fetching.current = axios.get(`${apiUrl}/api/conversations/${userId}`, { timeout: 15000 })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error("Réponse invalide.");
        kept.userId = userId;
        kept.list = data;
        setList(data);
        setError("");
      })
      .catch((err) => {
        console.error("[CONVERSATIONS]", err);
        setError("Impossible d’actualiser les conversations.");
      })
      .finally(() => { fetching.current = null; setLoading(false); });
    return fetching.current;
  }, [userId]);

  useEffect(() => {
    if (!userId) { setLoading(false); return undefined; }
    if (kept.userId !== userId) { kept.userId = userId; kept.list = null; kept.scroll = {}; setList([]); }
    setLoading(!kept.list);
    const refresh = () => { if (!document.hidden) load(); };
    refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId, load]);

  useEffect(() => {
    if (!socket) return undefined;
    let wait = null;
    const timers = {};
    const onRefresh = ({ key } = {}) => {
      setTyping((t) => (t[key] ? { ...t, [key]: false } : t));
      clearTimeout(wait);
      wait = setTimeout(() => load(), 200);
    };
    const onTyping = ({ key, username, typing: on } = {}) => {
      clearTimeout(timers[key]);
      setTyping((t) => ({ ...t, [key]: on ? personName(username) || true : false }));
      if (on) timers[key] = setTimeout(() => setTyping((t) => ({ ...t, [key]: false })), 6000);
    };
    socket.on("inbox:refresh", onRefresh);
    socket.on("inbox:typing", onTyping);
    return () => {
      clearTimeout(wait);
      Object.values(timers).forEach(clearTimeout);
      socket.off("inbox:refresh", onRefresh);
      socket.off("inbox:typing", onTyping);
    };
  }, [socket, load]);

  /* --- Retour d'une discussion : même hauteur, et la photo revient à sa place --- */
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current || loading) return;
    placed.current = true;
    if (kept.scroll[tab]) window.scrollTo(0, kept.scroll[tab]);
    const f = takeFlight("back");
    if (!f) return;
    const spot = page.current?.querySelector(`[data-key="${f.key}"] .ibx-av__in`);
    const box = spot?.getBoundingClientRect();
    if (box && box.bottom > 0 && box.top < window.innerHeight) fly(f, spot);
    page.current?.querySelector(".ibx-content")?.animate(
      [{ transform: "translateX(-14%)", opacity: 0.5 }, { transform: "none", opacity: 1 }],
      { duration: 360, easing: "cubic-bezier(.22,.9,.24,1)" }
    );
  }, [loading, tab]);
  useEffect(() => {
    const onScroll = () => { if (placed.current && !archives) kept.scroll[tab] = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [tab, archives]);

  const openChat = (c, avatar) => {
    setFlight("open", chatKeyOf(c), avatar);
    leaveGhost(page.current);
    navigate(c.is_group ? `/chat/group/${c.id}` : `/chat/${c.id}`);
  };

  const setPref = async (c, name, value) => {
    const key = chatKeyOf(c);
    const apply = (patch) => setList((l) => {
      const next = l.map((x) => (chatKeyOf(x) === key ? { ...x, ...patch } : x));
      kept.list = next;
      return next;
    });
    const before = { [name]: c[name], pinned: c.pinned };
    apply({ [name]: value, ...(name === "archived" && value ? { pinned: false } : {}) });
    try {
      const r = await fetch(`${apiUrl}/api/conversations/prefs/${key}`, {
        method: "PUT", headers: { "Content-Type": "application/json", ...auth() }, body: JSON.stringify({ [name]: value }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Action impossible pour le moment.");
      if (name === "archived") showToast(value ? "Archivée. Retrouve-la tout en bas de la liste." : "De retour dans tes discussions", "success");
      if (name === "muted") showToast(value ? "En silence : plus de notification ici" : "Le son est revenu", "success");
      window.dispatchEvent(new Event("onvm:read"));
    } catch (err) {
      apply(before);
      showToast(err.message, "error");
    }
  };

  const search = query.trim().toLocaleLowerCase("fr");
  const requests = list.filter((c) => c.is_request);
  const inTab = list.filter((c) => !c.is_request && Boolean(c.is_group) === (tab === "groupes"));
  const archived = inTab.filter((c) => c.archived);
  const shown = useMemo(() => {
    const base = search
      ? list.filter((c) => !c.is_request && [c.groupName, c.username, c.username && personName(c.username), c.last_message].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(search))
      : list.filter((c) => !c.is_request && Boolean(c.is_group) === (tab === "groupes") && Boolean(c.archived) === archives);
    const time = (v) => Date.parse(v) || 0;
    return [...base].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || time(b.last_message_time) - time(a.last_message_time));
  }, [list, search, tab, archives]);
  const unreadIn = (group) => list.filter((c) => Boolean(c.is_group) === group && !c.is_request && !c.muted && !c.archived)
    .reduce((n, c) => n + (Number(c.unread_count) || 0), 0);

  // Une discussion qui remonte glisse jusqu'à sa nouvelle place
  const tops = useRef({ view: "", map: new Map() });
  const view = `${tab}|${archives}|${search}`;
  useLayoutEffect(() => {
    const now = new Map();
    listRef.current?.querySelectorAll(".ibx-item").forEach((el) => now.set(el.dataset.key, [el, el.offsetTop]));
    if (tops.current.view === view && !calmMotion()) {
      now.forEach(([el, top], key) => {
        const old = tops.current.map.get(key)?.[1];
        if (old !== undefined && Math.abs(old - top) > 2) {
          el.animate([{ transform: `translateY(${old - top}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,1,.3,1)" });
        }
      });
    }
    tops.current = { view, map: now };
  }, [shown, view]);

  const [hint] = useState(() => !localStorage.getItem("onvm_swipe_seen"));
  const who = requests.slice(0, 2).map((c) => personName(c.username)).join(" et ");

  return (
    <main className="onvm-inbox" ref={page}>
      <div className="ibx-content">
        <header className="ibx-head">
          {archives ? (
            <><button type="button" className="ibx-round" onClick={() => setArchives(false)} aria-label="Retour"><FiChevronLeft /></button><h1>Archivées</h1></>
          ) : (
            <>
              <h1>Messages</h1>
              <button type="button" className={`ibx-round ${searching ? "is-on" : ""}`} aria-label="Rechercher" aria-pressed={searching} onClick={() => { setSearching((v) => !v); setQuery(""); }}>{searching ? <FiX /> : <FiSearch />}</button>
              <button type="button" className="ibx-round is-main" onClick={() => navigate("/contacts")} aria-label="Écrire à un contact"><FiEdit3 /></button>
            </>
          )}
        </header>

        {searching && !archives && (
          <label className="ibx-search">
            <FiSearch aria-hidden="true" />
            <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Un nom ou un mot" aria-label="Rechercher une conversation" />
          </label>
        )}

        {!archives && !search && (
          <div className="ibx-tabs" role="tablist">
            <i className={tab === "groupes" ? "is-right" : ""} aria-hidden="true" />
            {TABS.map((t) => {
              const n = unreadIn(t.id === "groupes");
              return (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
                  {t.label}{n > 0 && <b className="ibx-count">{n > 98 ? "99+" : n}</b>}
                </button>
              );
            })}
          </div>
        )}

        <PullDust onRefresh={load}>
          {needPhone && !archives && (
            <div className="ibx-phone">
              <button type="button" onClick={() => navigate("/contacts")}>
                <span>📱</span>
                <span><b>Ajoute ton numéro</b><small>Tes proches pourront te trouver et t’écrire, comme sur WhatsApp.</small></span>
              </button>
              <button type="button" aria-label="Plus tard" onClick={() => { localStorage.setItem("onvm_phone_banner_off", "1"); setNeedPhone(false); }}><FiX /></button>
            </div>
          )}

          {error && (
            <div className="ibx-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Réessayer</button></div>
          )}

          <div className={`ibx-panel ${slide}`} key={`${tab}-${archives}`}>
            {!archives && !search && tab === "principal" && requests.length > 0 && (
              <button type="button" className="ibx-ask" onClick={() => navigate("/demandes")}>
                <span className="ibx-ask__p">{requests.slice(0, 2).map((c) => <InboxAvatar key={c.id} source={c.profilePicture} />)}</span>
                <span>
                  <b>{requests.length} demande{requests.length > 1 ? "s" : ""} de message</b>
                  <small>{who} {requests.length > 1 ? "veulent" : "veut"} t’écrire</small>
                </span>
                <FiChevronRight aria-hidden="true" />
              </button>
            )}
            {!archives && !search && tab === "groupes" && (
              <button type="button" className="ibx-ask is-new" onClick={() => navigate("/groups/create")}>
                <span className="ibx-round"><FiPlus /></span><b>Créer un cercle</b>
              </button>
            )}

            {loading ? (
              <div className="ibx-skel" role="status" aria-label="Chargement des conversations">
                {[62, 48, 70, 54, 40, 66].map((w, i) => <div key={i}><i /><span><i style={{ width: `${w - 14}%` }} /><i style={{ width: `${w}%` }} /></span></div>)}
              </div>
            ) : shown.length > 0 ? (
              <ul className="ibx-list" ref={listRef}>
                {shown.map((c, i) => {
                  const key = chatKeyOf(c);
                  return <Row key={key} c={c} typing={typing[key]} draft={draftOf(userId, key)} onOpen={openChat} onPref={setPref} hint={hint && i === 0} />;
                })}
              </ul>
            ) : !error && (
              <div className="ibx-empty">
                <h2>{search ? "Aucun résultat" : archives ? "Rien d’archivé" : tab === "groupes" ? "Tes cercles apparaîtront ici" : archived.length ? "Tout est rangé" : "Une conversation commence par un message"}</h2>
                <p>{search ? "Essaie un autre nom ou un autre mot." : archives ? "Glisse une discussion vers la gauche pour l’archiver." : tab === "groupes" ? "Crée un cercle et invite tes amis." : "Retrouve une personne et commence la discussion."}</p>
                {!search && !archives && tab === "principal" && !archived.length && <button type="button" onClick={() => navigate("/search")}>Rechercher une personne</button>}
              </div>
            )}
            {!archives && !search && archived.length > 0 && (
              <button type="button" className="ibx-archives" onClick={() => { setArchives(true); setSlide("is-next"); window.scrollTo(0, 0); }}>
                <FiArchive aria-hidden="true" /> Archivées <b>{archived.length}</b>
              </button>
            )}
          </div>
        </PullDust>
      </div>
      <BottomNav />
    </main>
  );
}

/* ---------- Demandes de message ---------- */
export async function answerRequest(conversationId, action) {
  const r = await fetch(`${apiUrl}/api/conversations/${conversationId}/answer`, {
    method: "POST", headers: { "Content-Type": "application/json", ...auth() }, body: JSON.stringify({ action }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || "Action impossible pour le moment.");
  if (kept.list) {
    kept.list = action === "accept"
      ? kept.list.map((c) => (!c.is_group && Number(c.id) === Number(conversationId) ? { ...c, is_request: false } : c))
      : action === "unblock" ? kept.list : kept.list.filter((c) => c.is_group || Number(c.id) !== Number(conversationId));
  }
  window.dispatchEvent(new Event("onvm:read"));
}

export async function fetchRequests(id) {
  const r = await fetch(`${apiUrl}/api/conversations/requests${id ? `?id=${id}` : ""}`, { headers: auth() });
  if (!r.ok) throw new Error("Chargement impossible.");
  const data = await r.json();
  return Array.isArray(data) ? data : [];
}

export const mutualLabel = (n) => (n > 0 ? `${n} ami${n > 1 ? "s" : ""} en commun` : "Aucun ami en commun");

export function MessageRequests() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [leaving, setLeaving] = useState({});
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => fetchRequests().then((l) => { setItems(l); setFailed(false); }).catch(() => setFailed(true)), []);
  useEffect(() => { load(); }, [load]);

  const answer = async (item, action) => {
    if (leaving[item.id]) return;
    setLeaving((l) => ({ ...l, [item.id]: action }));
    const gone = new Promise((r) => setTimeout(r, 480));
    try {
      await answerRequest(item.id, action);
      if (action === "accept") showToast(`${personName(item.username)} est dans tes discussions 🎉`, "success");
      await gone;
      setItems((l) => l.filter((x) => x.id !== item.id));
    } catch (err) {
      showToast(err.message, "error");
    }
    setLeaving((l) => ({ ...l, [item.id]: null }));
  };

  return (
    <main className="onvm-inbox">
      <div className="ibx-content">
        <header className="ibx-head is-small">
          <button type="button" className="ibx-round" onClick={() => navigate(-1)} aria-label="Retour"><FiChevronLeft /></button>
          <h1>Demandes</h1>
        </header>
        <p className="ibx-note"><span aria-hidden="true">🛡️</span>Les gens que tu ne suis pas arrivent ici. Ils ne savent pas si tu as lu, et ne peuvent pas t’appeler.</p>
        {failed && !items && <div className="ibx-error" role="alert"><span>Chargement impossible.</span><button type="button" onClick={load}>Réessayer</button></div>}
        {!items && !failed && <div className="ibx-skel"><div><i /><span><i style={{ width: "50%" }} /><i style={{ width: "72%" }} /></span></div></div>}
        {items?.map((item) => (
          <article key={item.id} className={`ibx-card ${leaving[item.id] ? `is-${leaving[item.id]}` : ""}`}>
            <div className="ibx-card__in">
              <button type="button" className="ibx-card__open" onClick={() => navigate(`/chat/${item.id}`)}>
                <span className="ibx-card__top">
                  <InboxAvatar source={item.profilePicture} />
                  <span><b>{personName(item.username)}</b><small>{mutualLabel(item.mutual)}{item.commune && <> · <FiMapPin aria-hidden="true" /> {item.commune}</>}</small></span>
                </span>
                <span className="ibx-card__msg">{previewText(item.message)}</span>
              </button>
              <div className="ibx-card__do">
                <button type="button" className="is-main" onClick={() => answer(item, "accept")}>Accepter</button>
                <button type="button" onClick={() => answer(item, "refuse")}>Refuser</button>
              </div>
            </div>
          </article>
        ))}
        {items && <p className="ibx-calm">{items.length ? "Rien d’autre. Tu es tranquille ✌🏾" : "Aucune demande. Tu es tranquille ✌🏾"}</p>}
      </div>
      <BottomNav />
    </main>
  );
}
