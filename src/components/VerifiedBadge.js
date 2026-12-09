import React, { useEffect, useState } from "react";

// Badges façon « vérifié » : bleu (forte audience, automatique),
// jaune (personnalité, donné par ONVM), noir (donné par ONVM).
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const SEAL = "M23.4 12.0L23.1 12.7L22.2 13.3L21.3 13.9L20.9 14.4L21.0 15.1L21.5 15.9L21.9 16.9L21.9 17.7L21.2 18.2L20.2 18.3L19.2 18.3L18.5 18.5L18.3 19.2L18.3 20.2L18.2 21.2L17.7 21.9L16.9 21.9L15.9 21.5L15.1 21.0L14.4 20.9L13.9 21.3L13.3 22.2L12.7 23.1L12.0 23.4L11.3 23.1L10.7 22.2L10.1 21.3L9.6 20.9L8.9 21.0L8.1 21.5L7.1 21.9L6.3 21.9L5.8 21.2L5.7 20.2L5.7 19.2L5.5 18.5L4.8 18.3L3.8 18.3L2.8 18.2L2.1 17.7L2.1 16.9L2.5 15.9L3.0 15.1L3.1 14.4L2.7 13.9L1.8 13.3L0.9 12.7L0.6 12.0L0.9 11.3L1.8 10.7L2.7 10.1L3.1 9.6L3.0 8.9L2.5 8.1L2.1 7.1L2.1 6.3L2.8 5.8L3.8 5.7L4.8 5.7L5.5 5.5L5.7 4.8L5.7 3.8L5.8 2.8L6.3 2.1L7.1 2.1L8.1 2.5L8.9 3.0L9.6 3.1L10.1 2.7L10.7 1.8L11.3 0.9L12.0 0.6L12.7 0.9L13.3 1.8L13.9 2.7L14.4 3.1L15.1 3.0L15.9 2.5L16.9 2.1L17.7 2.1L18.2 2.8L18.3 3.8L18.3 4.8L18.5 5.5L19.2 5.7L20.2 5.7L21.2 5.8L21.9 6.3L21.9 7.1L21.5 8.1L21.0 8.9L20.9 9.6L21.3 10.1L22.2 10.7L23.1 11.3Z";

const cache = new Map(); // id -> badge | null
const waiting = new Map(); // id -> [resolve]
let timer = null;

function flush() {
  timer = null;
  const ids = [...waiting.keys()];
  if (!ids.length) return;
  const batch = new Map(waiting);
  waiting.clear();
  fetch(`${API}/api/badges?ids=${ids.join(",")}`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((data) => {
      batch.forEach((resolvers, id) => {
        const value = data?.[id] || null;
        cache.set(id, value);
        resolvers.forEach((resolve) => resolve(value));
      });
    });
}

export function loadBadge(userId) {
  const id = String(userId || "");
  if (!id || !/^\d+$/.test(id)) return Promise.resolve(null);
  if (cache.has(id)) return Promise.resolve(cache.get(id));
  return new Promise((resolve) => {
    if (!waiting.has(id)) waiting.set(id, []);
    waiting.get(id).push(resolve);
    if (!timer) timer = setTimeout(flush, 40);
  });
}

export function forgetBadge(userId) {
  cache.delete(String(userId));
}

const COLORS = {
  blue: { a: "#4FB6FF", b: "#1D7FE0", c: "#1265C2", check: "#ffffff", label: "Compte à forte audience" },
  gold: { a: "#FFE07A", b: "#F2B21B", c: "#C98500", check: "#ffffff", label: "Personnalité vérifiée par ONVM" },
  black: { a: "#4A4A4F", b: "#141416", c: "#000000", check: "#F3D27A", label: "Badge noir ONVM" },
};

export function BadgeIcon({ badge, size = 16, title }) {
  const c = COLORS[badge];
  if (!c) return null;
  const id = `vb-${badge}`;
  return (
    <svg
      className="onvm-vbadge"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={title || c.label}
      style={{ flexShrink: 0, verticalAlign: "-0.15em", marginLeft: 4 }}
    >
      <title>{title || c.label}</title>
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.a} />
          <stop offset="0.55" stopColor={c.b} />
          <stop offset="1" stopColor={c.c} />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={SEAL} fill={`url(#${id}-f)`} />
      <ellipse cx="10.4" cy="7.2" rx="6.2" ry="3.4" fill={`url(#${id}-g)`} />
      <path d="M7.4 12.3l3 3 6.2-6.4" fill="none" stroke={c.check} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// <VerifiedBadge userId={12} /> : rien s'il n'a pas de badge
export default function VerifiedBadge({ userId, size = 16, badge: given }) {
  const [badge, setBadge] = useState(given ?? cache.get(String(userId)) ?? null);
  useEffect(() => {
    if (given !== undefined) return undefined;
    let alive = true;
    loadBadge(userId).then((value) => alive && setBadge(value));
    return () => {
      alive = false;
    };
  }, [userId, given]);
  return badge ? <BadgeIcon badge={badge} size={size} /> : null;
}
