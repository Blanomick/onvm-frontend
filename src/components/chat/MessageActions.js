import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState, useRef } from "react";
import {
  FiCopy,
  FiCornerUpLeft,
  FiEdit2,
  FiMapPin,
  FiShare,
  FiTrash2, FiAperture } from "react-icons/fi";
import "./ChatExtras.css";
import { Animoji } from "../../utils/animoji";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "👍"];
const EDIT_WINDOW_MS = 15 * 60 * 1000;

// Appui long sur un message : réactions + actions
export default function MessageActions({ message, isOwn, canModerate = false, canPin = true, onClose, onReact, onReply, onForward, onCopy, onPin, onEdit, onDelete, onShareStory }) {
  useBackClose(() => onClose?.());
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const touched = useRef(false);

  const myReaction = (message.reactions || []).find((r) => r.mine)?.emoji;
  const canEdit =
    isOwn &&
    !message.deleted &&
    (message.type || "text") === "text" &&
    Boolean(message.content) &&
    Date.now() - new Date(message.created_at).getTime() < EDIT_WINDOW_MS;
  const text = message.content ? String(message.content).replace(/<[^>]*>/g, " ").trim() : "";

  const actions = [
    { id: "reply", label: "Répondre", icon: <FiCornerUpLeft />, run: onReply },
    { id: "forward", label: "Transférer", icon: <FiShare />, run: onForward },
    onShareStory && { id: "story", label: "Partager en story", icon: <FiAperture />, run: onShareStory },
    text && { id: "copy", label: "Copier", icon: <FiCopy />, run: onCopy },
    canPin && { id: "pin", label: message.pinned ? "Désépingler" : "Épingler", icon: <FiMapPin />, run: onPin },
    canEdit && { id: "edit", label: "Modifier", hint: "15 min", icon: <FiEdit2 />, run: onEdit },
  ].filter(Boolean);

  return (
    <div
      className="onvm-msg-actions__backdrop"
      onPointerDownCapture={() => { touched.current = true; }}
      onClickCapture={(event) => {
        // le menu s'ouvre sous le doigt : on ignore le « clic » du doigt qui se lève
        if (!touched.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="onvm-msg-actions" role="dialog" aria-label="Actions sur le message">
        {!message.deleted && (
          <div className="onvm-msg-actions__reactions" role="group" aria-label="Réagir">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={myReaction === emoji ? "is-active" : ""}
                aria-pressed={myReaction === emoji}
                aria-label={`Réagir ${emoji}`}
                onClick={() => onReact(emoji)}
              >
                <Animoji e={emoji} size={34} />
              </button>
            ))}
          </div>
        )}

        {text && <p className="onvm-msg-actions__preview">{text.slice(0, 160)}</p>}

        {!message.deleted && (
          <div className="onvm-msg-actions__list" role="menu">
            {actions.map((action) => (
              <button key={action.id} type="button" role="menuitem" onClick={action.run}>
                <span>{action.label}</span>
                {action.hint && <small>{action.hint}</small>}
                {action.icon}
              </button>
            ))}
            {(isOwn || canModerate) && (
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
              >
                <span>{confirmDelete ? "Confirmer : supprimer pour tous" : isOwn ? "Supprimer pour tous" : "🛡️ Supprimer (admin)"}</span>
                <FiTrash2 />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
