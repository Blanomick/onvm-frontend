// Mode « petit forfait » : économise les mégas.
// - images plus légères, vidéos qui ne démarrent qu'au toucher dans le fil ;
// - s'active tout seul quand le réseau est faible ;
// - compteur des mégas utilisés par ONVM ce mois-ci.
import { useEffect, useState } from "react";

const KEY = "onvm_data_saver";
const USAGE = "onvm_data_usage";
const DEFAULTS = { on: false, auto: true, images: "light", autoplay: "wifi", preload: false, limitMb: 1024, warn: true };

export function getSettings() {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || "{}") || {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage plein */ }
  window.dispatchEvent(new CustomEvent("onvm:datasaver", { detail: next }));
  return next;
}

export function weakNetwork() {
  const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!c) return false;
  if (c.saveData) return true;
  if (["slow-2g", "2g", "3g"].includes(c.effectiveType)) return true;
  return typeof c.downlink === "number" && c.downlink > 0 && c.downlink < 1.2;
}

function onWifi() {
  const c = navigator.connection;
  if (!c || !c.type) return false;
  return c.type === "wifi" || c.type === "ethernet";
}

export function isSaving() {
  const s = getSettings();
  return !!(s.on || (s.auto && weakNetwork()));
}

export function lightImages() {
  return isSaving() && getSettings().images === "light";
}

// Les vidéos du fil peuvent-elles démarrer toutes seules ?
export function canAutoplay() {
  if (!isSaving()) return true;
  const { autoplay } = getSettings();
  if (autoplay === "always") return true;
  if (autoplay === "never") return false;
  return onWifi();
}

export function canPreload() {
  return !isSaving() || getSettings().preload;
}

// --- Compteur de mégas -----------------------------------------------------
const monthKey = () => new Date().toISOString().slice(0, 7);

export function getUsage() {
  try {
    const u = JSON.parse(localStorage.getItem(USAGE) || "{}");
    if (u.month === monthKey()) return { bytes: 0, saved: 0, warned: false, ...u };
  } catch { /* rien */ }
  return { month: monthKey(), bytes: 0, saved: 0, warned: false };
}

let pending = { bytes: 0, saved: 0 };
let flushTimer = null;
function flush() {
  flushTimer = null;
  const u = getUsage();
  u.bytes += pending.bytes;
  u.saved += pending.saved;
  pending = { bytes: 0, saved: 0 };
  const s = getSettings();
  if (s.warn && !u.warned && s.limitMb && u.bytes >= s.limitMb * 1024 * 1024 * 0.8) {
    u.warned = true;
    window.dispatchEvent(new CustomEvent("onvm:datawarn", { detail: { usedMb: Math.round(u.bytes / 1048576), limitMb: s.limitMb } }));
  }
  try { localStorage.setItem(USAGE, JSON.stringify(u)); } catch { /* rien */ }
  window.dispatchEvent(new CustomEvent("onvm:datausage", { detail: u }));
}
function add(bytes, saved = 0) {
  pending.bytes += bytes;
  pending.saved += saved;
  if (!flushTimer) flushTimer = setTimeout(flush, 4000);
}

// Une vidéo du fil qu'on n'a pas lancée = des mégas économisés (≈ 2,5 Mo)
export function countSavedVideo() { add(0, 2.5 * 1048576); }
// Une image allégée ≈ 150 Ko économisés
export function countSavedImage() { add(0, 150 * 1024); }

let meterStarted = false;
export function startUsageMeter() {
  if (meterStarted || typeof PerformanceObserver === "undefined") return;
  meterStarted = true;
  try {
    const obs = new PerformanceObserver((list) => {
      let total = 0;
      list.getEntries().forEach((e) => {
        total += e.transferSize || e.encodedBodySize || 0;
      });
      if (total) add(total);
    });
    obs.observe({ type: "resource", buffered: true });
  } catch { /* navigateur trop ancien */ }
  window.addEventListener("pagehide", () => flushTimer && flush());
}

export function resetUsage() {
  try { localStorage.removeItem(USAGE); } catch { /* rien */ }
  window.dispatchEvent(new CustomEvent("onvm:datausage", { detail: getUsage() }));
}

// Hook React : se met à jour quand les réglages ou le réseau changent
export function useDataSaver() {
  const [state, setState] = useState(() => ({ settings: getSettings(), saving: isSaving(), weak: weakNetwork() }));
  useEffect(() => {
    const update = () => setState({ settings: getSettings(), saving: isSaving(), weak: weakNetwork() });
    window.addEventListener("onvm:datasaver", update);
    const c = navigator.connection;
    c?.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("onvm:datasaver", update);
      c?.removeEventListener?.("change", update);
    };
  }, []);
  return state;
}

export function useUsage() {
  const [u, setU] = useState(getUsage);
  useEffect(() => {
    const update = () => setU(getUsage());
    window.addEventListener("onvm:datausage", update);
    const t = setInterval(update, 5000);
    return () => { window.removeEventListener("onvm:datausage", update); clearInterval(t); };
  }, []);
  return u;
}
