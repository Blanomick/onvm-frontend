// Mentions ONVM : on tape @koffi, mais on ne voit que « Koffi » en gras.
// Dans la base, le texte garde « @koffi » (notifications, recherche) ;
// seul l'affichage cache le @.
import React, { useLayoutEffect, useRef } from "react";

const ALL = ["tous", "everyone", "all"];

export function displayName(username) {
  const n = String(username || "").replace(/^@/, "");
  if (ALL.includes(n.toLowerCase())) return "Tout le monde";
  return n.charAt(0).toUpperCase() + n.slice(1);
}

// Nom à afficher pour une personne : un compte créé avec son e-mail
// comme nom affiche « Othnielange53 » au lieu de « othnielange53@gmail.com ».
export function personName(username, fallback = "Membre") {
  const raw = String(username || "").trim();
  if (!raw) return fallback;
  const base = raw.includes("@") ? raw.split("@")[0].replace(/[._-]+/g, " ").trim() : raw;
  if (!base) return fallback;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Remplace « @kof » (avant le curseur) par « Koffi » et retient la mention
export function applyPick(text, caret, username) {
  const at = caret ?? text.length;
  const label = displayName(username);
  const before = text.slice(0, at).replace(/@[\p{L}\p{N}_.'’-]*$/u, `${label} `);
  return { text: before + text.slice(at), caret: before.length, mention: { label, username } };
}

// Ne garde que les mentions encore présentes dans le texte
export function pruneMentions(text, mentions) {
  return (mentions || []).filter((m) => labelRe(m.label).test(text));
}

function labelRe(label) {
  return new RegExp(`(^|[^\\p{L}\\p{N}_@])(${escapeRe(label)})(?![\\p{L}\\p{N}_])`, "u");
}

// Avant l'envoi : « Koffi » → « @koffi »
export function encodeMentions(text, mentions) {
  let out = String(text || "");
  const seen = new Set();
  (mentions || []).forEach((m) => {
    if (seen.has(m.label)) return;
    seen.add(m.label);
    const re = new RegExp(labelRe(m.label).source, "gu");
    out = out.replace(re, (_, pre) => `${pre}@${m.username}`);
  });
  return out;
}

// Pour modifier un message : « @koffi » → « Koffi » + mention retenue
export function decodeMentions(text) {
  const mentions = [];
  const out = String(text || "").replace(/(^|[^\p{L}\p{N}_@/.])@([\p{L}\p{N}_.-]{2,40})/gu, (_, pre, user) => {
    const username = user.replace(/[.-]+$/, "");
    const label = displayName(username);
    mentions.push({ label, username });
    return `${pre}${label}${user.slice(username.length)}`;
  });
  return { text: out, mentions };
}

// Calque posé sous la zone d'écriture : dessine le texte avec les noms en gras.
// Le gras est « dessiné » (contour) pour ne pas décaler le curseur.
export function MentionMirror({ text, mentions, inputRef }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const input = inputRef?.current;
    const mirror = ref.current;
    if (!input || !mirror) return undefined;
    const cs = window.getComputedStyle(input);
    [
      "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "wordSpacing",
      "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
      "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "textAlign", "textIndent",
    ].forEach((p) => { mirror.style[p] = cs[p]; });
    mirror.style.left = `${input.offsetLeft}px`;
    mirror.style.top = `${input.offsetTop}px`;
    mirror.style.width = `${input.offsetWidth}px`;
    mirror.style.height = `${input.offsetHeight}px`;
    const sync = () => { mirror.scrollTop = input.scrollTop; };
    sync();
    input.addEventListener("scroll", sync);
    return () => input.removeEventListener("scroll", sync);
  });

  const labels = [...new Set((mentions || []).map((m) => m.label))];
  let nodes = [String(text || "")];
  labels.forEach((label) => {
    const re = new RegExp(labelRe(label).source, "gu");
    nodes = nodes.flatMap((node) => {
      if (typeof node !== "string") return [node];
      const parts = [];
      let last = 0;
      for (const m of node.matchAll(re)) {
        const start = m.index + m[1].length;
        if (start > last) parts.push(node.slice(last, start));
        parts.push(<b key={`${label}-${start}-${parts.length}`} className="onvm-mention-ink">{label}</b>);
        last = start + label.length;
      }
      if (last < node.length) parts.push(node.slice(last));
      return parts;
    });
  });

  return (
    <div ref={ref} className="onvm-mention-mirror" aria-hidden="true">
      {nodes}
      {"​"}
    </div>
  );
}

// Nom affiché dans un message déjà envoyé : « Koffi » en gras, cliquable
export function MentionName({ username, isMe, onOpen, className = "" }) {
  return (
    <button
      type="button"
      className={`onvm-mention-name ${isMe ? "is-me" : ""} ${className}`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.(username);
      }}
    >
      {displayName(username)}
    </button>
  );
}

// Texte simple (story…) : « @koffi » s'affiche « Koffi » en gras
export function mentionNodes(text) {
  const value = String(text || "");
  const out = [];
  let last = 0;
  let k = 0;
  for (const m of value.matchAll(/(^|[^\p{L}\p{N}_@/.])@([\p{L}\p{N}_.-]{2,40})/gu)) {
    const user = m[2].replace(/[.-]+$/, "");
    const start = m.index + m[1].length;
    if (start > last) out.push(value.slice(last, start));
    out.push(<b key={k++} className="onvm-mention-bold">{displayName(user)}</b>);
    last = start + 1 + user.length;
  }
  if (!out.length) return value;
  if (last < value.length) out.push(value.slice(last));
  return out;
}
