// Présence en ligne : battement envoyé tant que l'appli est ouverte,
// et lecture de l'état d'un autre utilisateur (point vert).
import { useEffect, useState } from "react";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function ping(away = false) {
  const token = localStorage.getItem("token");
  if (!token) return;
  fetch(`${API}/api/presence/ping`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ away }),
    keepalive: true,
  }).catch(() => {});
}

export function startPresence() {
  let timer = null;
  const beat = () => {
    if (document.visibilityState === "visible") ping();
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") beat();
    else ping(true);
  };
  beat();
  timer = setInterval(beat, 25000);
  window.addEventListener("online", beat);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", beat);
  };
}

export function usePresence(userId) {
  const [state, setState] = useState({ online: false, lastSeen: null, known: false });
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetch(`${API}/api/presence?ids=${encodeURIComponent(userId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const item = data?.[userId];
          if (active && item) setState({ online: item.online, lastSeen: item.lastSeen, known: true });
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 4000);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [userId]);
  return state;
}

export function lastSeenLabel(iso) {
  if (!iso) return "Hors ligne";
  const date = new Date(iso);
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return `Vu aujourd’hui à ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Vu hier à ${time}`;
  return `Vu le ${date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
}
