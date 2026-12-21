import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./AdminNotifications.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const TARGETS = [
  { id: "all", label: "Tout le monde" },
  { id: "commune", label: "Une commune", needs: "Nom de la commune (ex. Yopougon)" },
  { id: "new", label: "Nouveaux inscrits (7 j)" },
  { id: "premium", label: "Premium" },
  { id: "inactive", label: "Inactifs depuis 7 j" },
  { id: "user", label: "Une personne", needs: "Nom d’utilisateur" },
];
const LINKS = [
  { id: "home", label: "🏠 L’accueil" },
  { id: "moment", label: "📸 Créer un moment" },
  { id: "story", label: "✨ Créer une story" },
  { id: "videos", label: "🎬 Les vidéos" },
  { id: "invite", label: "🎁 Inviter des amis" },
  { id: "premium", label: "👑 Premium" },
  { id: "notifications", label: "🔔 Les notifications" },
];
const STATUS = { pending: "⏳ Programmée", sending: "🚀 En cours", sent: "✅ Envoyée", cancelled: "✕ Annulée" };

// 📣 Page admin : créer, tester, programmer une notification
export default function AdminNotifications() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState("all");
  const [value, setValue] = useState("");
  const [link, setLink] = useState("home");
  const [when, setWhen] = useState("now");
  const [at, setAt] = useState("");
  const [count, setCount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [history, setHistory] = useState([]);
  const [denied, setDenied] = useState(false);
  const timer = useRef(null);

  const payload = () => ({
    title: title.trim(),
    body: body.trim(),
    link,
    target: { type: target, value: value.trim() },
    scheduledAt: when === "later" && at ? new Date(at).toISOString() : null,
  });

  const loadHistory = () =>
    fetch(`${API}/api/notif-plus/admin/history`, { headers: auth() })
      .then((r) => { if (r.status === 403) setDenied(true); return r.ok ? r.json() : null; })
      .then((d) => d && setHistory(d.list || []))
      .catch(() => {});

  useEffect(() => { loadHistory(); }, []);

  // Estimation du nombre de personnes, en direct
  useEffect(() => {
    window.clearTimeout(timer.current);
    const t = TARGETS.find((x) => x.id === target);
    if (t?.needs && !value.trim()) { setCount(0); return undefined; }
    setCount(null);
    timer.current = window.setTimeout(() => {
      fetch(`${API}/api/notif-plus/admin/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ target: { type: target, value: value.trim() } }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setCount(d ? d.count : 0))
        .catch(() => setCount(0));
    }, 400);
    return () => window.clearTimeout(timer.current);
  }, [target, value]);

  const send = async (test) => {
    if (!title.trim() || !body.trim()) { setMsg({ err: true, t: "Il faut un titre et un message." }); return; }
    if (!test && when === "later" && !at) { setMsg({ err: true, t: "Choisis la date et l’heure d’envoi." }); return; }
    if (!test && !window.confirm(when === "later" ? `Programmer cette notification pour ${count ?? "?"} personnes ?` : `Envoyer maintenant à ${count ?? "?"} personnes ?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`${API}/api/notif-plus/admin/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ ...payload(), test }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error || "Envoi impossible.");
      if (test) setMsg({ t: "📱 Test envoyé sur ton téléphone." });
      else {
        setMsg({ t: d.broadcast?.status === "pending" ? "⏳ Notification programmée." : `🚀 Envoyée à ${d.broadcast?.sent_count || 0} personnes.` });
        setTitle(""); setBody("");
        loadHistory();
      }
    } catch (e) {
      setMsg({ err: true, t: e.message });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (b) => {
    await fetch(`${API}/api/notif-plus/admin/${b.id}`, { method: "DELETE", headers: auth() }).catch(() => null);
    loadHistory();
  };

  if (denied) {
    return <main className="an"><p className="an-denied">Cette page est réservée à l’administration ONVM.</p></main>;
  }
  const needs = TARGETS.find((x) => x.id === target)?.needs;

  return (
    <main className="an">
      <header className="an-hd">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">‹</button>
        <h1>Nouvelle notification</h1>
      </header>

      <label className="an-fld"><span>TITRE</span>
        <input maxLength={120} placeholder="🎄 Joyeux Noël, la famille ONVM !" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="an-fld"><span>MESSAGE <em>{body.length}/300</em></span>
        <textarea maxLength={300} rows={3} placeholder="Partage ton plus beau moment de Noël 🎁" value={body} onChange={(e) => setBody(e.target.value)} />
      </label>

      <div className="an-fld"><span>QUI LA REÇOIT ?</span>
        <div className="an-chips">
          {TARGETS.map((t) => (
            <button key={t.id} type="button" className={target === t.id ? "is-on" : ""} onClick={() => { setTarget(t.id); setValue(""); }}>{t.label}</button>
          ))}
        </div>
        {needs && <input className="an-sub" placeholder={needs} value={value} onChange={(e) => setValue(e.target.value)} />}
      </div>

      <label className="an-fld"><span>EN TOUCHANT, ON OUVRE</span>
        <select value={link} onChange={(e) => setLink(e.target.value)}>
          {LINKS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
      </label>

      <div className="an-fld"><span>QUAND ?</span>
        <div className="an-chips">
          <button type="button" className={when === "now" ? "is-on" : ""} onClick={() => setWhen("now")}>Maintenant</button>
          <button type="button" className={when === "later" ? "is-on" : ""} onClick={() => setWhen("later")}>📅 Programmer</button>
        </div>
        {when === "later" && <input className="an-sub" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />}
      </div>

      <div className="an-prev">
        <div className="an-prev__k">APERÇU SUR LE TÉLÉPHONE</div>
        <div className="an-pn" key={`${title}|${body}`}>
          <span className="an-pn__ap">onvm</span>
          <div className="an-pn__bd">
            <div className="an-pn__tw"><b>{title || "Titre de la notification"}</b><span>maintenant</span></div>
            {body || "Ton message apparaîtra ici."}
          </div>
        </div>
      </div>

      <div className="an-cnt"><span className="an-pulse" />Ira à <b>{count == null ? "…" : count.toLocaleString("fr-FR")}</b> personne{count === 1 ? "" : "s"}</div>
      {msg && <p className={`an-msg ${msg.err ? "is-err" : ""}`}>{msg.t}</p>}
      <div className="an-send">
        <button type="button" className="is-a" disabled={busy} onClick={() => send(true)}>Me l’envoyer en test</button>
        <button type="button" className="is-b" disabled={busy || !count} onClick={() => send(false)}>{busy ? "…" : when === "later" ? "Programmer ⏳" : "Envoyer 🚀"}</button>
      </div>

      <h2 className="an-h2">Historique</h2>
      {!history.length && <p className="an-muted">Aucune notification envoyée pour l’instant.</p>}
      {history.map((b) => (
        <div key={b.id} className="an-hist">
          <div>
            <b>{b.title}</b>
            <small>{b.body}</small>
            <small className="an-hist__meta">
              {STATUS[b.status] || b.status}
              {b.status === "sent" && ` · ${b.sent_count} reçues · ${b.opened} ouvertes`}
              {b.status === "pending" && b.scheduled_at && ` · ${new Date(b.scheduled_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}
            </small>
          </div>
          {b.status === "pending" && <button type="button" onClick={() => cancel(b)}>Annuler</button>}
        </div>
      ))}
    </main>
  );
}
