import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiPhone, FiSearch, FiMessageCircle, FiBookOpen } from "react-icons/fi";
import ProfileAvatar from "./ProfileAvatar";
import "./Contacts.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};
const native = () => (typeof window !== "undefined" && window.OnvmNative && typeof window.OnvmNative.contacts === "function" ? window.OnvmNative : null);

// Ouvre (ou crée) la discussion avec quelqu'un
export async function openChatWith(me, other, navigate) {
  const res = await fetch(`${API}/api/conversations/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ sender_id: me.id, receiver_id: other.id }),
  });
  const convo = await res.json().catch(() => null);
  if (convo?.id) navigate(`/chat/${convo.id}`);
}

// 📒 Mes contacts sur ONVM, comme WhatsApp : on retrouve ses proches par leur numéro
export default function Contacts({ user }) {
  const navigate = useNavigate();
  const [mine, setMine] = useState(null); // { phone, discoverable }
  const [phoneInput, setPhoneInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [found, setFound] = useState(null); // contacts trouvés sur ONVM
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [lookup, setLookup] = useState(undefined);
  const bridge = native();

  useEffect(() => {
    fetch(`${API}/api/phone/me`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setMine(d))
      .catch(() => {});
  }, []);

  const sync = useCallback(async () => {
    const b = native();
    if (!b) return;
    setSyncing(true);
    setError("");
    try {
      const list = JSON.parse(b.contacts() || "[]").map((c) => ({ name: c.n, phone: c.p }));
      const r = await fetch(`${API}/api/phone/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ contacts: list }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error || "Impossible de vérifier tes contacts.");
      setFound(d.users || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setSyncing(false);
    }
  }, []);

  // Déjà autorisé : on charge tout de suite
  useEffect(() => {
    try {
      if (bridge && bridge.hasContacts()) sync();
    } catch { /* ancienne version de l'appli */ }
  }, [bridge, sync]);

  const askAccess = () => {
    const b = native();
    if (!b) return;
    try {
      b.askContacts();
    } catch { return; }
    // La réponse arrive quand la personne touche « Autoriser »
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      let ok = false;
      try { ok = b.hasContacts(); } catch { ok = false; }
      if (ok) {
        window.clearInterval(timer);
        sync();
      } else if (tries > 60) window.clearInterval(timer);
    }, 500);
  };

  const savePhone = async (patch) => {
    setSaving(true);
    setError("");
    try {
      const r = await fetch(`${API}/api/phone/me`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify(patch),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error || "Enregistrement impossible.");
      setMine(d);
      setPhoneInput("");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const search = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setLookup(null);
    try {
      const r = await fetch(`${API}/api/phone/lookup?q=${encodeURIComponent(q.trim())}`, { headers: auth() });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error || "Recherche impossible.");
      setLookup(d.user || false);
    } catch (err) {
      setLookup(undefined);
      setError(err.message);
    }
  };

  const Row = ({ u }) => (
    <div className="onvm-contacts__row">
      <ProfileAvatar src={u.profilePicture} name={u.username} size={46} />
      <div>
        <b>{u.contactName || u.username}</b>
        {u.contactName && <small>@{u.username}</small>}
      </div>
      <button type="button" onClick={() => openChatWith(user, u, navigate)}>
        <FiMessageCircle /> Écrire
      </button>
    </div>
  );

  return (
    <main className="onvm-contacts">
      <header>
        <button type="button" className="onvm-contacts__back" onClick={() => navigate(-1)} aria-label="Retour">
          <FiArrowLeft />
        </button>
        <h1>Mes contacts</h1>
      </header>

      {mine && !mine.phone && (
        <section className="onvm-contacts__card is-accent">
          <b>📱 Ajoute ton numéro</b>
          <p>Ta famille et tes amis qui ont ton numéro pourront te trouver et t’écrire directement.</p>
          <div className="onvm-contacts__field">
            <FiPhone />
            <input type="tel" inputMode="tel" placeholder="07 07 12 34 56" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} />
            <button type="button" disabled={saving || !phoneInput.trim()} onClick={() => savePhone({ phone: phoneInput })}>
              {saving ? "…" : "Ajouter"}
            </button>
          </div>
        </section>
      )}

      {mine?.phone && (
        <section className="onvm-contacts__card">
          <div className="onvm-contacts__mine">
            <div>
              <small>Mon numéro</small>
              <b>{mine.phone}</b>
            </div>
            <button type="button" className="onvm-contacts__link" onClick={() => savePhone({ phone: null })}>Retirer</button>
          </div>
          <label className="onvm-contacts__toggle">
            <span>
              <b>Mes contacts peuvent me trouver</b>
              <small>Ceux qui ont ton numéro te voient sur ONVM. Ton numéro n’est jamais affiché.</small>
            </span>
            <input type="checkbox" checked={mine.discoverable} onChange={(e) => savePhone({ discoverable: e.target.checked })} />
          </label>
        </section>
      )}

      {error && <p className="onvm-contacts__error">{error}</p>}

      <form className="onvm-contacts__search" onSubmit={search}>
        <FiSearch />
        <input type="tel" inputMode="tel" placeholder="Chercher par numéro : 07 07 12 34 56" value={q} onChange={(e) => { setQ(e.target.value); setLookup(undefined); }} />
        <button type="submit">Chercher</button>
      </form>
      <button type="button" className="onvm-contacts__link is-plain" onClick={() => navigate("/search")}>
        Chercher plutôt par nom d’utilisateur →
      </button>
      {lookup === null && <p className="onvm-contacts__muted">Recherche…</p>}
      {lookup === false && <p className="onvm-contacts__muted">Personne sur ONVM avec ce numéro. Invite-la à rejoindre ONVM 😉</p>}
      {lookup && <Row u={lookup} />}

      <section className="onvm-contacts__list">
        <h2>Sur ONVM</h2>
        {!bridge && (
          <p className="onvm-contacts__muted">
            Pour retrouver automatiquement ton répertoire, mets à jour ONVM depuis le Play Store. En attendant, cherche tes proches par leur numéro.
          </p>
        )}
        {bridge && found == null && !syncing && (
          <div className="onvm-contacts__card is-center">
            <FiBookOpen className="onvm-contacts__big" />
            <b>Retrouve tes proches</b>
            <p>ONVM regarde quels numéros de ton répertoire ont un compte. Tes contacts ne sont pas enregistrés.</p>
            <button type="button" className="onvm-contacts__cta" onClick={askAccess}>Autoriser l’accès aux contacts</button>
          </div>
        )}
        {syncing && <p className="onvm-contacts__muted">On cherche tes contacts…</p>}
        {found && found.length === 0 && <p className="onvm-contacts__muted">Aucun de tes contacts n’est encore sur ONVM. Partage ton lien d’invitation !</p>}
        {found && found.map((u) => <Row key={u.id} u={u} />)}
      </section>
    </main>
  );
}
