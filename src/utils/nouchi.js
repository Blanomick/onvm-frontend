// Langues de l'appli.
// - Nouchi : on remplace seulement les textes de l'interface par leur version
//   nouchi (mélange de français de rue et d'argot ivoirien).
// - Anglais, chinois, russe : toute l'interface est traduite.
// Les publications, commentaires et messages des gens ne sont jamais modifiés.
import TRANSLATIONS from "../i18n/translations";

// Pour ajouter ou corriger un mot nouchi : "texte affiché en français": "version nouchi".
export const NOUCHI = {
  // Fil
  "Pour toi": "Pour toi mon vié",
  "Abonnements": "Mes môgôs",
  "Récent": "Ça vient de tomber",
  "# Tendances": "# Ça chauffe",
  "Tendances": "Ça chauffe",
  "📍 Près de moi": "📍 Mon quartier",
  "Près de moi": "Mon quartier",
  "🔴 Lives": "🔴 En direct",
  "Lire la suite": "Lis tout",
  "Réduire": "Diminue",

  // Actions
  "Publier": "Lance ça",
  "Partager": "Fais tourner",
  "Envoyer": "Envoie",
  "Copier": "Copie",
  "Copié": "C’est copié",
  "Suivre": "Suivre le môgô",
  "Abonné": "Je suis dedans",
  "Annuler": "Laisse tomber",
  "Fermer": "Laisse",
  "Changer": "Change",
  "Réessayer": "Essaie encore",
  "Modifier le profil": "Arranger mon profil",
  "Se déconnecter": "Je m’en vais",
  "Message": "Écris-lui",

  // Pages
  "Paramètres": "Mes réglages",
  "Notifications": "Les nouvelles",
  "Vidéos": "Vidéos",
  "Lives": "Les lives",
  "Lancer un live": "Lance ton live",
  "🔴 Passer en direct": "🔴 On est en direct !",
  "Voisins": "Gens du quartier",
  "Publications": "Les posts",
  "Activer le son": "Mets le son",
  "Partager la publication": "Fais tourner le post",
  "Partager le profil": "Fais tourner le profil",
  "Envoyer à un ami ONVM": "Envoie à un môgô d’ONVM",
  "Où es-tu ?": "Tu es dans quel coin ?",
  "Ce live est terminé.": "Le live est fini, on est ensemble.",
  "Personne n’est en direct pour le moment.": "Y a personne en direct pour l’instant.",
  "en train d’écrire…": "est en train de taper…",
  "En ligne": "Est là",
  "Hors ligne": "N’est pas là",

  // Champs (textes d'aide)
  "Message...": "On dit quoi ?",
  "Commenter…": "Dis ton gbê…",
  "Rechercher": "Cherche",
  "Rechercher une conversation": "Cherche une discussion",
  "Chercher un #hashtag": "Cherche un #hashtag",
  "Qu’as-tu envie de partager ? Ajoute des #hashtags et @mentionne tes amis":
    "On dit quoi ? Ajoute des #hashtags et @mentionne tes gars",
};

export const LANGUAGES = [
  { code: "fr", flag: "🇫🇷", name: "Français", hint: "Langue d’origine", html: "fr" },
  { code: "nouchi", flag: "🇨🇮", name: "Nouchi", hint: "Ambiance 100 % ivoirienne", html: "fr" },
  { code: "en", flag: "🇺🇸", name: "English", hint: "American English", html: "en" },
  { code: "zh", flag: "🇨🇳", name: "中文", hint: "简体中文", html: "zh-CN" },
  { code: "ru", flag: "🇷🇺", name: "Русский", hint: "Весь интерфейс", html: "ru" },
];

const STORAGE_KEY = "onvm_langue";
const FULL = ["en", "zh", "ru"];

export function getLang() {
  try {
    const code = localStorage.getItem(STORAGE_KEY) || "fr";
    return LANGUAGES.some((l) => l.code === code) ? code : "fr";
  } catch {
    return "fr";
  }
}

export function setLang(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // ignore
  }
  // On recharge pour repartir des textes d'origine
  window.location.reload();
}

export function isNouchi() {
  return getLang() !== "fr";
}

export function setNouchi(enabled) {
  setLang(enabled ? "nouchi" : "fr");
}

/* ---------- Dictionnaire actif ---------- */
let exact = {};
let patterns = [];
let full = false;

function escapeRegex(text) {
  return text.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
}

function buildDictionary() {
  const code = getLang();
  full = FULL.includes(code);
  exact = code === "nouchi" ? NOUCHI : TRANSLATIONS[code] || {};
  patterns = [];
  Object.entries(exact).forEach(([source, target]) => {
    if (!source.includes("{}")) return;
    const parts = source.split("{}").map(escapeRegex);
    patterns.push({ regex: new RegExp(`^${parts.join("(.*?)")}$`), target });
  });
  // Les plus longs d'abord : plus précis
  patterns.sort((a, b) => b.regex.source.length - a.regex.source.length);
}

function fill(target, values) {
  let next = 0;
  return target.replace(/\{(\d*)\}/g, (_, n) => {
    const index = n === "" ? next++ : Number(n);
    const value = values[index] ?? "";
    return translatePhrase(value.trim()) === value.trim() ? value : translatePhrase(value.trim());
  });
}

const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
};
const FR_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DATE_RE = new RegExp(`^(\\d{1,2}) (${FR_MONTHS.join("|")})( \\d{4})?$`, "i");

export function translatePhrase(text) {
  if (!text) return text;
  if (exact[text]) return exact[text];
  if (!full) return text;
  for (const { regex, target } of patterns) {
    const match = regex.exec(text);
    if (match) return fill(target, match.slice(1));
  }
  const date = DATE_RE.exec(text);
  if (date) {
    const month = FR_MONTHS.indexOf(date[2].toLowerCase());
    const year = date[3] ? date[3].trim() : "";
    const code = getLang();
    if (code === "zh") return `${year ? `${year}年` : ""}${month + 1}月${date[1]}日`;
    if (code === "en") return `${MONTHS.en[month]} ${date[1]}${year ? `, ${year}` : ""}`;
    return `${date[1]} ${MONTHS.ru[month]}${year ? ` ${year}` : ""}`;
  }
  return text;
}

const SKIP =
  "[data-no-nouchi], textarea, [contenteditable], .publication-text, .onvm-post-copy, " +
  ".mobile-message-bubble, .onvm-translated, .onvm-story-ov, .onvm-story-stage__maintext, .onvm-viewer-moment__foot p, " +
  ".onvm-insights__row q, .onvm-insights__answers span, .onvm-msg-poll__question, .onvm-msg-poll__label, " +
  ".message-html, .onvm-tagpost__text, .onvm-live__chat, .onvm-shared__text, " +
  ".onvm-comments p, .onvm-reel__caption, .onvm-profile-bio, .onvm-profile-name";
const UI =
  "button, a, label, h1, h2, h3, h4, nav, small, strong, [role='tab'], [role='status'], " +
  ".onvm-presence, .onvm-feed-tabs, option";

function translateText(node) {
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP) || (!full && !parent.closest(UI))) return;
  if (parent.tagName === "SCRIPT" || parent.tagName === "STYLE") return;
  const raw = node.nodeValue;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const next = translatePhrase(trimmed);
  if (next && next !== trimmed) node.nodeValue = raw.replace(trimmed, next);
}

function translateElement(element) {
  if ((element.tagName === "INPUT" || element.tagName === "TEXTAREA") && element.placeholder) {
    const next = translatePhrase(element.placeholder.trim());
    if (next !== element.placeholder.trim()) element.placeholder = next;
  }
  if (element.closest?.(SKIP)) return;
  if (full) {
    ["aria-label", "title", "alt"].forEach((name) => {
      const value = element.getAttribute?.(name);
      if (!value) return;
      const next = translatePhrase(value.trim());
      if (next !== value.trim()) element.setAttribute(name, next);
    });
  }
}

function translateTree(root) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) {
    translateText(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  translateElement(root);
  root
    .querySelectorAll?.(full ? "input[placeholder], textarea[placeholder], [aria-label], [title], img[alt]" : "input[placeholder], textarea[placeholder]")
    .forEach(translateElement);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    translateText(node);
    node = walker.nextNode();
  }
}

let observer = null;

export function startNouchi() {
  if (typeof document === "undefined" || observer || !isNouchi()) return;
  buildDictionary();
  const lang = LANGUAGES.find((l) => l.code === getLang());
  if (full && lang) {
    document.documentElement.lang = lang.html;
    // Boîtes de confirmation et alertes du navigateur
    const confirmNative = window.confirm.bind(window);
    const alertNative = window.alert.bind(window);
    window.confirm = (message) => confirmNative(translatePhrase(String(message ?? "").trim()));
    window.alert = (message) => alertNative(translatePhrase(String(message ?? "").trim()));
  }
  translateTree(document.body);

  let queued = new Set();
  let scheduled = false;
  observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.type === "characterData") queued.add(mutation.target);
      else if (mutation.type === "attributes") queued.add(mutation.target);
      else mutation.addedNodes.forEach((node) => queued.add(node));
    });
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      const batch = queued;
      queued = new Set();
      scheduled = false;
      batch.forEach((node) => node.isConnected && translateTree(node));
    });
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: full ? ["placeholder", "aria-label", "title", "alt"] : ["placeholder"],
  });
}
