// Envoi des pièces jointes de la messagerie directement sur Cloudinary
// (photos, vidéos, audios, documents) avec suivi de la progression.
import { uploadToCloudinary } from "./cloudinaryUpload";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export const LIMITS = {
  image: 10 * 1024 * 1024,
  file: 10 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
  video: 100 * 1024 * 1024,
};

export function kindOf(file) {
  const type = String(file?.type || "");
  const name = String(file?.name || "").toLowerCase();
  if (type.startsWith("image/") || /\.(jpe?g|png|gif|webp|heic|heif|avif)$/.test(name)) return "image";
  if (type.startsWith("video/") || /\.(mp4|mov|webm|mkv|3gp)$/.test(name)) return "video";
  if (type.startsWith("audio/") || /\.(mp3|m4a|ogg|wav|aac|opus)$/.test(name)) return "audio";
  return "file";
}

export function formatSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} o`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} Ko`;
  return `${(value / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

export function checkFile(file) {
  const kind = kindOf(file);
  if (file.size > LIMITS[kind]) {
    const label = { image: "Photo", video: "Vidéo", audio: "Audio", file: "Document" }[kind];
    return `${label} trop lourd(e) : ${formatSize(LIMITS[kind])} maximum.`;
  }
  return "";
}

async function signature() {
  const token = localStorage.getItem("token");
  const response = await fetch(`${apiUrl}/api/messages/upload-signature`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error("Envoi de fichiers indisponible pour le moment.");
  return response.json();
}

function sendRaw(file, sig, resource, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file, file.name || "fichier");
    form.append("api_key", sig.apiKey);
    form.append("timestamp", String(sig.timestamp));
    form.append("signature", sig.signature);
    form.append("folder", sig.folder);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resource}/upload`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.secure_url) resolve(data);
      else reject(new Error(data?.error?.message || "Le fichier n’a pas pu être envoyé."));
    };
    xhr.onerror = () => reject(new Error("Connexion perdue pendant l’envoi."));
    xhr.send(form);
  });
}

// Renvoie { media_url, media_type, file_name, file_size }
export async function uploadChatFile(file, onProgress) {
  const problem = checkFile(file);
  if (problem) throw new Error(problem);
  const sig = await signature();
  const kind = kindOf(file);
  let url;
  if (kind === "image" || kind === "video") {
    const result = await uploadToCloudinary(file, sig, kind, onProgress);
    url = result.url;
  } else {
    // Audios dans « video », documents dans « raw » (PDF, Word, ZIP… téléchargeables)
    const result = await sendRaw(file, sig, kind === "audio" ? "video" : "raw", onProgress);
    url = result.secure_url;
  }
  return {
    media_url: url,
    media_type: kind,
    file_name: file.name || "fichier",
    file_size: file.size || 0,
  };
}

// Lien d'ouverture d'un document : Cloudinary refuse d'afficher directement
// les PDF et ZIP (erreur 401), on passe donc par le serveur ONVM qui donne
// un lien signé. Les autres fichiers s'ouvrent tels quels.
export function documentUrl(url) {
  if (!url) return url;
  const base = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
  if (/^https:\/\/res\.cloudinary\.com\//.test(url) && (/\/raw\/upload\//.test(url) || /\.(pdf|zip)(\?|$)/i.test(url))) {
    return `${base}/api/messages/file?u=${encodeURIComponent(url)}`;
  }
  return url;
}
