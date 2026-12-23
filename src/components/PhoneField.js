import { useBackClose } from "../utils/backButton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COUNTRIES, POPULAR, byIso, flagOf, guessCountry, nationalDigits, formatNational, isComplete, toE164 } from "../utils/countries";
import "./PhoneField.css";

// Champ « numéro de téléphone » avec l'indicatif du pays (+225, +33, +1…)
// onChange({ e164, complete, digits, iso })
export default function PhoneField({ id = "onvm-phone", label = "Numéro de téléphone", required = true, disabled, error, onChange, autoFocus }) {
  const [iso, setIso] = useState(guessCountry);
  const [digits, setDigits] = useState("");
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const country = byIso(iso);
  const complete = isComplete(country, digits);

  useEffect(() => {
    onChange?.({ e164: digits ? toE164(country, digits) : "", complete, digits, iso });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso, digits]);

  const pick = (c) => {
    setIso(c.iso);
    try { localStorage.setItem("onvm_cc", c.iso); } catch { /* ignore */ }
    setDigits((d) => nationalDigits(c, d));
    setOpen(false);
  };

  return (
    <div className="pf">
      {label && (
        <label className="pf__label" htmlFor={id}>
          {label} {required && <i>*</i>}
        </label>
      )}
      <div className={`pf__box ${focus ? "is-focus" : ""} ${error ? "is-error" : ""}`} key={error ? `e-${error}` : "ok"}>
        <button type="button" className="pf__cc" onClick={() => setOpen(true)} disabled={disabled} aria-label={`Indicatif : ${country.name} +${country.dial}`}>
          <span className="pf__flag">{flagOf(country.iso)}</span>+{country.dial}
          <span className="pf__chev">▾</span>
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          autoFocus={autoFocus}
          placeholder={country.iso === "CI" ? "07 07 12 34 56" : formatNational(country, "612345678901".slice(0, country.min))}
          value={formatNational(country, digits)}
          onChange={(e) => setDigits(nationalDigits(country, e.target.value))}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          disabled={disabled}
          required={required}
        />
        {complete && (
          <span className="pf__ok" aria-label="Numéro complet">
            <svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 7.5l2.6 2.6L11 4.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        )}
      </div>
      {error && <small className="pf__error">{error}</small>}
      {open && <CountrySheet current={iso} onPick={pick} onClose={() => setOpen(false)} />}
    </div>
  );
}

function CountrySheet({ current, onPick, onClose }) {
  useBackClose(() => onClose?.());
  const [q, setQ] = useState("");
  const [closing, setClosing] = useState(false);
  const inputRef = useRef(null);
  const close = () => { setClosing(true); window.setTimeout(onClose, 220); };

  const list = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^\+/, "");
    const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!s) return null;
    return COUNTRIES.filter((c) => norm(c.name).includes(norm(s)) || c.dial.startsWith(s) || c.iso.toLowerCase() === s);
  }, [q]);

  const Row = ({ c, i = 0 }) => (
    <button type="button" className={`pf-row ${c.iso === current ? "is-on" : ""}`} style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }} onClick={() => onPick(c)}>
      <span className="pf-row__flag">{flagOf(c.iso)}</span>
      <span className="pf-row__name">{c.name}</span>
      <b>+{c.dial}</b>
      {c.iso === current && <span className="pf-row__tick">✓</span>}
    </button>
  );

  return createPortal(
    <div className={`pf-sheet ${closing ? "is-closing" : ""}`} role="dialog" aria-label="Indicatif du pays">
      <div className="pf-sheet__dim" onClick={close} />
      <div className="pf-sheet__panel">
        <div className="pf-sheet__grab" />
        <div className="pf-sheet__title">Indicatif du pays</div>
        <div className="pf-sheet__search">
          🔍
          <input ref={inputRef} placeholder="Cherche un pays ou un indicatif…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="pf-sheet__list">
          {list ? (
            list.length ? list.map((c, i) => <Row key={c.iso} c={c} i={i} />) : <p className="pf-sheet__none">Aucun pays trouvé</p>
          ) : (
            <>
              <div className="pf-sheet__sec">TON PAYS</div>
              <Row c={byIso(current)} />
              <div className="pf-sheet__sec">LES PLUS UTILISÉS</div>
              {POPULAR.filter((x) => x !== current).map((x, i) => <Row key={x} c={byIso(x)} i={i + 1} />)}
              <div className="pf-sheet__sec">TOUS LES PAYS</div>
              {COUNTRIES.map((c, i) => <Row key={`a-${c.iso}`} c={c} i={i + 10} />)}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
