// Traduction d'un texte français en nouchi (argot ivoirien).
// Base de mots + mots du dico ONVM votés par la communauté.
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

// "français" → "nouchi" (les expressions longues d'abord)
const BASE = [
  ["on va bien s’amuser", "on va s’enjailler"],
  ["on va bien s'amuser", "on va s’enjailler"],
  ["ça va être très bien", "ça va être enjaillement total"],
  ["je suis fatigué", "je suis daba"],
  ["je suis fatiguée", "je suis daba"],
  ["n’importe quoi", "gnangnan"],
  ["n'importe quoi", "gnangnan"],
  ["tout le monde", "tout le monde là"],
  ["mon ami", "mon pain"],
  ["mon amie", "ma go"],
  ["mes amis", "mes môgôs"],
  ["les amis", "les môgôs"],
  ["mon frère", "mon vié père"],
  ["ma sœur", "ma petite"],
  ["ma copine", "ma go"],
  ["mon copain", "mon gars"],
  ["la fille", "la go"],
  ["une fille", "une go"],
  ["les filles", "les gos"],
  ["un garçon", "un gbonhi"],
  ["les garçons", "les gbonhis"],
  ["l’argent", "l’wari"],
  ["l'argent", "l’wari"],
  ["de l’argent", "du wari"],
  ["de l'argent", "du wari"],
  ["argent", "wari"],
  ["manger", "daba"],
  ["mange", "daba"],
  ["s’amuser", "s’enjailler"],
  ["s'amuser", "s’enjailler"],
  ["amuse", "enjaille"],
  ["la fête", "l’enjaillement"],
  ["une fête", "un enjaillement"],
  ["viens vite", "viens dêh"],
  ["vite", "dêh"],
  ["beaucoup", "kpakpato"],
  ["très bien", "gbê"],
  ["c’est bien", "c’est gbê"],
  ["c'est bien", "c’est gbê"],
  ["vraiment", "dèh"],
  ["mentir", "boucan"],
  ["mensonge", "boucan"],
  ["travail", "boulot"],
  ["travailler", "chercher l’wari"],
  ["voiture", "caisse"],
  ["maison", "baraque"],
  ["partir", "s’en aller"],
  ["je pars", "je m’en vais"],
  ["regarde", "yé"],
  ["comprendre", "capter"],
  ["comprends", "captes"],
  ["compris", "capté"],
  ["parents", "vieux"],
  ["papa", "vieux père"],
  ["maman", "vieille mère"],
  ["policier", "gnaga"],
  ["problème", "palabre"],
  ["problèmes", "palabres"],
  ["dispute", "palabre"],
  ["fatigué", "daba"],
  ["salut", "on dit quoi"],
  ["bonjour", "on dit quoi"],
  ["comment ça va", "on dit quoi"],
  ["ça va", "c’est comment"],
  ["d’accord", "y a pas drap"],
  ["d'accord", "y a pas drap"],
  ["pas de problème", "y a pas drap"],
  ["joli", "frais"],
  ["jolie", "fraîche"],
  ["beau", "frais"],
  ["belle", "fraîche"],
  ["riche", "boss"],
  ["patron", "boss"],
  ["ami", "pain"],
  ["amie", "go"],
  ["amis", "môgôs"],
];

const CACHE = "onvm_nouchi_dico";
let community = null;

function loadCommunity() {
  if (community) return community;
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    community = c && Date.now() - c.at < 6 * 3600 * 1000 ? c.words : [];
    if (!c || Date.now() - c.at >= 6 * 3600 * 1000) refreshCommunity();
  } catch {
    community = [];
  }
  return community;
}

export async function refreshCommunity() {
  try {
    const r = await fetch(`${API}/api/nouchi?limit=300`);
    const rows = r.ok ? await r.json() : [];
    // un mot proposé compte dès 3 votes
    const words = rows.filter((w) => w.votes >= 3).map((w) => [String(w.meaning).toLowerCase(), w.word]);
    community = words;
    localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), words }));
  } catch { /* hors ligne */ }
}

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keepCase(source, target) {
  if (source[0] && source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

export function toNouchi(text) {
  let out = String(text || "");
  const pairs = [...loadCommunity(), ...BASE].sort((a, b) => b[0].length - a[0].length);
  const done = [];
  pairs.forEach(([fr, nou]) => {
    const re = new RegExp(`(^|[^\\p{L}])(${escape(fr)})(?=$|[^\\p{L}])`, "giu");
    out = out.replace(re, (m, pre, word) => {
      const token = `\u0000${done.length}\u0000`;
      done.push(keepCase(word, nou));
      return pre + token;
    });
  });
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => done[Number(i)]);
}

// Le texte a-t-il au moins un mot qu'on sait dire en nouchi ?
export function hasNouchi(text) {
  const t = String(text || "");
  return toNouchi(t) !== t;
}
