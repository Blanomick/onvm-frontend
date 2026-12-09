// Le dico nouchi d'ONVM : les membres proposent des mots, la communauté vote.
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiSearch, FiPlus } from "react-icons/fi";
import { getLang, setLang } from "../utils/nouchi";
import { refreshCommunity, toNouchi } from "../utils/nouchiTranslate";
import "./Lot1.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

export default function NouchiDico() {
  const navigate = useNavigate();
  const [words, setWords] = useState(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("top");
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState("");
  const [tryText, setTryText] = useState("Mon ami, ce soir on va manger au maquis, viens vite !");
  const [appNouchi, setAppNouchi] = useState(getLang() === "nouchi");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/nouchi?sort=${sort}&q=${encodeURIComponent(q)}`, { headers: auth() });
      setWords(r.ok ? await r.json() : []);
    } catch {
      setWords([]);
    }
  }, [q, sort]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const vote = async (w) => {
    setWords((list) => list.map((x) => (x.id === w.id ? { ...x, myVote: !x.myVote, votes: x.votes + (x.myVote ? -1 : 1) } : x)));
    const r = await fetch(`${API}/api/nouchi/${w.id}/vote`, { method: "POST", headers: auth() }).catch(() => null);
    if (r && r.status === 401) setMsg("Connecte-toi pour voter.");
    refreshCommunity();
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    const r = await fetch(`${API}/api/nouchi`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth() },
      body: JSON.stringify(form),
    }).catch(() => null);
    const out = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) { setMsg(out.error || "Ajout impossible, réessaie."); return; }
    setForm(null);
    setMsg("Merci ! Ton mot compte pour la traduction dès 3 votes 🙌");
    load();
  };

  return (
    <main className="l1-page">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Le dico nouchi</h1>
      </header>

      <section className="l1-card l1-card--warm">
        <div className="l1-row">
          <div><b>Appli en nouchi</b><small>« Pour toi » devient « Pour toi mon vié », « Près de moi » devient « Mon quartier »…</small></div>
          <button
            type="button"
            role="switch"
            aria-checked={appNouchi}
            className={`l1-sw ${appNouchi ? "is-on" : ""}`}
            onClick={() => {
              const next = !appNouchi;
              setAppNouchi(next);
              setLang(next ? "nouchi" : "fr");
            }}
          >
            <i />
          </button>
        </div>
      </section>

      <section className="l1-card">
        <b>Essaie la traduction</b>
        <textarea className="l1-input" rows={2} value={tryText} onChange={(e) => setTryText(e.target.value)} />
        <div className="onvm-nouchi"><small>🇨🇮 EN NOUCHI</small><p>{toNouchi(tryText)}</p></div>
      </section>

      <div className="l1-search">
        <FiSearch />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un mot" />
      </div>
      <div className="l1-choice l1-choice--pad">
        <button type="button" className={sort === "top" ? "is-on" : ""} onClick={() => setSort("top")}>🔥 Les plus votés</button>
        <button type="button" className={sort === "new" ? "is-on" : ""} onClick={() => setSort("new")}>Nouveaux</button>
      </div>

      {msg && <p className="l1-tip">{msg}</p>}

      {form ? (
        <form className="l1-card l1-form" onSubmit={submit}>
          <b>Proposer un mot</b>
          <input className="l1-input" placeholder="Le mot nouchi (ex. daba)" value={form.word} onChange={(e) => setForm({ ...form, word: e.target.value })} maxLength={60} required />
          <input className="l1-input" placeholder="Ce que ça veut dire (ex. manger)" value={form.meaning} onChange={(e) => setForm({ ...form, meaning: e.target.value })} maxLength={120} required />
          <input className="l1-input" placeholder="Un exemple (facultatif)" value={form.example} onChange={(e) => setForm({ ...form, example: e.target.value })} maxLength={200} />
          <div className="l1-actions">
            <button type="button" onClick={() => setForm(null)}>Annuler</button>
            <button type="submit" className="is-primary">Proposer</button>
          </div>
        </form>
      ) : (
        <button type="button" className="l1-fab" onClick={() => setForm({ word: "", meaning: "", example: "" })}><FiPlus /> Proposer un mot</button>
      )}

      <ul className="l1-dico">
        {words === null && <li className="l1-muted">Chargement…</li>}
        {words && !words.length && <li className="l1-muted">Aucun mot pour l’instant. Propose le premier !</li>}
        {(words || []).map((w) => (
          <li key={w.id}>
            <div>
              <b>{w.word}</b>
              <span>{w.meaning}</span>
              {w.example && <em>« {w.example} »</em>}
              {w.username && <small>proposé par @{w.username}</small>}
            </div>
            <button type="button" className={w.myVote ? "is-on" : ""} onClick={() => vote(w)} aria-label="Voter">
              ▲<small>{w.votes}</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
