import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NotifBanner } from "./NotifReminder";
import "./NotifSettings.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const ROWS = [
  { k: "stories", e: "📸", t: "Stories et moments de mes amis", s: "Un petit mot doux quand ils publient" },
  { k: "close_only", e: "⭐", t: "Seulement mes amis proches", s: "Pour les stories : seulement ceux de ta liste « Amis proches »", dep: "stories" },
  { k: "messages", e: "💬", t: "Messages et cercles", s: "" },
  { k: "likes", e: "❤️", t: "J’aime et réactions", s: "Regroupés : « Koffi et 12 autres »" },
  { k: "friends", e: "👋", t: "Nouveaux abonnés et amis qui reviennent", s: "" },
  { k: "digest", e: "☀️", t: "Résumé du matin", s: "Un récap chaque matin à 8 h" },
];
const hours = Array.from({ length: 24 }, (_, h) => h);

export default function NotifSettings() {
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState(null);
  const [mutes, setMutes] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/api/notif-plus/prefs`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Réglages indisponibles."))))
      .then((d) => { setPrefs(d.prefs); setMutes(d.mutes || []); })
      .catch((e) => setError(e.message));
    fetch(`${API}/api/premium/me`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setAdmin(Boolean(d?.admin)))
      .catch(() => {});
  }, []);

  const save = async (patch) => {
    setPrefs((p) => ({ ...p, ...patch }));
    try {
      const r = await fetch(`${API}/api/notif-plus/prefs`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify(patch),
      });
      if (!r.ok) throw new Error();
    } catch {
      setError("Le réglage n’a pas pu être enregistré.");
    }
  };

  const unmute = async (u) => {
    setMutes((m) => m.filter((x) => x.id !== u.id));
    await fetch(`${API}/api/notif-plus/mute/${u.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({ mute: false }),
    }).catch(() => null);
  };

  const Toggle = ({ on, onClick, disabled }) => (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className={`ns-tg ${on ? "is-on" : ""}`} onClick={onClick}><i /></button>
  );

  return (
    <main className="ns">
      <header className="ns-hd">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">‹</button>
        <h1>Notifications</h1>
      </header>
      <NotifBanner />
      {error && <p className="ns-err">{error}</p>}
      {!prefs ? (
        <div className="ns-skel" />
      ) : (
        <>
          <section className="ns-grp">
            {ROWS.map((r, i) => {
              const disabled = r.dep && !prefs[r.dep];
              return (
                <div key={r.k} className={`ns-rw ${disabled ? "is-off" : ""}`} style={{ animationDelay: `${i * 0.04}s` }}>
                  <span className="ns-e">{r.e}</span>
                  <span className="ns-t">{r.t}{r.s && <small>{r.s}</small>}</span>
                  <Toggle on={Boolean(prefs[r.k])} disabled={disabled} onClick={() => save({ [r.k]: !prefs[r.k] })} />
                </div>
              );
            })}
          </section>
          {prefs.close_only && prefs.stories && (
            <button type="button" className="ns-link" onClick={() => navigate("/create-story")}>Gérer ma liste « Amis proches » →</button>
          )}

          <section className="ns-grp">
            <div className="ns-rw">
              <span className="ns-e">🌙</span>
              <span className="ns-t">Heures calmes<small>{prefs.quiet ? `Rien ne sonne de ${prefs.quiet_from} h à ${prefs.quiet_to} h` : "Le téléphone peut sonner à toute heure"}</small></span>
              <Toggle on={Boolean(prefs.quiet)} onClick={() => save({ quiet: !prefs.quiet })} />
            </div>
            {prefs.quiet && (
              <div className="ns-rw ns-hours">
                <label>De
                  <select value={prefs.quiet_from} onChange={(e) => save({ quiet_from: Number(e.target.value) })}>
                    {hours.map((h) => <option key={h} value={h}>{h} h</option>)}
                  </select>
                </label>
                <label>à
                  <select value={prefs.quiet_to} onChange={(e) => save({ quiet_to: Number(e.target.value) })}>
                    {hours.map((h) => <option key={h} value={h}>{h} h</option>)}
                  </select>
                </label>
                <small>Les notifications restent visibles dans l’appli, sans sonner.</small>
              </div>
            )}
          </section>

          <section className="ns-grp">
            <div className="ns-rw"><span className="ns-e">🔕</span><span className="ns-t">Personnes en sourdine<small>{mutes.length ? "Elles ne te notifient plus" : "Glisse une notification vers la gauche puis « Couper »"}</small></span></div>
            {mutes.map((u) => (
              <div key={u.id} className="ns-rw ns-mute">
                <span className="ns-t">{u.username}</span>
                <button type="button" onClick={() => unmute(u)}>Réactiver</button>
              </div>
            ))}
          </section>

          {admin && (
            <button type="button" className="ns-admin" onClick={() => navigate("/admin-notifications")}>📣 Administration : créer une notification</button>
          )}
        </>
      )}
    </main>
  );
}
