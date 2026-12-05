import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiCheck, FiThumbsUp, FiSearch } from "react-icons/fi";
import { LANGUAGES, PHRASES, getLang } from "../../utils/nouchi";
import { showToast } from "../../utils/toast";
import "./Translate.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const MIN_VOTES = 2;

function headers() {
  const token = localStorage.getItem("token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// « Traduis ONVM » : les membres proposent leurs mots, la communauté vote
export default function Translate() {
  const navigate = useNavigate();
  const choices = LANGUAGES.filter((l) => l.code !== "fr");
  const [code, setCode] = useState(() => {
    const current = getLang();
    return current === "fr" ? "baoule" : current;
  });
  const [data, setData] = useState(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [text, setText] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const lang = choices.find((l) => l.code === code);

  const load = useCallback(() => {
    setData(null);
    fetch(`${API}/api/lang/${code}/suggestions`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : {}))
      .then(setData)
      .catch(() => setData({}));
  }, [code]);

  useEffect(load, [load]);

  const rows = useMemo(() => {
    const builtIn = lang?.dict || {};
    return PHRASES.map((source) => {
      const list = data?.[source] || [];
      const best = list.find((s) => s.votes >= MIN_VOTES);
      return { source, list, current: best?.text || builtIn[source] || null, validated: Boolean(best) || Boolean(builtIn[source]) };
    }).filter((row) => {
      if (onlyMissing && row.validated) return false;
      const q = query.trim().toLowerCase();
      return !q || row.source.toLowerCase().includes(q) || (row.current || "").toLowerCase().includes(q);
    });
  }, [data, lang, query, onlyMissing]);

  const done = PHRASES.filter((source) => (data?.[source] || []).some((s) => s.votes >= MIN_VOTES) || lang?.dict?.[source]).length;
  const percent = Math.round((done / PHRASES.length) * 100);

  const propose = async () => {
    if (!text.trim()) return;
    try {
      const r = await fetch(`${API}/api/lang/${code}/suggest`, { method: "POST", headers: headers(), body: JSON.stringify({ source: open.source, text: text.trim() }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "Envoi impossible.");
      setText("");
      showToast("Merci ! Ta proposition est en ligne, les autres peuvent voter 🙌", "success");
      setOpen(null);
      load();
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const vote = async (id) => {
    try {
      await fetch(`${API}/api/lang/vote/${id}`, { method: "POST", headers: headers() });
      load();
    } catch {
      // ignore
    }
  };

  return (
    <main className="onvm-tr" data-no-nouchi>
      <header className="onvm-tr__top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">
          <FiArrowLeft />
        </button>
        <h1>Traduis ONVM</h1>
      </header>

      <p className="onvm-tr__intro">
        Propose comment on dit chaque phrase de l’appli dans ta langue. Mélange avec le français si c’est plus naturel,
        comme on parle vraiment. Dès que <b>2 personnes</b> valident une proposition, elle apparaît dans l’appli.
      </p>

      <div className="onvm-tr__langs">
        {choices.map((l) => (
          <button key={l.code} type="button" className={l.code === code ? "is-on" : ""} onClick={() => setCode(l.code)}>
            {l.flag} {l.name}
          </button>
        ))}
      </div>

      <div className="onvm-tr__progress">
        <div>
          <b>{lang?.name}</b>
          <span>{data ? `${percent} % traduit · ${done}/${PHRASES.length} phrases` : "Chargement…"}</span>
        </div>
        <i>
          <span style={{ width: `${percent}%` }} />
        </i>
      </div>

      <div className="onvm-tr__tools">
        <label>
          <FiSearch aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher une phrase" />
        </label>
        <button type="button" className={onlyMissing ? "is-on" : ""} onClick={() => setOnlyMissing((v) => !v)}>
          À traduire
        </button>
      </div>

      <ul className="onvm-tr__list">
        {rows.map((row) => (
          <li key={row.source}>
            <button type="button" onClick={() => { setOpen(row); setText(""); }}>
              <span>
                <small>{row.source}</small>
                <b className={row.current ? "" : "is-empty"}>{row.current || "Pas encore traduit"}</b>
              </span>
              {row.validated ? <FiCheck className="is-ok" /> : row.list.length ? <em>{row.list.length} prop.</em> : <em className="is-new">+</em>}
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <div className="onvm-tr__back" onClick={() => setOpen(null)} role="presentation">
          <div className="onvm-tr__sheet" onClick={(e) => e.stopPropagation()}>
            <span className="onvm-tr__grip" />
            <small>En français</small>
            <h3>{open.source}</h3>
            {open.list.length > 0 && (
              <div className="onvm-tr__props">
                {open.list.map((s) => (
                  <button key={s.id} type="button" className={s.mine ? "is-mine" : ""} onClick={() => vote(s.id).then(() => setOpen(null))}>
                    <span>
                      <b>{s.text}</b>
                      <small>par {s.username || "un membre"}</small>
                    </span>
                    <em>
                      <FiThumbsUp /> {s.votes}
                    </em>
                  </button>
                ))}
              </div>
            )}
            <p className="onvm-tr__label">Ta proposition en {lang?.name}</p>
            <div className="onvm-tr__ask">
              <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && propose()} placeholder="Comment on dit chez toi ?" maxLength={300} />
              <button type="button" onClick={propose} disabled={!text.trim()}>
                <FiCheck />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
