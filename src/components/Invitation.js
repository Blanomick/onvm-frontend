// Parrainage « invite, grimpe, gagne » : code, partage WhatsApp, paliers,
// classement de la semaine dans ta commune.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import { FiArrowLeft, FiCopy, FiShare2 } from "react-icons/fi";
import "./Lot1.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function abs(url) {
  if (!url) return "";
  return /^https?:\/\//.test(url) ? url : `${API}/${String(url).replace(/^\/+/, "")}`;
}

function Face({ u, size = 34 }) {
  return (
    <span className="l1-face" style={{ width: size, height: size }}>
      {(u.username || "O")[0].toUpperCase()}
      {u.profilePicture && <img src={abs(u.profilePicture)} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
    </span>
  );
}

const Invitation = ({ currentUser }) => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    if (!currentUser?.id) return;
    fetch(`${API}/api/referral/stats/${currentUser.id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError("Impossible de charger ton parrainage pour l’instant."));
  }, [currentUser?.id]);

  if (!currentUser) return null;

  const link = data?.link || "";
  const message = `Rejoins-moi sur ONVM, le réseau social d’ici 🇨🇮 ! Inscris-toi avec mon code ${data?.code || ""} : ${link}`;
  const copy = () => {
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "ONVM", text: message, url: link }); return; } catch { /* annulé */ }
    }
    copy();
  };

  const total = data?.total || 0;
  const next = data?.next;
  const prevMin = data?.tier?.min || 0;
  const pct = next ? Math.min(100, ((total - prevMin) / (next.min - prevMin)) * 100) : 100;

  return (
    <main className="l1-page">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Invite tes amis</h1>
      </header>

      <section className="l1-trophy">
        <div className="l1-trophy__icon">{data?.tier?.emoji || "🏆"}</div>
        <b>
          {data?.rank ? `Tu es ${data.rank === 1 ? "1ᵉʳ" : `${data.rank}ᵉ`} cette semaine` : total ? `${total} ami${total > 1 ? "s" : ""} invité${total > 1 ? "s" : ""}` : "Invite ton premier ami"}
        </b>
        <small>
          {next
            ? `Encore ${next.min - total} ami${next.min - total > 1 ? "s" : ""} pour le palier ${next.emoji} ${next.label}`
            : "Tu es Ambassadeur ONVM 🥇 Merci !"}
        </small>
        <div className="l1-bar l1-bar--gold"><i style={{ width: `${pct}%` }} /></div>
        <div className="l1-trophy__tiers">
          <span>{total} invité{total > 1 ? "s" : ""}</span>
          {(data?.tiers || []).map((t) => (
            <span key={t.id} className={total >= t.min ? "is-done" : ""}>{t.emoji} {t.min}</span>
          ))}
        </div>
      </section>

      <section className="l1-card l1-code">
        <div>
          <small>Ton code</small>
          <b>{data?.code || "…"}</b>
        </div>
        <button type="button" onClick={copy}><FiCopy /> {copied ? "Copié" : "Copier"}</button>
        <a className="is-wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </section>

      <div className="l1-actions">
        <button type="button" onClick={share}><FiShare2 /> Partager mon lien</button>
        <button type="button" onClick={() => setShowQr((v) => !v)}>{showQr ? "Cacher le QR code" : "Montrer mon QR code"}</button>
      </div>
      {showQr && link && (
        <div className="l1-qr"><QRCodeCanvas value={link} size={180} /></div>
      )}

      {error && <p className="l1-error">{error}</p>}

      <h2 className="l1-h2">Classement de la semaine{data?.commune ? ` · ${data.commune}` : ""}</h2>
      {data && !data.leaderboard.length && <p className="l1-muted">Personne n’a encore invité cette semaine. Prends la 1ʳᵉ place !</p>}
      <ol className="l1-board">
        {(data?.leaderboard || []).map((u, i) => (
          <li key={u.id} className={Number(u.id) === Number(currentUser.id) ? "is-me" : ""}>
            <b>{["🥇", "🥈", "🥉"][i] || i + 1}</b>
            <Face u={u} />
            <span>{Number(u.id) === Number(currentUser.id) ? "Toi" : u.username}</span>
            <em>{u.n} invité{u.n > 1 ? "s" : ""}</em>
          </li>
        ))}
      </ol>
      <p className="l1-muted">Le classement repart à zéro chaque lundi.</p>

      {data?.recent?.length > 0 && (
        <>
          <h2 className="l1-h2">Ils sont venus grâce à toi</h2>
          <div className="l1-recent">
            {data.recent.map((u) => (
              <button key={u.id} type="button" onClick={() => navigate(`/profile/${u.id}`)}>
                <Face u={u} size={46} />
                <small>{u.username}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
};

export default Invitation;
