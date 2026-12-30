import React from "react";
import { FiPlay } from "react-icons/fi";
import { absUrl, guessKind } from "./MessageBody";
import { fastImage, videoPoster } from "../../utils/fastMedia";
import "./MediaGallery.css";

// Photos envoyées ensemble : une seule bulle en mosaïque (4 cases, puis « +3 »)
export default function MediaAlbum({ messages, own, highlightId, onOpen }) {
  const shown = messages.slice(0, 4);
  const more = messages.length - shown.length;
  return (
    <div className={`ma ma-${shown.length}`}>
      {shown.map((m, i) => {
        const url = absUrl(m.media);
        const video = guessKind(m) === "video";
        return (
          <button
            key={m.id}
            type="button"
            className={String(highlightId) === String(m.id) ? "is-highlight" : ""}
            data-album-id={m.id}
            aria-label={`${video ? "Vidéo" : "Photo"} ${i + 1} sur ${messages.length}`}
            onClick={(e) => { e.stopPropagation(); onOpen?.({ url, kind: video ? "video" : "image", id: m.id }); }}
          >
            <img src={video ? videoPoster(url, 480) : fastImage(url, 480)} alt="" loading="lazy" decoding="async" draggable={false} />
            {video && !(more > 0 && i === 3) && <i><FiPlay /></i>}
            {more > 0 && i === 3 && <b>+{more}</b>}
          </button>
        );
      })}
      {/* accusés de lecture : chaque photo compte comme un message lu */}
      {messages.slice(1).map((m) => <span key={`r${m.id}`} className="ma-seen" data-receipt-id={m.id} data-receipt-incoming={own ? "false" : "true"} />)}
    </div>
  );
}
