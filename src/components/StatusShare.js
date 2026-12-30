import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft, FiPlay } from "react-icons/fi";
import { useBackClose } from "../utils/backButton";
import { prepareBranded } from "../utils/profilePlus";
import { fastImage, videoPoster } from "../utils/fastMedia";
import DustSign from "./DustSign";
import "./StatusShare.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const MAX = 87; // + 3 secondes de fin = 90 s, le maximum d'un statut
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Sign({ name, className }) {
  return (
    <span className={`ss-sign ${className}`} aria-hidden="true">
      <img src="/onvm-signature.png" alt="" />
      <small>@{name}</small>
    </span>
  );
}

const inApp = () => {
  try { return Boolean(window.Capacitor?.isNativePlatform?.()); } catch { return false; }
};
const canSendFile = () => typeof window.OnvmNative?.shareToStatus === "function";

// Aperçu puis envoi de la vraie photo ou vidéo vers le statut WhatsApp
export default function StatusShare({ publicationId, info, onClose }) {
  useBackClose(() => onClose?.());
  const [index, setIndex] = useState(0);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [step, setStep] = useState("idle"); // idle | work | ready
  const [error, setError] = useState("");
  const [file, setFile] = useState(null); // navigateur web : fichier prêt à envoyer
  const videoRef = useRef(null);
  const alive = useRef(true);
  const run = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const item = info.media[index];
  const isVideo = item.kind === "video";
  const long = isVideo && duration > MAX + 0.5;
  // Ancienne appli Android : le navigateur du téléphone donne le fichier à WhatsApp
  const oldApp = inApp() && !canSendFile();
  const [link, setLink] = useState("");

  const choose = (i) => { run.current += 1; setIndex(i); setDuration(0); setStart(0); setFile(null); setLink(""); setError(""); setStep("idle"); };

  // Retour de WhatsApp (ou erreur) signalé par l'appli Android
  useEffect(() => {
    const on = (e) => {
      if (e.detail === "ok") onClose?.();
      else { setStep("idle"); setError("Envoi vers WhatsApp impossible. Vérifie ta connexion et réessaie."); }
    };
    window.addEventListener("onvm:status", on);
    return () => window.removeEventListener("onvm:status", on);
  }, [onClose]);

  const send = async () => {
    if (step === "work") return;
    if (link) { window.location.href = link; return; }
    if (file) {
      try {
        await navigator.share({ files: [file] });
        onClose?.();
      } catch (e) {
        if (e?.name !== "AbortError") setError("Partage impossible depuis ce navigateur.");
      }
      return;
    }
    run.current += 1;
    const mine = run.current;
    const stopped = () => !alive.current || mine !== run.current;
    setError("");
    setStep("work");
    try {
      const out = await prepareBranded(publicationId, { target: "status", index, ...(long ? { start, length: MAX } : {}) }, stopped);
      if (!out || stopped()) return;
      const video = out.kind === "video";
      const name = `onvm-${publicationId}.${video ? "mp4" : "jpg"}`;
      const mime = video ? "video/mp4" : "image/jpeg";
      if (canSendFile()) {
        window.OnvmNative.shareToStatus(out.url, name, mime); // la suite arrive par « onvm:status »
        return;
      }
      if (oldApp) {
        const page = `${apiUrl}/api/share/statut?f=${encodeURIComponent(out.url)}`;
        setLink(page);
        setStep("ready");
        window.location.href = page; // s'ouvre dans le navigateur, ONVM reste ouvert derrière
        return;
      }
      const blob = await fetch(out.url).then((r) => { if (!r.ok) throw new Error("Téléchargement impossible, réessaie."); return r.blob(); });
      const ready = new File([blob], name, { type: mime });
      if (stopped()) return;
      if (!navigator.canShare?.({ files: [ready] })) throw new Error("Ce navigateur ne sait pas envoyer un fichier à WhatsApp. Utilise l’appli ONVM.");
      setFile(ready); // il faut un nouveau toucher pour ouvrir le partage
      setStep("ready");
    } catch (e) {
      if (!stopped()) { setError(e.message); setStep("idle"); }
    }
  };

  return createPortal(
    <div className="ss" role="dialog" aria-modal="true" aria-label="Mettre en statut WhatsApp" onClick={(e) => e.stopPropagation()}>
      <header>
        <button type="button" onClick={() => onClose?.()} aria-label="Retour"><FiArrowLeft /></button>
        <b>Mon statut</b>
      </header>

      <div className="ss-stage">
        <div className="ss-frame">
          {isVideo ? (
            <video
              key={item.url}
              ref={videoRef}
              src={item.mp4Url || item.url}
              poster={videoPoster(item.url)}
              autoPlay
              muted
              loop={!long}
              playsInline
              onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (long && (v.currentTime > start + MAX || v.currentTime < start - 1)) v.currentTime = start;
              }}
            />
          ) : (
            <img src={fastImage(item.url, 900)} alt="" />
          )}
          {isVideo ? <DustSign name={info.username} /> : <Sign name={info.username} className="is-still" />}
        </div>
      </div>

      {info.media.length > 1 && (
        <div className="ss-pick" role="group" aria-label="Choisir la photo ou la vidéo">
          {info.media.map((m, i) => (
            <button key={m.url} type="button" className={i === index ? "is-on" : ""} onClick={() => choose(i)} aria-label={`Média ${i + 1}`}>
              <img src={m.kind === "video" ? videoPoster(m.url, 160) : fastImage(m.url, 160)} alt="" />
              {m.kind === "video" && <FiPlay />}
            </button>
          ))}
        </div>
      )}

      <footer>
        {long && (
          <label className="ss-trim">
            <input
              type="range"
              min={0}
              max={Math.floor(duration - MAX)}
              step={1}
              value={start}
              disabled={step === "work"}
              onChange={(e) => {
                const v = Number(e.target.value);
                run.current += 1;
                setStart(v);
                setFile(null);
                setLink("");
                setStep("idle");
                if (videoRef.current) videoRef.current.currentTime = v;
              }}
              aria-label="Début du passage"
            />
            <span>De {clock(start)} à {clock(Math.min(duration, start + MAX))}. Glisse pour choisir le passage : un statut dure 1 min 30 au maximum.</span>
          </label>
        )}
        {error && <p className="ss-error" role="alert">{error}</p>}
            <button type="button" className="ss-go" onClick={send} disabled={step === "work"}>
              {step === "work" ? <><i /> {isVideo ? "On prépare ta vidéo…" : "On prépare ta photo…"}</> : step === "ready" ? link ? "Rouvrir l’envoi" : "C’est prêt : envoyer" : "Ouvrir WhatsApp"}
            </button>
            <p>{step === "work" ? isVideo ? "On dessine la poussière sur ta vidéo : 15 à 30 secondes la première fois." : "Quelques secondes la première fois." : oldApp ? "Ton navigateur s’ouvre : touche « Envoyer à WhatsApp », puis « Mon statut »." : "Dans WhatsApp, choisis « Mon statut » puis envoie."}</p>
      </footer>
    </div>,
    document.body
  );
}
