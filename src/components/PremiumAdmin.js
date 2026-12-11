// Administration Premium : créditer un portefeuille (recharge Mobile Money
// reçue), corriger un solde, offrir des jours de Premium.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiSearch } from "react-icons/fi";
import { fcfa } from "../utils/premium";
import "./Lot1.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

export default function PremiumAdmin() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState([]);
  const [denied, setDenied] = useState(false);
  const [pick, setPick] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("Wave");
  const [days, setDays] = useState("30");
  const [msg, setMsg] = useState("");

  const search = async (term) => {
    const r = await fetch(`${API}/api/premium/admin/users?q=${encodeURIComponent(term)}`, { headers: auth() });
    if (r.status === 403) { setDenied(true); return; }
    setUsers(r.ok ? await r.json() : []);
  };

  useEffect(() => {
    const t = setTimeout(() => search(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const post = async (path, body, ok) => {
    setMsg("");
    const r = await fetch(`${API}/api/premium/admin/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify(body),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg(out.error || "Action impossible."); return; }
    setMsg(ok(out));
    search(q);
  };

  if (denied) {
    return <main className="l1-page"><p className="l1-muted" style={{ padding: 40 }}>Réservé à l’administration ONVM.</p></main>;
  }

  return (
    <main className="l1-page">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Premium · administration</h1>
      </header>
      <div className="l1-search">
        <FiSearch />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom d’utilisateur" />
      </div>
      {msg && <p className="l1-tip">{msg}</p>}

      {pick && (
        <section className="l1-card">
          <b>@{pick.username}</b>
          <small className="pp-muted" style={{ display: "block", color: "#8d8d96" }}>
            Solde : {fcfa(pick.balance)} · {pick.premium ? "👑 Premium" : "Gratuit"}
          </small>
          <input className="l1-input" inputMode="numeric" placeholder="Montant en F (ex. 2000, ou -500 pour corriger)" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d-]/g, ""))} />
          <input className="l1-input" placeholder="Moyen (Wave, Orange Money…)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="l1-actions" style={{ padding: "8px 0 0" }}>
            <button
              type="button"
              className="is-primary"
              onClick={() => {
                const n = Number(amount);
                if (!n) { setMsg("Écris un montant."); return; }
                if (!window.confirm(`${n > 0 ? "Créditer" : "Retirer"} ${fcfa(Math.abs(n))} ${n > 0 ? "à" : "de"} @${pick.username} ?`)) return;
                post("credit", { userId: pick.id, amount: n, note }, (out) => {
                  setPick({ ...pick, balance: out.balance });
                  setAmount("");
                  return `Nouveau solde de @${pick.username} : ${fcfa(out.balance)}`;
                });
              }}
            >
              Valider le montant
            </button>
          </div>
          <div className="l1-row" style={{ marginTop: 10 }}>
            <span>Offrir du Premium</span>
            <input className="l1-input" style={{ width: 80, marginTop: 0 }} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/[^\d-]/g, ""))} />
            <span style={{ flex: "none" }}>jours</span>
          </div>
          <div className="l1-actions" style={{ padding: "4px 0 0" }}>
            <button
              type="button"
              onClick={() => post("premium", { userId: pick.id, days: Number(days) }, (out) => {
                setPick({ ...pick, premium: true });
                return `👑 @${pick.username} est Premium jusqu’au ${new Date(out.expiresAt).toLocaleDateString("fr-FR")}`;
              })}
            >
              👑 Offrir {days || 0} jours
            </button>
          </div>
        </section>
      )}

      <ul className="l1-board">
        {users.map((u) => (
          <li key={u.id} className={pick?.id === u.id ? "is-me" : ""} onClick={() => setPick(u)} style={{ cursor: "pointer" }}>
            <span className="l1-face" style={{ width: 34, height: 34 }}>{(u.username || "O")[0].toUpperCase()}</span>
            <span>{u.username}{u.premium ? " 👑" : ""}</span>
            <em>{fcfa(u.balance)}</em>
          </li>
        ))}
      </ul>
    </main>
  );
}
