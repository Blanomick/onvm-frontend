import React, { useState } from "react";
import { hasSpoiler } from "../utils/spoiler";
import { getLang } from "../utils/nouchi";
import { toNouchi, hasNouchi } from "../utils/nouchiTranslate";
import "./Translatable.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const cache = new Map();

// Langue probable d'un texte (la même logique que le serveur)
export function guessLang(text) {
  const t = String(text || "");
  if (/[一-鿿]/.test(t)) return "zh";
  if (/[Ѐ-ӿ]/.test(t)) return "ru";
  const words = t.toLowerCase().replace(/https?:\S+|[@#]\S+/g, " ").match(/[a-zàâçéèêëîïôûùüÿœ']+/g) || [];
  if (words.length < 2) return null;
  const fr = ["le", "la", "les", "des", "est", "et", "je", "tu", "pas", "une", "un", "pour", "avec", "que", "qui", "dans", "sur", "mon", "ma", "on", "ça", "vous", "nous", "trop", "bien", "merci", "bonjour", "salut", "mes", "ton", "c'est"];
  const en = ["the", "and", "is", "are", "you", "my", "with", "for", "this", "that", "it", "to", "of", "in", "i", "we", "so", "love", "what", "have", "be", "not", "your", "son", "me", "just"];
  let f = 0;
  let e = 0;
  words.forEach((w) => {
    if (fr.includes(w)) f += 1;
    if (en.includes(w)) e += 1;
    if (/[àâçéèêëîïôûùœ]/.test(w)) f += 1;
  });
  if (!f && !e) return null;
  return f >= e ? "fr" : "en";
}

function appLang() {
  const code = getLang();
  return code === "nouchi" ? "fr" : code;
}

// Affiche un texte écrit par quelqu'un, avec « Voir la traduction » si sa
// langue n'est pas celle de l'appli (comme sur Instagram).
export default function Translatable({ text, children, className = "", compact = false }) {
  const target = appLang();
  const source = guessLang(text);
  const key = `${target}:${text}`;
  const [state, setState] = useState(cache.has(key) ? "done" : "idle"); // idle | loading | done | error
  const [showOriginal, setShowOriginal] = useState(!cache.has(key));
  const [nouchi, setNouchi] = useState(false);

  // Un texte caché ne se traduit pas : la traduction révélerait ou perdrait le secret
  if (hasSpoiler(text)) return children;

  // Texte en français : on propose la version nouchi 🇨🇮
  if (text && target === "fr" && source !== "en" && source !== "zh" && source !== "ru" && hasNouchi(text)) {
    return (
      <>
        {nouchi ? (
          <div className={`onvm-nouchi ${className}`} dir="auto">
            <small>🇨🇮 EN NOUCHI</small>
            <p>{toNouchi(text)}</p>
          </div>
        ) : (
          children
        )}
        <button
          type="button"
          className={`onvm-translate-btn ${compact ? "is-compact" : ""}`}
          onClick={(event) => {
            event.stopPropagation();
            event.preventDefault();
            setNouchi((v) => !v);
          }}
        >
          {nouchi ? "Voir l’original" : "🇨🇮 En nouchi"}
        </button>
      </>
    );
  }

  if (!text || !source || source === target) return children;

  const translated = cache.get(key);

  const run = async (event) => {
    event.stopPropagation();
    event.preventDefault();
    if (translated) {
      setShowOriginal((v) => !v);
      return;
    }
    setState("loading");
    try {
      const r = await fetch(`${API}/api/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, to: target }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok || !data?.text) throw new Error();
      cache.set(key, data.text);
      setState("done");
      setShowOriginal(false);
    } catch {
      setState("error");
    }
  };

  const showing = translated && !showOriginal;

  return (
    <>
      {showing ? (
        <p className={`onvm-translated ${className}`} dir="auto">
          {translated}
        </p>
      ) : (
        children
      )}
      <button type="button" className={`onvm-translate-btn ${compact ? "is-compact" : ""}`} onClick={run} disabled={state === "loading"}>
        {state === "loading"
          ? "Traduction…"
          : state === "error"
            ? "Traduction indisponible · réessayer"
            : showing
              ? "Voir l’original"
              : "Voir la traduction"}
      </button>
    </>
  );
}
