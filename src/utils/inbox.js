// Mémoire de la messagerie : liste, brouillons, derniers messages vus, et
// l'animation de la photo qui passe de la liste à la discussion (et retour).
export const kept = { userId: null, list: null, scroll: {} };

export const chatKeyOf = (c) => `${c.is_group ? "g" : "c"}${c.id}`;
export const calmMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

export function knownPeer(key) {
  const c = kept.list?.find((x) => chatKeyOf(x) === key);
  if (!c) return null;
  return c.is_group
    ? { id: c.id, username: c.groupName, profilePicture: c.groupPicture }
    : { id: c.user_id, username: c.username, profilePicture: c.profilePicture };
}

/* ---------- Derniers messages déjà vus (réouverture immédiate) ---------- */
const seen = new Map();
export function keepMessages(userId, key, list) {
  const id = `${userId}|${key}`;
  seen.delete(id);
  seen.set(id, list.filter((m) => !m._temp).slice(-60).map(({ _k, _in, ...m }) => m));
  if (seen.size > 15) seen.delete(seen.keys().next().value);
}
export const keptMessages = (userId, key) => seen.get(`${userId}|${key}`) || null;

/* ---------- Brouillons ---------- */
const DRAFTS = "onvm_drafts";
function readDrafts() {
  try { return JSON.parse(localStorage.getItem(DRAFTS) || "{}") || {}; } catch { return {}; }
}
export const draftOf = (userId, key) => readDrafts()[`${userId}|${key}`] || "";
export function saveDraft(userId, key, text) {
  const all = readDrafts();
  const id = `${userId}|${key}`;
  const value = String(text || "");
  if ((all[id] || "") === value) return;
  if (value.trim()) all[id] = value.slice(0, 4000);
  else delete all[id];
  try { localStorage.setItem(DRAFTS, JSON.stringify(all)); } catch { /* stockage plein */ }
}

/* ---------- La photo qui vole ---------- */
let flight = null;
const FLIGHT_MS = 420;
const EASE = "cubic-bezier(.22,.9,.24,1)";

export function setFlight(kind, key, element) {
  const box = element?.getBoundingClientRect?.();
  if (!box?.width || calmMotion()) { flight = null; return; }
  const photo = [...element.querySelectorAll("img")].pop();
  flight = { kind, key, box, src: photo?.currentSrc || photo?.src || "", radius: getComputedStyle(element).borderRadius, at: Date.now() };
}
export function takeFlight(kind, key) {
  const f = flight;
  if (!f || f.kind !== kind || (key && f.key !== key)) return null;
  flight = null;
  return Date.now() - f.at < 1500 ? f : null;
}
export function fly(f, target) {
  const to = target?.getBoundingClientRect?.();
  if (!f || !to?.width || !target.animate) return;
  const el = document.createElement("span");
  el.className = "onvm-fly";
  el.style.cssText = `left:${f.box.left}px;top:${f.box.top}px;width:${f.box.width}px;height:${f.box.height}px;border-radius:${f.radius || "50%"}`;
  if (f.src) { const img = new Image(); img.src = f.src; img.alt = ""; el.appendChild(img); }
  document.body.appendChild(el);
  target.style.opacity = "0";
  const done = () => { target.style.opacity = ""; el.remove(); };
  const run = el.animate(
    [{ transform: "none" }, { transform: `translate(${to.left - f.box.left}px,${to.top - f.box.top}px) scale(${to.width / f.box.width},${to.height / f.box.height})` }],
    { duration: FLIGHT_MS, easing: EASE, fill: "forwards" }
  );
  run.onfinish = done;
  run.oncancel = done;
  setTimeout(done, FLIGHT_MS + 200);
}

// L'ancienne page glisse derrière pendant que la discussion arrive
export function leaveGhost(page) {
  if (!page?.animate || calmMotion()) return;
  const ghost = page.cloneNode(true);
  ghost.querySelectorAll("nav, canvas").forEach((n) => n.remove());
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText = `position:fixed;left:0;right:0;top:${-window.scrollY}px;z-index:-1;pointer-events:none`;
  document.body.appendChild(ghost);
  ghost.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(-24%)", opacity: 0.6 }], { duration: FLIGHT_MS, easing: EASE, fill: "forwards" });
  setTimeout(() => ghost.remove(), FLIGHT_MS + 60);
}
