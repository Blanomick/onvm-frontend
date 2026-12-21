// Page ONVM Premium : formules, quota de téléchargements, portefeuille.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";
import { fetchPremiumMe, usePremium, fcfa } from "../utils/premium";
import "./Lot1.css";
import "./PremiumPage.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const TX_ICON = { recharge: "📲", premium: "👑", download: "⬇️", earning: "💰", admin: "🛠️" };

function Bar({ used, free, color }) {
  const pct = free ? Math.min(100, (used / free) * 100) : 0;
  return <div className="pp-bar"><i style={{ width: `${pct}%`, background: used >= free ? "#e0245e" : color }} /></div>;
}

export default function PremiumPage() {
  const navigate = useNavigate();
  const me = usePremium();
  const [plan, setPlan] = useState("month");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [history, setHistory] = useState(null);

  useEffect(() => {
    fetchPremiumMe(true);
    fetch(`${API}/api/premium/history`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : []))
      .then(setHistory)
      .catch(() => setHistory([]));
  }, []);

  if (!localStorage.getItem("token")) {
    return <main className="l1-page"><p className="l1-muted" style={{ padding: 40 }}>Connecte-toi pour voir ONVM Premium.</p></main>;
  }

  const prices = me?.prices || { month: 2000, year: 18000, freeImages: 20, freeVideos: 10, priceImage: 50, priceVideo: 100 };
  const active = me?.premium?.active;
  const price = plan === "year" ? prices.year : prices.month;
  const q = me?.quota;
  const resetDay = (() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  })();

  const subscribe = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`${API}/api/premium/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ plan }),
      });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || "Abonnement impossible.");
      setMsg("👑 Bienvenue dans ONVM Premium !");
      fetchPremiumMe(true);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleRenew = async () => {
    await fetch(`${API}/api/premium/auto-renew`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify({ on: !me?.premium?.autoRenew }),
    });
    fetchPremiumMe(true);
  };

  return (
    <main className="l1-page pp">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>ONVM Premium</h1>
      </header>

      <section className="pp-hero">
        <div className="pp-hero__crown">👑</div>
        {active ? (
          <>
            <b>Tu es Premium</b>
            <p>
              Jusqu’au {new Date(me.premium.expiresAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
            </p>
            {["month", "year"].includes(me.premium.plan) && (
              <button type="button" className="pp-renew" onClick={toggleRenew}>
                Renouvellement automatique : <strong>{me.premium.autoRenew ? "activé" : "désactivé"}</strong>
              </button>
            )}
          </>
        ) : (
          <>
            <b>Tout voir, tout garder</b>
            <p>Débloque les photos et vidéos des comptes Premium et télécharge sans limite.</p>
          </>
        )}
        <div className="pp-plans">
          <button type="button" className={plan === "month" ? "is-on" : ""} onClick={() => setPlan("month")}>
            <small>Mensuel</small>
            <strong>{fcfa(prices.month)}</strong>
            <em>par mois</em>
          </button>
          <button type="button" className={`is-gold ${plan === "year" ? "is-on" : ""}`} onClick={() => setPlan("year")}>
            {prices.year < prices.month * 12 && (
              <span className="pp-save">−{Math.round((1 - prices.year / (prices.month * 12)) * 100)} %</span>
            )}
            <small>Annuel</small>
            <strong>{fcfa(prices.year)}</strong>
            <em>soit {fcfa(Math.round(prices.year / 12))}/mois</em>
          </button>
        </div>
      </section>

      <section className="pp-table">
        <div className="pp-row pp-row--head"><span /><span>Gratuit</span><span className="is-gold">Premium</span></div>
        <div className="pp-row"><span>Lire les textes Premium</span><span className="ok">✓</span><span className="ok">✓</span></div>
        <div className="pp-row"><span>Photos et vidéos Premium</span><span className="no">—</span><span className="ok">✓</span></div>
        <div className="pp-row"><span>Images téléchargées / mois</span><span>{prices.freeImages}</span><span>∞</span></div>
        <div className="pp-row"><span>Vidéos téléchargées / mois</span><span>{prices.freeVideos}</span><span>∞</span></div>
        <div className="pp-row"><span>Au-delà</span><span>{prices.priceImage} F / {prices.priceVideo} F</span><span>Inclus</span></div>
      </section>

      {q && !active && (
        <section className="l1-card">
          <b>Tes téléchargements gratuits</b>
          <small className="pp-muted">Remis à zéro le {resetDay}</small>
          <div className="pp-quota"><span>🎬 Vidéos</span><Bar used={q.videos.used} free={q.videos.free} color="#7c5cff" /><b>{q.videos.used}/{q.videos.free}</b></div>
          <div className="pp-quota"><span>🖼️ Images</span><Bar used={q.images.used} free={q.images.free} color="#7c5cff" /><b>{q.images.used}/{q.images.free}</b></div>
        </section>
      )}

      <section className="pp-wallet">
        <div>
          <small>Mon portefeuille</small>
          <b>{fcfa(me?.balance)}</b>
        </div>
        <span>👛</span>
      </section>
      <section className="l1-card">
        <b>Recharger mon portefeuille</b>
        <p className="pp-muted pp-p">
          {prices.rechargeInfo ||
            "Envoie le montant par Orange Money, MTN, Moov ou Wave à l’équipe ONVM, en indiquant ton nom d’utilisateur. Ton solde est crédité dès réception."}
        </p>
      </section>

      {msg && <p className="l1-tip">{msg}</p>}

      <div className="pp-cta">
        {active ? (
          <button type="button" className="pp-gold" disabled={busy} onClick={subscribe}>
            {busy ? "Paiement…" : `Prolonger · ${fcfa(price)}`}
          </button>
        ) : (
          <button type="button" className="pp-gold" disabled={busy} onClick={subscribe}>
            {busy ? "Paiement…" : `Payer ${fcfa(price)} avec mon portefeuille`}
          </button>
        )}
        <small>Solde : {fcfa(me?.balance)}{(me?.balance || 0) < price ? " · recharge d’abord ton portefeuille" : ""}</small>
      </div>

      <h2 className="l1-h2">Derniers mouvements</h2>
      <ul className="pp-tx">
        {history === null && <li className="l1-muted">Chargement…</li>}
        {history && !history.length && <li className="l1-muted">Aucun mouvement pour l’instant.</li>}
        {(history || []).map((t) => (
          <li key={t.id}>
            <span className="pp-tx__icon">{TX_ICON[t.type] || "•"}</span>
            <div>
              <b>{t.label || t.type}</b>
              <small>{new Date(t.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
            </div>
            <strong className={t.amount >= 0 ? "is-plus" : "is-minus"}>{t.amount >= 0 ? "+ " : "− "}{fcfa(Math.abs(t.amount))}</strong>
          </li>
        ))}
      </ul>

      {me?.admin && (
        <>
          <button type="button" className="l1-link" onClick={() => navigate("/admin-premium")}>🛠️ Administration : recharger un compte</button>
          <button type="button" className="l1-link" onClick={() => navigate("/admin-notifications")}>📣 Administration : créer une notification</button>
        </>
      )}
    </main>
  );
}
