import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiEdit2, FiPlus, FiPlay, FiSend, FiTrash2, FiX } from "react-icons/fi";
import { useBackClose } from "../../utils/backButton";
import "./MediaGallery.css";

// Avant l'envoi : toutes les photos et vidéos choisies, on passe de l'une à
// l'autre du doigt, on en ajoute, on en retire, on écrit une légende.
export default function MediaComposer({ items, caption, setCaption, onAdd, onEdit, onRemove, onSend, onSchedule, onClose, to }) {
  useBackClose(() => onClose?.());
  const track = useRef(null);
  const [index, setIndex] = useState(0);
  const count = useRef(0);
  const hold = useRef(null);
  const held = useRef(false);

  const go = (i, smooth = true) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
    setIndex(i);
  };
  // de nouvelles photos : on montre la première ajoutée ; une retirée : on reste dans la liste
  useEffect(() => {
    const before = count.current;
    count.current = items.length;
    if (before && items.length > before) go(before, false);
    else if (index > items.length - 1) go(Math.max(0, items.length - 1), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);
  useEffect(() => () => clearTimeout(hold.current), []);

  const current = items[index] || items[0];
  if (!current) return null;

  return createPortal(
    <div className="mg mg--compose" role="dialog" aria-modal="true" aria-label="Photos à envoyer">
      <header>
        <button type="button" className="mg-round" onClick={onClose} aria-label="Annuler"><FiX /></button>
        <span className="mg-count">{items.length > 1 ? `${index + 1} sur ${items.length}` : ""}</span>
        <button type="button" className="mg-round" onClick={() => onRemove(current)} aria-label="Retirer celle-ci"><FiTrash2 /></button>
        <button type="button" className="mg-round" onClick={() => onEdit(current)} aria-label="Retoucher"><FiEdit2 /></button>
      </header>
      <div
        className="mg-snap"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / (el.clientWidth || 1));
          if (i !== index && items[i]) setIndex(i);
        }}
      >
        {items.map((item) => (
          <div key={item.preview}>
            {item.kind === "video"
              ? <video src={item.preview} controls playsInline preload="metadata" />
              : <img src={item.preview} alt="" draggable={false} />}
          </div>
        ))}
      </div>
      <div className="mg-strip">
        {items.map((item, i) => (
          <button key={item.preview} type="button" className={i === index ? "is-on" : ""} onClick={() => go(i)} aria-label={`Photo ${i + 1}`}>
            {item.kind === "video" ? <><video src={item.preview} muted preload="metadata" /><FiPlay /></> : <img src={item.preview} alt="" />}
          </button>
        ))}
        <button type="button" className="mg-add" onClick={onAdd} aria-label="Ajouter d’autres photos"><FiPlus /></button>
      </div>
      {items.length === 1 && <p className="mg-tip">Touche + pour en ajouter. Dans la galerie, appuie longtemps pour en choisir plusieurs.</p>}
      <footer className="mg-write">
        <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Ajouter une légende…" aria-label="Légende" />
        <button
          type="button"
          aria-label={`Envoyer ${items.length} élément${items.length > 1 ? "s" : ""}${to ? ` à ${to}` : ""}`}
          onPointerDown={() => {
            held.current = false;
            hold.current = setTimeout(() => { held.current = true; onSchedule?.(); }, 550);
          }}
          onPointerUp={() => clearTimeout(hold.current)}
          onPointerLeave={() => clearTimeout(hold.current)}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (!held.current) onSend(); }}
        >
          <FiSend />
          {items.length > 1 && <b>{items.length}</b>}
        </button>
      </footer>
    </div>,
    document.body
  );
}
