import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import StoryPlayer from "../story/StoryPlayer";
import { BACKGROUNDS } from "../story/storyStyles";
import { fastImage, videoPoster } from "../../utils/fastMedia";

// Réaction ou réponse à une story, affichée dans la discussion :
// vraie miniature de la story + emojis collés à leur place.
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const cache = new Map();

export function storyMeta(msg) {
  let meta = msg?.metadata;
  if (typeof meta === "string") {
    try {
      meta = JSON.parse(meta);
    } catch {
      meta = null;
    }
  }
  return meta && meta.kind === "story" && meta.storyId ? meta : null;
}

function loadCard(id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      fetch(`${API}/api/stories/${id}/card`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    );
  }
  return cache.get(id);
}

function Thumb({ meta, blur }) {
  const bg = BACKGROUNDS[meta.background] || BACKGROUNDS.violet;
  const src = meta.mediaType === "video" ? videoPoster(meta.media, 360) : meta.media ? fastImage(meta.media, 360) : null;
  return (
    <span className={`onvm-scard__thumb ${blur ? "is-blur" : ""}`} style={src ? undefined : { background: bg }}>
      {src ? <img src={src} alt="" loading="lazy" /> : meta.text ? <em>{meta.text}</em> : null}
    </span>
  );
}

function useCard(meta) {
  const [card, setCard] = useState(null);
  useEffect(() => {
    let alive = true;
    loadCard(meta.storyId).then((data) => alive && setCard(data));
    return () => {
      alive = false;
    };
  }, [meta.storyId]);
  return card;
}

function Player({ card, currentUser, onClose }) {
  useBackClose(() => onClose?.());
  const s = card.story;
  return createPortal(
    <StoryPlayer
      groups={[{ userId: s.userId, username: s.username, profilePicture: s.profilePicture, stories: [s] }]}
      startGroup={0}
      currentUser={currentUser}
      onClose={onClose}
    />,
    document.body
  );
}

function hour(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
}

// Grande carte : réactions (emojis collés), regroupées « ×2 »
export function StoryReactionCard({ meta, emojis, ownStory, senderName, currentUser }) {
  const card = useCard(meta);
  const [open, setOpen] = useState(false);
  const gone = card && (!card.exists || !card.story);
  const placed = emojis.filter((e) => e.x != null && e.y != null);
  const loose = emojis.filter((e) => e.x == null || e.y == null);
  return (
    <>
      <button
        type="button"
        className="onvm-scard"
        onClick={(e) => {
          e.stopPropagation();
          if (card?.story) setOpen(true);
        }}
        aria-label={gone ? "Story expirée" : "Voir la story"}
      >
        <Thumb meta={meta} blur={gone} />
        {placed.map((e, i) => (
          <span key={i} className="onvm-scard__emoji" style={{ left: `${e.x}%`, top: `${e.y}%` }}>
            {e.emoji}
          </span>
        ))}
        {loose.length > 0 && <span className="onvm-scard__loose">{loose.map((e) => e.emoji).join("")}</span>}
        {emojis.length > 1 && <span className="onvm-scard__count">×{emojis.length}</span>}
        {gone ? (
          <span className="onvm-scard__expired">
            <b>⏳</b>Story expirée
          </span>
        ) : card?.highlighted && card?.expired ? (
          <span className="onvm-scard__tag">★ À la une</span>
        ) : (
          <span className="onvm-scard__tag">
            {ownStory ? "Ta story" : `Story de ${meta.owner || "…"}`}
            {meta.storyAt ? ` · ${hour(meta.storyAt)}` : ""}
          </span>
        )}
      </button>
      <span className="onvm-scard__caption">
        {senderName} a {placed.length ? "collé" : "réagi avec"}{" "}
        {new Set(emojis.map((e) => e.emoji)).size === 1 && emojis.length > 1
          ? `${emojis[0].emoji} ×${emojis.length}`
          : emojis.map((e) => e.emoji).join(" ")}{" "}
        {ownStory ? "sur ta story" : "sur la story"}
      </span>
      {open && card?.story && <Player card={card} currentUser={currentUser} onClose={() => setOpen(false)} />}
    </>
  );
}

// Petite citation au-dessus d'une réponse (texte ou vocal)
export function StoryQuote({ meta, ownStory, currentUser }) {
  const card = useCard(meta);
  const [open, setOpen] = useState(false);
  const gone = card && (!card.exists || !card.story);
  return (
    <>
      <button
        type="button"
        className="onvm-squote"
        onClick={(e) => {
          e.stopPropagation();
          if (card?.story) setOpen(true);
        }}
      >
        <Thumb meta={meta} blur={gone} />
        <small>
          {meta.action === "voice" ? "Vocal en réponse à " : "Réponse à "}
          {ownStory ? "ta story" : `la story de ${meta.owner || "…"}`}
          {gone ? " · expirée" : ""}
        </small>
      </button>
      {open && card?.story && <Player card={card} currentUser={currentUser} onClose={() => setOpen(false)} />}
    </>
  );
}
