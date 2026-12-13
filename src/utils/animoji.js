// Emojis vivants (emojis animés Noto de Google, licence libre CC BY 4.0).
// Petits dans le texte, grands seuls, dans les réactions : ils bougent tous.
import React, { useState } from "react";
import { isSaving } from "./dataSaver";

const BASE = "https://fonts.gstatic.com/s/e/notoemoji/latest";
const EMOJI_RE = /(\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?(?:\p{Emoji_Modifier})?)*)/gu;
const missing = new Set(); // emojis sans version animée → on garde l'emoji du clavier

export function codepoints(emoji, keepFe0f = true) {
  return [...String(emoji)]
    .map((c) => c.codePointAt(0).toString(16))
    .filter((cp) => keepFe0f || cp !== "fe0f")
    .join("_");
}

export function Animoji({ e, size = 20, className = "", title }) {
  const [step, setStep] = useState(0); // 0 = avec fe0f, 1 = sans, 2 = emoji texte
  const flag = /\p{Regional_Indicator}/u.test(e);
  if (flag || step >= 2 || missing.has(e) || isSaving()) {
    return <span className={`onvm-animoji is-text ${className}`} style={{ fontSize: size * 0.92 }}>{e}</span>;
  }
  const cp = codepoints(e, step === 0);
  return (
    <img
      className={`onvm-animoji ${className}`}
      src={`${BASE}/${cp}/512.webp`}
      alt={e}
      title={title}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => {
        if (step === 0 && cp.includes("fe0f")) setStep(1);
        else { missing.add(e); setStep(2); }
      }}
    />
  );
}

// Remplace les emojis d'un texte par des emojis vivants (taille du texte)
export function animojiNodes(text, size = 20) {
  const value = String(text ?? "");
  if (!/\p{Extended_Pictographic}/u.test(value)) return value;
  const parts = value.split(EMOJI_RE);
  return parts.map((part, i) => {
    if (!part) return null;
    if (i % 2 === 1 && /\p{Extended_Pictographic}/u.test(part)) return <Animoji key={i} e={part} size={size} />;
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

// Grand emoji qui jaillit au milieu de l'écran quand on touche une réaction
export function burstEmoji(emoji) {
  window.dispatchEvent(new CustomEvent("onvm:burst", { detail: { emoji } }));
  try { navigator.vibrate?.(12); } catch { /* pas de vibreur */ }
}

export function BurstHost() {
  const [burst, setBurst] = useState(null);
  React.useEffect(() => {
    let timer;
    const on = (ev) => {
      setBurst({ emoji: ev.detail.emoji, key: Date.now() });
      clearTimeout(timer);
      timer = setTimeout(() => setBurst(null), 1700);
    };
    window.addEventListener("onvm:burst", on);
    return () => { window.removeEventListener("onvm:burst", on); clearTimeout(timer); };
  }, []);
  if (!burst) return null;
  const flyers = [[-110, -90], [95, -120], [-60, -165], [125, -40], [-130, 15], [40, -175], [140, -110], [-20, -130]];
  return (
    <div className="onvm-burst" key={burst.key} aria-hidden="true">
      <span className="onvm-burst__big"><Animoji e={burst.emoji} size={180} /></span>
      {flyers.map(([x, y], i) => (
        <span key={i} className="onvm-burst__fly" style={{ "--x": `${x}px`, "--y": `${y}px`, animationDelay: `${i * 0.05}s` }}>
          <Animoji e={burst.emoji} size={26} />
        </span>
      ))}
    </div>
  );
}
