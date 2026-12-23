// Rappel « Active tes notifications » : vérifie si elles sont autorisées
// (au démarrage et à chaque retour dans l'appli) et le rappelle gentiment.
import { useBackClose } from "../utils/backButton";
import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  notificationStatus,
  enableNativePush,
  enableWebPush,
  isNativeApp,
  openNotificationSettings,
} from "../utils/push";
import "./NotifReminder.css";

const KEY = "onvm_notif_reminder";
const EVERY = 2 * 24 * 3600 * 1000; // tous les 2 jours au plus

function lastShown() {
  try { return Number(localStorage.getItem(KEY) || 0); } catch { return 0; }
}
function markShown() {
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* rien */ }
}

// Petit bandeau réutilisable (page Notifications, Réglages)
export function NotifBanner() {
  const [status, setStatus] = useState("granted");
  useEffect(() => {
    let alive = true;
    const check = () => notificationStatus().then((s) => alive && setStatus(s));
    check();
    window.addEventListener("onvm:notif-status", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      window.removeEventListener("onvm:notif-status", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  if (status === "granted" || status === "unsupported") return null;
  return (
    <button type="button" className="nr-banner" onClick={() => window.dispatchEvent(new CustomEvent("onvm:notif-ask"))}>
      <span>🔕</span>
      <div>
        <b>Tes notifications sont désactivées</b>
        <small>Tu risques de rater des messages et des appels</small>
      </div>
      <em>Activer</em>
    </button>
  );
}

export default function NotifReminder({ user }) {
  const [status, setStatus] = useState(null);
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);
  useBackClose(() => setOpen(false), open);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async (force = false) => {
    if (!user?.id || !localStorage.getItem("token")) return;
    const s = await notificationStatus();
    setStatus(s);
    window.dispatchEvent(new CustomEvent("onvm:notif-status", { detail: s }));
    if (s === "granted" || s === "unsupported") { setOpen(false); return; }
    if (force || Date.now() - lastShown() > EVERY) {
      markShown();
      setSteps(false);
      setOpen(true);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return undefined;
    const first = setTimeout(() => check(false), 6000);
    const onVisible = () => { if (document.visibilityState === "visible") check(false); };
    const onAsk = () => check(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("onvm:notif-ask", onAsk);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("onvm:notif-ask", onAsk);
    };
  }, [user?.id, check]);

  const enable = async () => {
    setBusy(true);
    try {
      if (status === "prompt") {
        const result = isNativeApp() ? await enableNativePush() : await enableWebPush(true);
        if (result === "granted") { setOpen(false); window.dispatchEvent(new CustomEvent("onvm:notif-status")); return; }
      }
      // Refusées : il faut passer par les réglages du téléphone
      if (!openNotificationSettings()) setSteps(true);
      else setOpen(false);
    } finally {
      setBusy(false);
      notificationStatus().then(setStatus);
    }
  };

  if (!open) return null;
  return createPortal(
    <div className="nr-root" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section className="nr-sheet" role="dialog" aria-label="Activer les notifications">
        <span className="nr-grip" />
        <div className="nr-bell">🔔</div>
        <h3>Active tes notifications</h3>
        <p>Sans elles, tu rates les <b>messages</b>, les <b>appels</b>, les réponses à tes commentaires et les lives de tes amis.</p>
        {steps ? (
          <ol className="nr-steps">
            {isNativeApp() ? (
              <>
                <li>Ouvre les <b>Paramètres</b> du téléphone</li>
                <li>Va dans <b>Applications</b> puis <b>ONVM</b></li>
                <li>Touche <b>Notifications</b> et active <b>Autoriser</b></li>
              </>
            ) : (
              <>
                <li>Touche le <b>cadenas 🔒</b> à gauche de l’adresse du site</li>
                <li>Ouvre <b>Autorisations</b> ou <b>Paramètres du site</b></li>
                <li>Mets <b>Notifications</b> sur <b>Autoriser</b>, puis recharge la page</li>
              </>
            )}
          </ol>
        ) : (
          <button type="button" className="nr-primary" disabled={busy} onClick={enable}>
            {busy ? "Un instant…" : status === "denied" ? "Ouvrir les réglages" : "Activer les notifications"}
          </button>
        )}
        <button type="button" className="nr-later" onClick={() => setOpen(false)}>{steps ? "C’est fait / plus tard" : "Plus tard"}</button>
      </section>
    </div>,
    document.body
  );
}
