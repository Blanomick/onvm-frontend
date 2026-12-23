// Envois programmés : choisir l'heure, puis le serveur envoie tout seul.
import { useBackClose } from "./backButton";
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./schedule.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

export async function scheduleSend({ kind, body, sendAt, preview }) {
  const res = await fetch(`${API}/api/scheduled`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ kind, body, sendAt: new Date(sendAt).toISOString(), preview }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || "Programmation impossible.");
  window.dispatchEvent(new CustomEvent("onvm:scheduled"));
  return out;
}

export async function listScheduled(params = {}) {
  const q = new URLSearchParams(params);
  const res = await fetch(`${API}/api/scheduled?${q}`, { headers: auth() });
  if (!res.ok) return [];
  return res.json();
}

export async function cancelScheduled(id) {
  const res = await fetch(`${API}/api/scheduled/${id}`, { method: "DELETE", headers: auth() });
  window.dispatchEvent(new CustomEvent("onvm:scheduled"));
  return res.ok;
}

export async function moveScheduled(id, sendAt) {
  const res = await fetch(`${API}/api/scheduled/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ sendAt: sendAt === "now" ? "now" : new Date(sendAt).toISOString() }),
  });
  window.dispatchEvent(new CustomEvent("onvm:scheduled"));
  return res.ok;
}

export function whenLabel(date) {
  const d = new Date(date);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `aujourd’hui à ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `demain à ${time}`;
  return `${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} à ${time}`;
}

function toLocalInput(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function at(hours, minutes = 0, addDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

// Feuille « Programmer l'envoi »
export function ScheduleSheet({ title = "Programmer l’envoi", what = "le message", onClose, onConfirm }) {
  useBackClose(() => onClose?.());
  const presets = useMemo(() => {
    const now = new Date();
    const list = [["Dans 1 heure", new Date(now.getTime() + 3600 * 1000)]];
    const tonight = at(20);
    if (tonight > new Date(now.getTime() + 15 * 60000)) list.push(["Ce soir à 20 h", tonight]);
    list.push(["Demain à 8 h", at(8, 0, 1)]);
    list.push(["Demain à 12 h", at(12, 0, 1)]);
    return list;
  }, []);
  const [value, setValue] = useState(() => toLocalInput(new Date(Date.now() + 3600 * 1000)));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const confirm = async (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) { setError("Choisis une date et une heure."); return; }
    if (date.getTime() < Date.now() + 60 * 1000) { setError("Choisis une heure dans le futur (au moins dans 1 minute)."); return; }
    setBusy(true);
    setError("");
    try {
      await onConfirm(date);
    } catch (e) {
      setError(e.message || "Programmation impossible.");
      setBusy(false);
    }
  };

  return createPortal(
    <div className="sch-root" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section className="sch-sheet" role="dialog" aria-label={title}>
        <span className="sch-grip" />
        <h3>⏰ {title}</h3>
        <p className="sch-sub">ONVM enverra {what} tout seul, même si ton téléphone est éteint.</p>
        <div className="sch-presets">
          {presets.map(([label, d]) => (
            <button key={label} type="button" disabled={busy} onClick={() => confirm(d)}>
              <b>{label}</b>
              <small>{whenLabel(d)}</small>
            </button>
          ))}
        </div>
        <label className="sch-custom">
          <span>Ou choisis le jour et l’heure</span>
          <input
            type="datetime-local"
            value={value}
            min={toLocalInput(new Date(Date.now() + 60 * 1000))}
            onChange={(e) => { setValue(e.target.value); setError(""); }}
          />
        </label>
        {error && <p className="sch-error">{error}</p>}
        <div className="sch-actions">
          <button type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="button" className="is-primary" disabled={busy} onClick={() => confirm(new Date(value))}>
            {busy ? "Programmation…" : "Programmer"}
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
}
