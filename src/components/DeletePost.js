import { useBackClose } from "../utils/backButton";
import React, { useState } from "react";
import { createPortal } from "react-dom";
import { deletePublication } from "../utils/postRemoval";
import { showToast } from "../utils/toast";
import "./DeletePost.css";

// Petite croix rouge + confirmation. onLeaving lance l'animation de la carte.
export default function DeletePost({ postId, userId, onLeaving, className = "", direct = false, onClose }) {
  // direct : la confirmation s'ouvre tout de suite, sans la petite croix
  const [asking, setAskingState] = useState(direct);
  const setAsking = (value) => {
    setAskingState(value);
    if (!value) onClose?.();
  };
  const [busy, setBusy] = useState(false);
  useBackClose(() => { if (!busy) setAsking(false); }, asking);
  const [pop, setPop] = useState(false);

  const open = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setPop(true);
    setTimeout(() => setPop(false), 450);
    setTimeout(() => setAsking(true), 140);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      onLeaving?.(true);
      await new Promise((resolve) => setTimeout(resolve, 420));
      await deletePublication(postId, userId);
      setAsking(false);
      showToast("Publication supprimée partout", "success");
    } catch (error) {
      onLeaving?.(false);
      showToast(error.message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!direct && <button
        type="button"
        className={`onvm-delx ${pop ? "is-pop" : ""} ${className}`}
        onClick={open}
        aria-label="Supprimer ma publication"
        title="Supprimer ma publication"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>}

      {asking &&
        createPortal(
          <div className="onvm-delsheet__back" onClick={() => !busy && setAsking(false)} role="presentation">
            <div className="onvm-delsheet" role="dialog" aria-label="Supprimer la publication" onClick={(e) => e.stopPropagation()}>
              <span className="onvm-delsheet__grip" aria-hidden="true" />
              <div className="onvm-delsheet__bin" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FF3B5C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                </svg>
              </div>
              <h3>Supprimer cette publication ?</h3>
              <p>Elle disparaîtra partout : Autour, Vidéos, ton profil, les tendances et les liens partagés.</p>
              <button type="button" className="onvm-delsheet__red" onClick={confirm} disabled={busy}>
                {busy ? "Suppression…" : "Supprimer"}
              </button>
              <button type="button" className="onvm-delsheet__grey" onClick={() => setAsking(false)} disabled={busy}>
                Annuler
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
