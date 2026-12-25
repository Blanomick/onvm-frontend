import React, { useState } from "react";

/*
 * Comptes créés avec l'e-mail comme nom : on demande une seule fois
 * un vrai nom, pour que les autres voient « Koffi Yao » et pas une adresse.
 */
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const LATER_KEY = "onvm_name_prompt_later";

export default function NamePrompt({ user, onUpdated }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [later, setLater] = useState(() => {
    try {
      return Number(sessionStorage.getItem(LATER_KEY) || 0) > 0;
    } catch {
      return false;
    }
  });

  if (!user || !String(user.username || "").includes("@") || later) return null;

  const save = async (e) => {
    e.preventDefault();
    const value = name.trim().replace(/\s+/g, " ");
    if (value.length < 2) {
      setError("Écris ton nom (au moins 2 lettres).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/auth/username`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        },
        body: JSON.stringify({ username: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Impossible d’enregistrer ton nom.");
      if (data.token) localStorage.setItem("token", data.token);
      const next = { ...user, ...(data.user || {}), username: (data.user && data.user.username) || value };
      localStorage.setItem("user", JSON.stringify(next));
      onUpdated?.(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const skip = () => {
    try {
      sessionStorage.setItem(LATER_KEY, "1");
    } catch {
      // pas grave
    }
    setLater(true);
  };

  return (
    <div className="onvm-name-prompt" role="dialog" aria-modal="true" aria-labelledby="onvm-name-title">
      <style>{CSS}</style>
      <form className="onvm-name-card" onSubmit={save}>
        <span className="onvm-name-wave" aria-hidden="true">👋</span>
        <h2 id="onvm-name-title">Comment tu t’appelles ?</h2>
        <p>
          Pour l’instant, les autres voient ton adresse e-mail. Choisis le nom qu’ils verront dans
          les discussions et les groupes.
        </p>
        <label htmlFor="onvm-name-input" className="onvm-name-label">Ton nom</label>
        <input
          id="onvm-name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex. : Koffi Yao"
          maxLength={30}
          autoComplete="name"
          autoFocus
        />
        {error && <p className="onvm-name-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Enregistrement…" : "C’est mon nom"}</button>
        <button type="button" className="is-later" onClick={skip}>Plus tard</button>
      </form>
    </div>
  );
}

const CSS = `
.onvm-name-prompt { position: fixed; inset: 0; z-index: 5000; display: grid; place-items: end center; padding: 16px; background: rgba(15, 10, 30, .45); animation: onvm-name-fade .25s ease both; }
.onvm-name-card { width: min(100%, 420px); display: grid; gap: 10px; padding: 22px 20px calc(20px + env(safe-area-inset-bottom, 0px)); border-radius: 26px; background: #ffffff; color: #17132b; font-family: inherit; animation: onvm-name-up .45s cubic-bezier(.2,.9,.25,1.1) both; }
.onvm-name-wave { font-size: 44px; line-height: 1; display: inline-block; transform-origin: 70% 80%; animation: onvm-name-wave 1.6s ease-in-out .3s 2; }
.onvm-name-card h2 { margin: 0; font-size: 22px; }
.onvm-name-card p { margin: 0; font-size: 14px; line-height: 1.45; color: #5d587a; }
.onvm-name-label { font-size: 13px; font-weight: 700; }
.onvm-name-card input { min-height: 50px; padding: 0 14px; border: 1.5px solid #ddd8f2; border-radius: 14px; font: inherit; font-size: 16px; }
.onvm-name-card input:focus { outline: none; border-color: #6c4cf5; }
.onvm-name-card .onvm-name-error { color: #b3261e; }
.onvm-name-card button { min-height: 50px; border: 0; border-radius: 16px; background: #6c4cf5; color: #ffffff; font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; }
.onvm-name-card button:disabled { opacity: .6; }
.onvm-name-card button.is-later { min-height: 44px; background: transparent; color: #5d587a; font-weight: 600; }
@keyframes onvm-name-fade { from { opacity: 0; } }
@keyframes onvm-name-up { from { opacity: 0; transform: translateY(40px); } }
@keyframes onvm-name-wave { 0%, 100% { transform: rotate(0); } 20%, 60% { transform: rotate(18deg); } 40%, 80% { transform: rotate(-10deg); } }
@media (prefers-reduced-motion: reduce) { .onvm-name-prompt, .onvm-name-card, .onvm-name-wave { animation: none; } }
`;
