import React, { useRef } from "react";
import { createPortal } from "react-dom";
import { useBackClose } from "../../utils/backButton";
import "./Profile2.css";

// Feuille qui monte du bas de l'écran
export default function Sheet({ title, right, label, onClose, children }) {
  useBackClose(() => onClose?.());
  // Ouverte par un appui long, la feuille arrive sous le doigt : on ignore le
  // « clic » du doigt qui se lève, tant qu'on n'a pas vraiment touché la feuille.
  const touched = useRef(false);
  return createPortal(
    <div
      className="p2-sheet__back"
      onPointerDownCapture={() => { touched.current = true; }}
      onClickCapture={(e) => { if (!touched.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); } }}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose?.(); }}
    >
      <section className="p2-sheet" role="dialog" aria-modal="true" aria-label={label || title}>
        {title && <header><h2>{title}</h2>{right}</header>}
        {children}
      </section>
    </div>,
    document.body
  );
}

export function Row({ icon, children, note, danger, onClick, end, disabled }) {
  return (
    <button type="button" className={`p2-row ${danger ? "is-danger" : ""}`} onClick={onClick} disabled={disabled}>
      <i>{icon}</i>
      <span><b>{children}</b>{note && <small>{note}</small>}</span>
      {end}
    </button>
  );
}
