// Indicatifs téléphoniques : [code ISO, nom, indicatif, nb de chiffres du numéro national min, max]
// (la longueur sert seulement à vérifier qu'un numéro est complet)
const RAW = [
  ["CI", "Côte d’Ivoire", "225", 10, 10], ["SN", "Sénégal", "221", 9, 9], ["ML", "Mali", "223", 8, 8],
  ["BF", "Burkina Faso", "226", 8, 8], ["GN", "Guinée", "224", 9, 9], ["TG", "Togo", "228", 8, 8],
  ["BJ", "Bénin", "229", 8, 10], ["NE", "Niger", "227", 8, 8], ["CM", "Cameroun", "237", 9, 9],
  ["GH", "Ghana", "233", 9, 10], ["NG", "Nigeria", "234", 10, 11], ["LR", "Liberia", "231", 7, 9],
  ["SL", "Sierra Leone", "232", 8, 8], ["GM", "Gambie", "220", 7, 7], ["GW", "Guinée-Bissau", "245", 7, 9],
  ["MR", "Mauritanie", "222", 8, 8], ["CV", "Cap-Vert", "238", 7, 7], ["GA", "Gabon", "241", 7, 8],
  ["CG", "Congo-Brazzaville", "242", 9, 9], ["CD", "RD Congo", "243", 9, 9], ["CF", "Centrafrique", "236", 8, 8],
  ["TD", "Tchad", "235", 8, 8], ["GQ", "Guinée équatoriale", "240", 9, 9], ["MA", "Maroc", "212", 9, 9],
  ["DZ", "Algérie", "213", 9, 9], ["TN", "Tunisie", "216", 8, 8], ["EG", "Égypte", "20", 10, 10],
  ["LY", "Libye", "218", 9, 9], ["KE", "Kenya", "254", 9, 9], ["TZ", "Tanzanie", "255", 9, 9],
  ["UG", "Ouganda", "256", 9, 9], ["RW", "Rwanda", "250", 9, 9], ["BI", "Burundi", "257", 8, 8],
  ["ET", "Éthiopie", "251", 9, 9], ["ZA", "Afrique du Sud", "27", 9, 9], ["AO", "Angola", "244", 9, 9],
  ["MG", "Madagascar", "261", 9, 9], ["MU", "Maurice", "230", 7, 8], ["DJ", "Djibouti", "253", 8, 8],
  ["KM", "Comores", "269", 7, 7], ["FR", "France", "33", 9, 9], ["BE", "Belgique", "32", 8, 9],
  ["CH", "Suisse", "41", 9, 9], ["LU", "Luxembourg", "352", 6, 11], ["DE", "Allemagne", "49", 6, 13],
  ["IT", "Italie", "39", 6, 11], ["ES", "Espagne", "34", 9, 9], ["PT", "Portugal", "351", 9, 9],
  ["GB", "Royaume-Uni", "44", 9, 10], ["IE", "Irlande", "353", 7, 9], ["NL", "Pays-Bas", "31", 9, 9],
  ["SE", "Suède", "46", 7, 10], ["NO", "Norvège", "47", 8, 8], ["DK", "Danemark", "45", 8, 8],
  ["PL", "Pologne", "48", 9, 9], ["RU", "Russie", "7", 10, 10], ["TR", "Turquie", "90", 10, 10],
  ["US", "États-Unis", "1", 10, 10], ["CA", "Canada", "1", 10, 10], ["BR", "Brésil", "55", 10, 11],
  ["MX", "Mexique", "52", 10, 10], ["HT", "Haïti", "509", 8, 8], ["AR", "Argentine", "54", 10, 11],
  ["CN", "Chine", "86", 11, 11], ["JP", "Japon", "81", 9, 10], ["KR", "Corée du Sud", "82", 9, 10],
  ["IN", "Inde", "91", 10, 10], ["AE", "Émirats arabes unis", "971", 8, 9], ["SA", "Arabie saoudite", "966", 9, 9],
  ["QA", "Qatar", "974", 8, 8], ["LB", "Liban", "961", 7, 8], ["IL", "Israël", "972", 8, 9],
  ["AU", "Australie", "61", 9, 9],
];

export const COUNTRIES = RAW.map(([iso, name, dial, min, max]) => ({ iso, name, dial, min, max }))
  .sort((a, b) => a.name.localeCompare(b.name, "fr"));

export const POPULAR = ["SN", "ML", "BF", "FR", "US", "CM", "GH", "TG", "BJ", "GN"];

export const byIso = (iso) => COUNTRIES.find((c) => c.iso === iso) || COUNTRIES.find((c) => c.iso === "CI");

// 🇨🇮 à partir du code ISO
export const flagOf = (iso) =>
  String(iso || "").toUpperCase().replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));

// Pays du téléphone (fuseau horaire puis langue), Côte d'Ivoire sinon
const TZ = {
  "Africa/Abidjan": "CI", "Africa/Dakar": "SN", "Africa/Bamako": "ML", "Africa/Ouagadougou": "BF", "Africa/Conakry": "GN",
  "Africa/Lome": "TG", "Africa/Porto-Novo": "BJ", "Africa/Niamey": "NE", "Africa/Douala": "CM", "Africa/Accra": "GH",
  "Africa/Lagos": "NG", "Africa/Monrovia": "LR", "Africa/Freetown": "SL", "Africa/Libreville": "GA", "Africa/Brazzaville": "CG",
  "Africa/Kinshasa": "CD", "Africa/Lubumbashi": "CD", "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Tunis": "TN",
  "Africa/Cairo": "EG", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA", "Europe/Paris": "FR", "Europe/Brussels": "BE",
  "Europe/Zurich": "CH", "Europe/Berlin": "DE", "Europe/Rome": "IT", "Europe/Madrid": "ES", "Europe/Lisbon": "PT",
  "Europe/London": "GB", "Europe/Amsterdam": "NL", "America/New_York": "US", "America/Chicago": "US", "America/Los_Angeles": "US",
  "America/Toronto": "CA", "America/Montreal": "CA", "America/Port-au-Prince": "HT", "Asia/Dubai": "AE",
};
export function guessCountry() {
  try {
    const saved = localStorage.getItem("onvm_cc");
    if (saved && COUNTRIES.some((c) => c.iso === saved)) return saved;
  } catch { /* ignore */ }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (TZ[tz]) return TZ[tz];
  } catch { /* ignore */ }
  const region = String(navigator.language || "").split("-")[1];
  if (region && COUNTRIES.some((c) => c.iso === region.toUpperCase())) return region.toUpperCase();
  return "CI";
}

// Garde seulement les chiffres du numéro national (sans le 0 de tête sauf en Côte d'Ivoire, où il fait partie du numéro)
export function nationalDigits(country, value) {
  let d = String(value || "").replace(/\D/g, "");
  if (d.startsWith(country.dial) && d.length > country.max) d = d.slice(country.dial.length);
  if (country.iso !== "CI" && d.length > country.min && d.startsWith("0")) d = d.replace(/^0+/, "");
  return d.slice(0, country.max + 1);
}

// Affichage en blocs : « 07 07 12 34 56 »
export function formatNational(country, digits) {
  if (!digits) return "";
  if (country.dial === "1" && digits.length > 3) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)}${digits.length > 6 ? " " + digits.slice(6, 10) : ""}`.trim();
  }
  if (country.iso === "FR" || country.iso === "BE") return [digits.slice(0, 1), ...(digits.slice(1).match(/.{1,2}/g) || [])].join(" ");
  return (digits.match(/.{1,2}/g) || []).join(" ");
}

export const isComplete = (country, digits) => digits.length >= country.min && digits.length <= country.max;
export const toE164 = (country, digits) => `+${country.dial}${digits}`;
