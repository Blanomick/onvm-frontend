import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import BottomNav from "./BottomNav";
import { NotifBanner } from "./NotifReminder";
import "./Notifications.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const GROUPABLE = ["like_publication", "like_comment", "react_comment", "like_story", "retweet_publication"];
const FILTERS = [
  { id: "all", label: "Tout" },
  { id: "mentions", label: "Mentions", types: ["mention", "reply_comment", "comment_publication", "comment_story", "photo_piece"] },
  { id: "stories", label: "Stories & moments", types: ["friend_story", "friend_moment", "like_story", "comment_story"] },
  { id: "circles", label: "Cercles", types: ["message", "group_join_request", "group_join_accepted", "group_role"] },
  { id: "people", label: "Abonnés", types: ["follow", "friend_back", "referral_join"] },
];

function textFor(n, names) {
  const actor = names || n.actor_username || "Quelqu’un";
  const m = n.metadata || {};
  switch (n.type) {
    case "like_publication": return `${actor} ${names?.includes(" et ") ? "ont" : "a"} aimé ta publication ❤️`;
    case "retweet_publication": return `${actor} ${names?.includes(" et ") ? "ont" : "a"} repartagé ta publication`;
    case "comment_publication": return `${actor} a commenté ta publication`;
    case "mention": return `${actor} t’a mentionné(e)`;
    case "live": return `🔴 ${actor} est en direct. Viens le rejoindre !`;
    case "like_story": return `${actor} ${names?.includes(" et ") ? "ont" : "a"} aimé ta story`;
    case "comment_story": return `${actor} a répondu à ta story`;
    case "message": return `${actor} t’a écrit`;
    case "like_comment": return `${actor} ${names?.includes(" et ") ? "ont" : "a"} aimé ton commentaire`;
    case "react_comment": return `${actor} ${names?.includes(" et ") ? "ont" : "a"} réagi ${m.emoji || ""} à ton commentaire`;
    case "reply_comment": return `${actor} t’a répondu`;
    case "photo_piece": return `${actor} ${m.text || "a répondu avec un morceau de ta photo ✂️"}`;
    case "follow": return `${actor} a commencé à te suivre`;
    case "referral_join": return `🎉 ${actor} a rejoint ONVM grâce à toi`;
    case "group_join_request": return `🔒 ${actor} veut rejoindre ${m.group_name || "ton cercle privé"}`;
    case "group_role": return m.role === "admin" ? `👑 ${actor} t’a nommé(e) admin de ${m.group_name || "son cercle"}` : `🛡️ ${actor} t’a nommé(e) modérateur de ${m.group_name || "son cercle"}`;
    case "group_join_accepted": return `✅ Tu fais maintenant partie de ${m.group_name || "ce cercle"}`;
    case "scheduled_failed": return `⏰ Ton envoi programmé n’a pas pu partir`;
    case "friend_story":
    case "friend_moment":
    case "friend_back":
      return m.text || `${actor} a du nouveau pour toi`;
    default: return `${actor} a interagi avec ton contenu`;
  }
}

function ago(value) {
  const s = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  if (s < 60) return "à l’instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(value).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" });
}

function sectionOf(value) {
  const d = new Date(value);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Aujourd’hui";
  if (now - d < 7 * 86400000) return "Cette semaine";
  return "Plus tôt";
}

function photoUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, `${apiUrl}/`);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function Avatar({ src, ring, size = 46 }) {
  const photo = photoUrl(src);
  const img = (
    <span className="nf-av" style={{ width: size, height: size }}>
      <img src="/default-profile.svg" alt="" aria-hidden="true" />
      {photo && <img src={photo} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    </span>
  );
  return ring ? <span className="nf-ring">{img}</span> : img;
}

// Ligne qu'on peut glisser vers la gauche : « Lu » ou « Couper »
function SwipeRow({ children, onRead, onMute, canMute }) {
  const [dx, setDx] = useState(0);
  const start = useRef(null);
  const OPEN = canMute ? -156 : -78;
  return (
    <div className="nf-swipe">
      <div className="nf-swipe__back">
        {canMute && <button type="button" className="is-mute" onClick={() => { setDx(0); onMute(); }}>🔕<br />Couper</button>}
        <button type="button" className="is-read" onClick={() => { setDx(0); onRead(); }}>✓<br />Lu</button>
      </div>
      <div
        className="nf-swipe__front"
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? "none" : "transform .3s cubic-bezier(.2,1,.3,1)" }}
        onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, base: dx, lock: null }; }}
        onTouchMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.touches[0].clientX - s.x;
          const my = e.touches[0].clientY - s.y;
          if (s.lock == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) s.lock = Math.abs(mx) > Math.abs(my) ? "x" : "y";
          if (s.lock === "x") setDx(Math.max(OPEN - 30, Math.min(0, s.base + mx)));
        }}
        onTouchEnd={() => {
          start.current = null;
          setDx((v) => (v < OPEN / 2 ? OPEN : 0));
        }}
        onClickCapture={(e) => { if (dx !== 0) { e.stopPropagation(); e.preventDefault(); setDx(0); } }}
      >
        {children}
      </div>
    </div>
  );
}

export default function Notifications() {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [toast, setToast] = useState("");
  const [followed, setFollowed] = useState({});
  const user = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
  }, []);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId || document.hidden) return;
    try {
      const r = await fetch(`${apiUrl}/api/notifications/${userId}`, { headers: auth(), cache: "no-store" });
      if (r.status === 401) throw new Error("Reconnecte-toi pour voir tes notifications.");
      const data = await r.json();
      if (!Array.isArray(data)) throw new Error("Réponse inattendue du serveur.");
      setList(data);
      setError("");
    } catch (e) {
      setError(e.message || "Impossible d’actualiser les notifications.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) { setLoading(false); setError("Connecte-toi pour consulter tes notifications."); return undefined; }
    load();
    const t = window.setInterval(load, 15000);
    document.addEventListener("visibilitychange", load);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [userId, load]);

  const flash = (msg) => { setToast(msg); window.setTimeout(() => setToast(""), 2200); };

  const markRead = async (ids) => {
    setList((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, is_read: true } : n)));
    await Promise.all(ids.map((id) => fetch(`${apiUrl}/api/notifications/${id}/read`, { method: "PUT", headers: auth() }).catch(() => null)));
  };
  const readAll = async () => {
    setList((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await fetch(`${apiUrl}/api/notif-plus/read-all`, { method: "POST", headers: auth() }).catch(() => null);
  };
  const mute = async (item) => {
    await fetch(`${apiUrl}/api/notif-plus/mute/${item.actor_id}`, { method: "POST", headers: { ...auth(), "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    markRead(item.ids);
    flash(`🔕 Tu ne seras plus alerté(e) par ${item.actor_username}`);
  };
  const followBack = async (item) => {
    setFollowed((f) => ({ ...f, [item.actor_id]: true }));
    await fetch(`${apiUrl}/api/users/follow`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({ followerId: userId, followingId: item.actor_id }),
    }).catch(() => null);
  };
  const open = (item) => {
    markRead(item.ids.filter((id) => !list.find((n) => n.id === id)?.is_read));
    if (item.target) navigate(item.target);
  };

  // Filtre + regroupement des « j'aime » (« Koffi, Ama et 12 autres »)
  const sections = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter);
    const shown = list.filter((n) => !f?.types || f.types.includes(n.type) || (filter === "circles" && n.metadata?.group_id));
    const items = [];
    const groups = new Map();
    shown.forEach((n) => {
      const sec = sectionOf(n.created_at);
      if (GROUPABLE.includes(n.type) && n.target) {
        const key = `${sec}|${n.type}|${n.target}`;
        const g = groups.get(key);
        if (g) {
          g.ids.push(n.id);
          if (!g.people.some((p) => p.id === n.actor_id)) g.people.push({ id: n.actor_id, name: n.actor_username, photo: n.actor_photo });
          if (!n.is_read) g.is_read = false;
          return;
        }
        const ng = { ...n, sec, ids: [n.id], people: [{ id: n.actor_id, name: n.actor_username, photo: n.actor_photo }] };
        groups.set(key, ng);
        items.push(ng);
        return;
      }
      items.push({ ...n, sec, ids: [n.id], people: [] });
    });
    const out = [];
    items.forEach((it) => {
      let s = out.find((x) => x.title === it.sec);
      if (!s) { s = { title: it.sec, items: [] }; out.push(s); }
      s.items.push(it);
    });
    return out;
  }, [list, filter]);

  const unread = list.filter((n) => !n.is_read).length;

  const renderItem = (it, i) => {
    const m = it.metadata || {};
    if (it.type === "digest" || it.type === "admin") {
      return (
        <button type="button" key={it.id} className={`nf-card ${it.type === "admin" ? "is-admin" : ""}`} style={{ animationDelay: `${Math.min(i, 10) * 0.05}s` }} onClick={() => open(it)}>
          <span className="nf-card__kicker">{it.type === "admin" ? "📣 ONVM" : "☀️ TON RÉSUMÉ DU MATIN"}</span>
          {it.type === "admin" && <strong className="nf-card__title">{m.title}</strong>}
          <span className="nf-card__text">{m.text}</span>
          <small>{ago(it.created_at)}</small>
        </button>
      );
    }
    const many = it.people.length > 1;
    const names = !many
      ? null
      : it.people.length === 2
        ? `${it.people[0].name} et ${it.people[1].name}`
        : `${it.people[0].name}, ${it.people[1].name} et ${it.people.length - 2} autre${it.people.length > 3 ? "s" : ""}`;
    const isStory = it.type === "friend_story" || it.type === "friend_moment";
    const snippet = ["reply_comment", "mention", "comment_publication", "comment_story", "message"].includes(it.type) && m.snippet && !/^\[/.test(m.snippet) ? m.snippet : null;
    return (
      <SwipeRow key={it.id} onRead={() => markRead(it.ids)} onMute={() => mute(it)} canMute={Boolean(it.actor_id) && it.actor_id !== userId}>
        <div role="button" tabIndex={0} className={`nf-it ${it.is_read ? "" : "is-new"}`} style={{ animationDelay: `${Math.min(i, 10) * 0.05}s` }} onClick={() => open(it)} onKeyDown={(e) => e.key === "Enter" && open(it)}>
          {many ? (
            <span className="nf-stack">
              <Avatar src={it.people[0].photo} size={34} />
              <Avatar src={it.people[1].photo} size={34} />
            </span>
          ) : (
            <Avatar src={it.actor_photo} ring={isStory} />
          )}
          <span className="nf-it__tx">
            <span>{textFor(it, names)}</span>
            {snippet && <span className="nf-it__quote">« {snippet.slice(0, 90)} »</span>}
            <small>{ago(it.created_at)}</small>
          </span>
          {isStory && <span className="nf-btn">Voir</span>}
          {it.type === "follow" && !followed[it.actor_id] && (
            <button type="button" className="nf-btn" onClick={(e) => { e.stopPropagation(); followBack(it); }}>Suivre aussi</button>
          )}
          {it.type === "follow" && followed[it.actor_id] && <span className="nf-btn is-done">✓ Suivi</span>}
          {it.type === "friend_back" && <span className="nf-btn is-soft">👋 Coucou</span>}
        </div>
      </SwipeRow>
    );
  };

  let idx = 0;
  return (
    <div className="nf">
      <header className="nf-hd">
        <h1>Notifications</h1>
        {unread > 0 && <button type="button" className="nf-hd__all" onClick={readAll}>Tout lire</button>}
        <button type="button" className="nf-hd__ic" aria-label="Réglages des notifications" onClick={() => navigate("/notifications/reglages")}>⚙️</button>
      </header>

      <div className="nf-chips" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? "is-on" : ""} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>

      <NotifBanner />
      {error && <p role="alert" className="nf-err">{error}</p>}

      {loading ? (
        <div className="nf-skel">{[0, 1, 2, 3].map((k) => <span key={k} />)}</div>
      ) : !sections.length ? (
        !error && (
          <div className="nf-empty">
            <span>🔔</span>
            <b>Rien pour l’instant</b>
            <p>Quand tes amis publient, te répondent ou te suivent, tu le verras ici.</p>
          </div>
        )
      ) : (
        sections.map((s) => (
          <section key={s.title}>
            <h2 className="nf-sec">{s.title}</h2>
            {s.items.map((it) => renderItem(it, idx++))}
          </section>
        ))
      )}

      {toast && <div className="nf-toast">{toast}</div>}
      <BottomNav />
    </div>
  );
}
