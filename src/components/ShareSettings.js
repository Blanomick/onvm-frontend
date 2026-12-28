import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiLock } from "react-icons/fi";
import { plus } from "../utils/profilePlus";
import { showToast } from "../utils/toast";
import "./profile/Profile2.css";

// Réglage : qui peut sortir mes photos et vidéos d'ONVM
export default function ShareSettings() {
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { plus("/prefs").then(setPrefs).catch((e) => setError(e.message)); }, []);

  const toggle = async (key) => {
    const before = prefs;
    setPrefs({ ...prefs, [key]: !prefs[key] });
    try {
      setPrefs(await plus("/prefs", "PUT", { [key]: !before[key] }));
    } catch (e) {
      setPrefs(before);
      showToast(e.message, "error");
    }
  };

  return (
    <main className="p2-page">
      <header>
        <button type="button" className="p2-round" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Partage de mes publications</h1>
      </header>
      {error && <p className="p2-error" role="alert">{error}</p>}
      {!prefs && !error && <p className="p2-note">Chargement…</p>}
      {prefs && [
        ["status", "En statut WhatsApp", "Les autres peuvent mettre tes photos et vidéos en statut, toujours avec ton nom."],
        ["gallery", "Enregistrer sur le téléphone", "Les autres peuvent télécharger tes photos et vidéos. Depuis « Partager », le fichier porte ton nom et le logo."],
      ].map(([key, title, text]) => (
        <button key={key} type="button" role="switch" aria-checked={prefs[key]} className="p2-switch" onClick={() => toggle(key)}>
          <span><b>{title}</b><small>{text}</small></span>
          <i className={prefs[key] ? "is-on" : ""} />
        </button>
      ))}
      <div className="p2-card">
        <FiLock />
        <p><b>Toujours protégés</b>Les contenus des comptes Premium ne peuvent pas être mis en statut par les autres. Une publication dont tu as bloqué le téléchargement non plus.</p>
      </div>
    </main>
  );
}
