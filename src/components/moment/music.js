// Lecture des musiques des moments : un seul lecteur pour toute l'appli
const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

let audio = null;
let stopTimer = null;
let current = null;
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn(current));
}

export function onMusicChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function playingKey() {
  return current;
}

// Liens d'écoute déjà connus (ceux de Deezer restent valables quelques heures)
const known = new Map();
export function rememberPreview(music) {
  if (music?.source === "deezer" && music.preview) known.set(String(music.id), { url: music.preview, at: Date.now() });
}

function knownUrl(music) {
  if (!music) return null;
  if (music.source === "onvm") return music.preview;
  const hit = known.get(String(music.id));
  if (hit && Date.now() - hit.at < 60 * 60 * 1000) return hit.url;
  return null;
}

async function freshUrl(music) {
  try {
    const response = await fetch(`${apiUrl}/api/moments/music/track/${music.id}`);
    const data = await response.json();
    rememberPreview({ ...music, preview: data.preview });
    return data.preview || music.preview;
  } catch {
    return music.preview;
  }
}

export function stopMusic() {
  clearTimeout(stopTimer);
  if (audio) audio.pause();
  current = null;
  notify();
}

// Position de lecture (0 → 1) dans le passage, pour l'affichage
export function playProgress() {
  if (!audio || !current || audio.paused) return 0;
  return audio.currentTime;
}

// Joue le passage choisi (start → start + duration), en boucle si loop.
// Le son démarre tout de suite quand le lien est connu (sinon Android peut
// bloquer la lecture qui ne suit pas directement un appui).
export function playMusic(music, { key, loop = true } = {}) {
  stopMusic();
  if (!music) return;
  const myKey = key || `${music.source}-${music.id}`;
  current = myKey;
  notify();
  if (!audio) audio = new Audio();
  const start = Number(music.start) || 0;
  const duration = Number(music.duration) || 15;

  const begin = () => {
    if (current !== myKey) return;
    try {
      audio.currentTime = start;
    } catch {
      // ignore
    }
    audio.play().catch(() => current === myKey && stopMusic());
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => (loop && current === myKey ? begin() : current === myKey && stopMusic()), duration * 1000);
  };

  const launch = (url) => {
    if (!url || current !== myKey) return;
    if (audio.src !== url) {
      audio.src = url;
      audio.load();
    }
    if (audio.readyState >= 1) begin();
    else {
      // on lance tout de suite (dans l'appui), puis on se place au bon endroit
      audio.play().catch(() => undefined);
      audio.addEventListener("loadedmetadata", begin, { once: true });
    }
  };

  const url = knownUrl(music);
  if (url) launch(url);
  else freshUrl(music).then(launch);
}

export function musicApi(path, options) {
  const token = localStorage.getItem("token");
  return fetch(`${apiUrl}/api/moments/music${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
  }).then(async (response) => {
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || "Musique indisponible.");
    return data;
  });
}
