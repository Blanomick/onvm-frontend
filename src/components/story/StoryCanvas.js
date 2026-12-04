import React, { useRef, useState } from "react";
import { FiMusic, FiTrash2 } from "react-icons/fi";
import { BACKGROUNDS, fontStyle } from "./storyStyles";

// Affiche une story (photo, vidéo ou texte) avec ses éléments posés dessus.
// En mode édition, les éléments se déplacent au doigt et se jettent dans la poubelle.
export default function StoryCanvas({
  story,
  editable = false,
  onChange,
  onEditOverlay,
  onMainText,
  videoRef,
  muted = false,
  onVideoMeta,
  children,
}) {
  const stageRef = useRef(null);
  const drag = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [overTrash, setOverTrash] = useState(false);
  const overlays = story.overlays || [];

  const move = (event) => {
    if (!drag.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    if (Math.abs(event.clientX - drag.current.sx) + Math.abs(event.clientY - drag.current.sy) > 6) drag.current.moved = true;
    const trash = y > 86 && x > 35 && x < 65;
    setOverTrash(trash);
    onChange?.(
      overlays.map((o) =>
        o.id === drag.current.id ? { ...o, x: Math.max(4, Math.min(96, x)), y: Math.max(4, Math.min(96, y)) } : o
      )
    );
  };

  const end = () => {
    if (!drag.current) return;
    const { id, moved } = drag.current;
    drag.current = null;
    setDragging(null);
    if (overTrash) onChange?.(overlays.filter((o) => o.id !== id));
    else if (!moved) {
      const overlay = overlays.find((o) => o.id === id);
      if (overlay) onEditOverlay?.(overlay);
    }
    setOverTrash(false);
  };

  const isText = story.type === "text";

  return (
    <div
      ref={stageRef}
      className={`onvm-story-stage ${editable ? "is-editable" : ""}`}
      style={isText ? { background: BACKGROUNDS[story.background] || BACKGROUNDS.violet } : undefined}
      onPointerMove={editable ? move : undefined}
      onPointerUp={editable ? end : undefined}
      onPointerCancel={editable ? end : undefined}
    >
      {story.type === "image" && <img className="onvm-story-stage__media" src={story.mediaUrl || story.media} alt="" />}
      {story.type === "video" && (
        <video
          ref={videoRef}
          className="onvm-story-stage__media"
          src={story.mediaUrl || story.media}
          autoPlay
          loop={editable}
          playsInline
          muted={muted}
          onLoadedMetadata={onVideoMeta}
        />
      )}

      {isText &&
        (editable ? (
          <textarea
            className="onvm-story-stage__maintext"
            style={fontStyle(story.font, "#fff")}
            value={story.text || ""}
            onChange={(e) => onMainText?.(e.target.value)}
            placeholder="Écris quelque chose…"
            maxLength={300}
            autoFocus
          />
        ) : (
          <p className="onvm-story-stage__maintext" style={fontStyle(story.font, "#fff")}>
            {story.text}
          </p>
        ))}

      {overlays.map((o) => (
        <div
          key={o.id}
          className={`onvm-story-ov is-${o.kind} ${dragging === o.id ? "is-dragging" : ""} ${dragging === o.id && overTrash ? "is-trash" : ""}`}
          style={{ left: `${o.x}%`, top: `${o.y}%`, transform: `translate(-50%, -50%) rotate(${o.rotate || 0}deg)` }}
          onPointerDown={
            editable
              ? (event) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                  drag.current = { id: o.id, sx: event.clientX, sy: event.clientY, moved: false };
                  setDragging(o.id);
                }
              : undefined
          }
        >
          {o.kind === "text" && (
            <span
              className={`onvm-story-ov__text ${o.boxed ? "is-boxed" : ""}`}
              style={{
                ...fontStyle(o.font, o.color),
                color: o.boxed ? (o.color === "#FFFFFF" ? "#0A0A0B" : "#fff") : o.color,
                background: o.boxed ? o.color : "transparent",
              }}
            >
              {o.text}
            </span>
          )}
          {o.kind === "sticker" && <span className={`onvm-story-ov__sticker is-${o.style || "white"}`}>{o.text}</span>}
          {o.kind === "emoji" && <span className="onvm-story-ov__emoji">{o.text}</span>}
          {o.kind === "music" && story.music && (
            <span className="onvm-story-ov__music">
              <span className="onvm-story-ov__disc">{story.music.cover ? <img src={story.music.cover} alt="" /> : <FiMusic />}</span>
              <span>
                <b>{story.music.title}</b>
                <small>{story.music.artist}</small>
              </span>
            </span>
          )}
        </div>
      ))}

      {editable && dragging && (
        <span className={`onvm-story-trash ${overTrash ? "is-on" : ""}`}>
          <FiTrash2 />
        </span>
      )}
      {children}
    </div>
  );
}
