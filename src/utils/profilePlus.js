// Appels au serveur pour le nouveau profil et le partage en statut
import { downloadFile } from "./chatUpload";
import { showToast } from "./toast";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export async function plus(path, method = "GET", body) {
  const token = localStorage.getItem("token");
  const r = await fetch(`${API}/api/profile-plus${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || "Action impossible pour le moment.");
  return data;
}

// Attend que le fichier signé ONVM (logo + @nom) soit prêt
export async function prepareBranded(publicationId, options, isStopped = () => false) {
  for (let i = 0; i < 130; i += 1) {
    if (isStopped()) return null;
    // eslint-disable-next-line no-await-in-loop
    const out = await plus(`/status/${publicationId}`, "POST", options);
    if (out.ready) return out;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("La préparation prend trop de temps. Réessaie dans un moment.");
}

export async function saveBranded(publicationId, index = 0) {
  showToast("On ajoute le logo ONVM…", "info");
  try {
    const out = await prepareBranded(publicationId, { target: "gallery", index });
    downloadFile(out.url, `onvm-${publicationId}-${index + 1}.${out.kind === "video" ? "mp4" : "jpg"}`, out.kind === "video" ? "video/mp4" : "image/jpeg");
  } catch (error) {
    showToast(error.message, "error");
  }
}

/* ---------- Vues : une publication regardée au moins 1 seconde ---------- */
const watched = new WeakMap();
const sent = new Set();
let queue = [];
let timer = null;
let observer = null;

function flush() {
  clearTimeout(timer);
  timer = null;
  const ids = queue;
  queue = [];
  if (ids.length && localStorage.getItem("token")) plus("/views", "POST", { ids }).catch(() => undefined);
}

export function markSeen(id) {
  const key = Number(id);
  if (!key || sent.has(key)) return;
  sent.add(key);
  queue.push(key);
  if (queue.length >= 40) flush();
  else if (!timer) timer = setTimeout(flush, 6000);
}

export function watchPost(el, id) {
  if (!el || watched.has(el) || typeof IntersectionObserver === "undefined") return;
  if (!observer) {
    observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        const info = watched.get(e.target);
        if (!info) return;
        clearTimeout(info.timer);
        // la moitié de la carte est visible, ou elle remplit la moitié de l'écran
        const enough = e.intersectionRatio >= 0.5 || e.intersectionRect.height > window.innerHeight * 0.45;
        if (enough) info.timer = setTimeout(() => { markSeen(info.id); observer.unobserve(e.target); }, 1000);
      });
    }, { threshold: [0, 0.25, 0.5, 0.75] });
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
  }
  watched.set(el, { id, timer: null });
  observer.observe(el);
}
