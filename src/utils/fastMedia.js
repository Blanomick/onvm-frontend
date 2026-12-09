// Photos et vidéos plus rapides : Cloudinary envoie une version adaptée
// (format moderne, qualité automatique, taille limitée) au lieu du fichier
// d'origine de plusieurs Mo. Les autres liens restent inchangés.
import { lightImages, isSaving, countSavedImage } from "./dataSaver";
const CLOUD = /^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\//;

function hasTransform(url) {
  // déjà transformé (ex. /upload/f_auto,q_auto/…)
  return /\/upload\/[a-z]{1,3}_[^/]*\//.test(url);
}

export function fastImage(url, width = 900) {
  if (!url || typeof url !== "string") return url;
  const m = url.match(CLOUD);
  if (!m || m[1] !== "image" || hasTransform(url)) return url;
  if (/\.(pdf|gif|svg)(\?|$)/i.test(url)) return url;
  if (lightImages()) {
    // Mode petit forfait : image plus petite et plus compressée
    const w = Math.min(width, 480);
    if (w < width) countSavedImage();
    return url.replace("/image/upload/", `/image/upload/f_auto,q_auto:eco,c_limit,w_${w}/`);
  }
  return url.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

// Image d'aperçu d'une vidéo (1re image), légère, affichée avant la lecture
export function videoPoster(url, width = 720) {
  if (!url || typeof url !== "string") return undefined;
  const m = url.match(CLOUD);
  if (!m || m[1] !== "video") return undefined;
  return url
    .replace("/video/upload/", `/video/upload/so_0,f_jpg,${lightImages() ? "q_auto:eco" : "q_auto"},c_limit,w_${lightImages() ? Math.min(width, 400) : width}/`)
    .replace(/\.[a-z0-9]{2,4}(\?.*)?$/i, ".jpg");
}

// Enregistrer une photo/vidéo dans le téléphone : Cloudinary envoie le
// fichier « en pièce jointe », le téléphone le range dans Téléchargements
// (visible dans la galerie).
export function saveToDevice(url, name = "onvm") {
  if (!url) return false;
  let href = url;
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\//.test(url) && !/fl_attachment/.test(url)) {
    href = url.replace(/\/(image|video)\/upload\//, `/$1/upload/fl_attachment:${encodeURIComponent(name).replace(/[^a-zA-Z0-9_-]/g, "_")}/`);
  }
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}

// Mode petit forfait : vidéo Cloudinary en qualité réduite (≈ 3 fois moins lourde)
export function lightVideo(url) {
  if (!url || typeof url !== "string" || !isSaving()) return url;
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(url)) return url;
  if (/q_auto:low/.test(url)) return url;
  return url.replace("/video/upload/", "/video/upload/q_auto:low,c_limit,w_540/");
}
