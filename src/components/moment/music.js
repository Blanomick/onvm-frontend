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

async function previewUrl(music) {
  if (music.source === "onvm") return music.preview;
  if (music.preview && music.fresh) return music.preview;
  // Les liens d'écoute Deezer expirent : on en demande un frais
  try {
    const response = await fetch(`${apiUrl}/api/moments/music/track/${music.id}`);
    const data = await response.json();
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

// Joue le passage choisi (start → start + duration), en boucle si loop
export async function playMusic(music, { key, loop = true } = {}) {
  stopMusic();
  if (!music) return;
  current = key || `${music.source}-${music.id}`;
  notify();
  const url = await previewUrl(music);
  if (!url || current !== (key || `${music.source}-${music.id}`)) return;
  if (!audio) audio = new Audio();
  audio.src = url;
  const start = Number(music.start) || 0;
  const duration = Number(music.duration) || 15;
  const begin = () => {
    try {
      audio.currentTime = start;
    } catch {
      // ignore
    }
    audio.play().catch(() => stopMusic());
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => (loop && current ? begin() : stopMusic()), duration * 1000);
  };
  if (audio.readyState >= 1) begin();
  else audio.addEventListener("loadedmetadata", begin, { once: true });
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
