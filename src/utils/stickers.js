// Stickers ONVM : ma collection, création, reconnaissance d'un sticker.
import { uploadChatFile } from "./chatUpload";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

// Packs ONVM (envoyés comme gros emojis, sans bulle)
export const PACKS = [
  { id: "fun", icon: "😂", items: ["😂", "🤣", "😭", "💀", "😅", "🙃", "🤡", "😜", "🤪", "😎", "🥲", "😤"] },
  { id: "love", icon: "❤️", items: ["❤️", "🥰", "😍", "😘", "💕", "💖", "🫶", "💋", "🌹", "💍", "🤗", "😇"] },
  { id: "ci", icon: "🇨🇮", items: ["🇨🇮", "🐘", "⚽", "🏆", "🥁", "🍗", "🍌", "🥥", "🌴", "🎶", "💃", "🕺"] },
  { id: "hype", icon: "🔥", items: ["🔥", "💯", "👑", "🎉", "🥳", "👏", "🙌", "💪", "🚀", "⭐", "✨", "🏅"] },
  { id: "mood", icon: "🙏", items: ["🙏", "🤲", "😴", "🤔", "🙄", "😡", "🥺", "😱", "🤐", "🤫", "😌", "👀"] },
];

export const EMOJIS = [
  "😀", "😁", "😂", "🤣", "😊", "😇", "🙂", "😉", "😍", "🥰", "😘", "😋", "😜", "🤪", "😎", "🤩",
  "🥳", "😏", "😒", "🙄", "😔", "😢", "😭", "😤", "😡", "🤯", "😳", "🥺", "😱", "🤗", "🤔", "🤫",
  "😴", "🤤", "😷", "🤒", "🤠", "🤡", "👻", "💀", "👽", "🤖", "💩", "😺", "🙈", "🙉", "🙊", "💯",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💕", "💖", "✨", "🔥", "⭐", "🌟", "🎉",
  "👍", "👎", "👌", "✌️", "🤞", "🤟", "🤙", "👏", "🙌", "🙏", "💪", "👀", "👑", "💍", "🎁", "🇨🇮",
  "⚽", "🏀", "🎶", "🎤", "🎧", "📸", "🍗", "🍕", "🍔", "🍟", "🍺", "🥂", "☕", "🌴", "☀️", "🌧️",
];

export function isStickerUrl(url) {
  return /[?&]sticker=1\b/.test(String(url || ""));
}

export function isGifUrl(url) {
  return /giphy\.com|tenor\.com|\.gif(\?|$)/i.test(String(url || ""));
}

// Un message fait uniquement de 1 à 3 emojis : affiché en grand
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*|\p{Regional_Indicator}{2}|\s)+$/u;
export function bigEmoji(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 24 || !EMOJI_ONLY.test(t)) return false;
  const count = [...t.matchAll(/\p{Extended_Pictographic}|\p{Regional_Indicator}{2}/gu)].length;
  return count >= 1 && count <= 3;
}

export async function listMyStickers() {
  try {
    const r = await fetch(`${API}/api/stickers/mine`, { headers: auth() });
    return r.ok ? await r.json() : [];
  } catch {
    return [];
  }
}

export async function saveSticker(url, creatorId) {
  const r = await fetch(`${API}/api/stickers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify({ url, creatorId }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || "Enregistrement impossible.");
  window.dispatchEvent(new CustomEvent("onvm:stickers"));
  return out;
}

export async function deleteSticker(id) {
  await fetch(`${API}/api/stickers/${id}`, { method: "DELETE", headers: auth() });
  window.dispatchEvent(new CustomEvent("onvm:stickers"));
}

// PNG transparent → Cloudinary → ma collection
export async function createSticker(blob) {
  const file = new File([blob], `sticker-${Date.now()}.png`, { type: "image/png" });
  const up = await uploadChatFile(file);
  const url = `${up.media_url}${up.media_url.includes("?") ? "&" : "?"}sticker=1`;
  return saveSticker(url);
}
