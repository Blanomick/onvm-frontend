// Page « Mode petit forfait » : réglages + compteur de mégas du mois
import React from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";
import { setSettings, useDataSaver, useUsage, resetUsage } from "../utils/dataSaver";
import "./Lot1.css";

const mb = (bytes) => {
  const v = bytes / 1048576;
  return v >= 1024 ? `${(v / 1024).toFixed(1).replace(".", ",")} Go` : `${Math.round(v)} Mo`;
};

function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`l1-sw ${on ? "is-on" : ""}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

function Choice({ value, options, onChange }) {
  return (
    <div className="l1-choice">
      {options.map(([id, label]) => (
        <button key={id} type="button" className={value === id ? "is-on" : ""} onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}

export default function PetitForfait() {
  const navigate = useNavigate();
  const { settings: s, saving, weak } = useDataSaver();
  const usage = useUsage();
  const limit = s.limitMb * 1048576;
  const pct = limit ? Math.min(100, (usage.bytes / limit) * 100) : 0;

  return (
    <main className="l1-page">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Mode petit forfait</h1>
      </header>

      <section className="l1-hero">
        <small>Ce mois-ci sur ONVM</small>
        <div className="l1-hero__big"><b>{mb(usage.bytes)}</b><span>utilisés</span></div>
        <div className="l1-bar"><i style={{ width: `${pct}%` }} /></div>
        <div className="l1-hero__row">
          <span>Limite choisie : {mb(limit)}</span>
          {usage.saved > 0 && <span>💚 ≈ {mb(usage.saved)} économisés</span>}
        </div>
        <p className="l1-hero__note">Estimation faite par l’appli, ton opérateur peut compter un peu différemment.</p>
      </section>

      <section className="l1-card">
        <div className="l1-row">
          <div><b>Mode petit forfait</b><small>Images allégées, vidéos du fil lancées seulement au toucher</small></div>
          <Switch on={s.on} label="Mode petit forfait" onChange={(on) => setSettings({ on })} />
        </div>
        {saving && !s.on && <p className="l1-tip">📶 Réseau faible détecté : le mode est activé automatiquement.</p>}
      </section>

      <section className="l1-card">
        <div className="l1-row l1-row--col">
          <span>📷 Qualité des images</span>
          <Choice value={s.images} onChange={(images) => setSettings({ images })} options={[["light", "Légère"], ["normal", "Normale"]]} />
        </div>
        <div className="l1-row l1-row--col">
          <span>▶️ Lecture auto des vidéos du fil</span>
          <Choice value={s.autoplay} onChange={(autoplay) => setSettings({ autoplay })} options={[["never", "Jamais"], ["wifi", "Wi-Fi seulement"], ["always", "Toujours"]]} />
        </div>
        <div className="l1-row">
          <span>⬇️ Précharger la vidéo suivante</span>
          <Switch on={s.preload} label="Préchargement" onChange={(preload) => setSettings({ preload })} />
        </div>
        <div className="l1-row l1-row--col">
          <span>📦 Ma limite par mois</span>
          <Choice value={String(s.limitMb)} onChange={(v) => setSettings({ limitMb: Number(v) })} options={[["500", "500 Mo"], ["1024", "1 Go"], ["2048", "2 Go"], ["5120", "5 Go"]]} />
        </div>
        <div className="l1-row">
          <span>🔔 M’avertir à 80 % de ma limite</span>
          <Switch on={s.warn} label="Alerte 80 %" onChange={(warn) => setSettings({ warn })} />
        </div>
      </section>

      <section className="l1-card l1-card--warm">
        <div className="l1-row">
          <div><b>Activer tout seul si le réseau est faible</b><small>{weak ? "Ton réseau est faible en ce moment" : "Ton réseau est bon en ce moment"}</small></div>
          <Switch on={s.auto} label="Activation automatique" onChange={(auto) => setSettings({ auto })} />
        </div>
      </section>

      <button type="button" className="l1-link" onClick={resetUsage}>Remettre le compteur à zéro</button>
    </main>
  );
}
