// ✨ Texte caché « en poussière ».
// - Dans la zone d'écriture, le texte à cacher est entouré de || … ||.
// - À l'envoi il devient « [texte caché] » suivi du vrai texte codé avec des
//   caractères invisibles. Ainsi les notifications, les aperçus et les anciennes
//   versions de l'appli affichent « [texte caché] », jamais le secret.
export const HIDDEN_LABEL = "[texte caché]";
const EDGE = "\u2063";
const DIGITS = ["\u200b", "\u200c", "\u200d", "\u2060"];
const STORED = new RegExp(`\\[texte caché\\]${EDGE}([${DIGITS.join("")}]+)${EDGE}`, "g");
const MARKED = /\|\|([\s\S]+?)\|\|/g;

function pack(text) {
  let out = "";
  new TextEncoder().encode(text).forEach((byte) => {
    for (let shift = 6; shift >= 0; shift -= 2) out += DIGITS[(byte >> shift) & 3];
  });
  return out;
}

function unpack(code) {
  const digits = Array.from(code, (c) => DIGITS.indexOf(c));
  const bytes = new Uint8Array(Math.floor(digits.length / 4));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = (digits[i * 4] << 6) | (digits[i * 4 + 1] << 4) | (digits[i * 4 + 2] << 2) | digits[i * 4 + 3];
  }
  return new TextDecoder().decode(bytes);
}

// Avant l'envoi : ||secret|| → texte codé
export function encodeSpoilers(text) {
  return String(text || "").replace(MARKED, (whole, secret) =>
    secret.trim() ? `${HIDDEN_LABEL}${EDGE}${pack(secret)}${EDGE}` : whole);
}

// Pour modifier un texte déjà envoyé : texte codé → ||secret||
export function decodeSpoilers(text) {
  return String(text || "").replace(STORED, (_, code) => `||${unpack(code)}||`);
}

export function hasSpoiler(text) {
  return String(text || "").includes(HIDDEN_LABEL + EDGE);
}

export function hasMarks(text) {
  return /\|\|[\s\S]+?\|\|/.test(String(text || ""));
}

// [{ text, hidden }] dans l'ordre d'affichage
export function splitSpoilers(text) {
  const value = String(text || "");
  const parts = [];
  let last = 0;
  for (const m of value.matchAll(STORED)) {
    if (m.index > last) parts.push({ text: value.slice(last, m.index), hidden: false });
    parts.push({ text: unpack(m[1]), hidden: true });
    last = m.index + m[0].length;
  }
  if (last < value.length) parts.push({ text: value.slice(last), hidden: false });
  return parts;
}

// Bouton « Cacher » : entoure la sélection (ou tout le texte), ou enlève le cache
export function toggleHidden(text, start, end) {
  const value = String(text || "");
  let a = Math.min(start ?? 0, end ?? 0);
  let b = Math.max(start ?? 0, end ?? 0);
  if (a === b) {
    if (hasMarks(value)) return value.replace(MARKED, "$1");
    a = 0;
    b = value.length;
  }
  // la sélection touche un texte déjà caché : on le montre de nouveau
  for (const m of value.matchAll(MARKED)) {
    const e = m.index + m[0].length;
    if (a < e && b > m.index) return value.slice(0, m.index) + m[1] + value.slice(e);
  }
  while (a < b && /\s/.test(value[a])) a += 1;
  while (b > a && /\s/.test(value[b - 1])) b -= 1;
  if (a === b) return value;
  return `${value.slice(0, a)}||${value.slice(a, b)}||${value.slice(b)}`;
}
