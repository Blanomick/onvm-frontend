import React, { useRef, useState } from "react";
import { FiMusic, FiTrash2 } from "react-icons/fi";
import { BACKGROUNDS, fontStyle } from "./storyStyles";
import { videoPoster, fastImage } from "../../utils/fastMedia";
import { mentionNodes } from "../../utils/mentions";

// Cadrage : « fit » = photo entière sur fond flou, « fill » = plein écran.
// Sans choix : entière si elle est plus large que 2:3 (paysage, carré…)
export function fitModeOf(story, ratio) {
  const chosen = story?.mediaFit || story?.media_fit;
  if (chosen === "fit" || chosen === "fill") return chosen;
  return ratio && ratio > 0.68 ? "fit" : "fill";
}

// Stickers auxquels les spectateurs répondent : question, sondage, curseur emoji
function Interactive({ overlay, result, onAnswer, isOwner }) {
  const [text, setText] = useState("");
  const [slide, setSlide] = useState(null);
  const stop = (event) => {
    if (onAnswer || isOwner) event.stopPropagation();
  };
  const mine = result?.mine ?? null;
  const canAnswer = Boolean(onAnswer) && !isOwner;

  if (overlay.kind === "question") {
    return (
      <div className="onvm-ix onvm-ix--q" onPointerDown={stop} onMouseDown={stop} onTouchStart={stop} onTouchEnd={stop} onMouseUp={stop}>
        <div className="onvm-ix__title">{overlay.text}</div>
        {isOwner ? (
          <div className="onvm-ix__field is-owner">{result?.total ? `${result.total} réponse${result.total > 1 ? "s" : ""}` : "Pas encore de réponse"}</div>
        ) : mine ? (
          <div className="onvm-ix__field is-done">✓ Envoyé : « {mine} »</div>
        ) : (
          <form
            className="onvm-ix__field"
            onSubmit={(e) => {
              e.preventDefault();
              if (canAnswer && text.trim()) onAnswer(overlay.id, text.trim());
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écris ta réponse…" maxLength={300} disabled={!canAnswer} />
            {text.trim() && <button type="submit">Envoyer</button>}
          </form>
        )}
      </div>
    );
  }

  if (overlay.kind === "poll") {
    const counts = result?.counts || (overlay.options || [0, 0]).map(() => 0);
    const total = counts.reduce((a, b) => a + (Number(b) || 0), 0);
    const showResults = isOwner || mine !== null;
    return (
      <div className="onvm-ix onvm-ix--poll" onPointerDown={stop} onMouseDown={stop} onTouchStart={stop} onTouchEnd={stop} onMouseUp={stop}>
        <b>{overlay.text}</b>
        {(overlay.options || ["Oui", "Non"]).map((label, i) => {
          const pct = total ? Math.round(((counts[i] || 0) / total) * 100) : 0;
          return (
            <button
              key={i}
              type="button"
              className={String(mine) === String(i) ? "is-mine" : ""}
              disabled={!canAnswer || mine !== null}
              onClick={() => onAnswer?.(overlay.id, String(i))}
            >
              {showResults && <i style={{ width: `${pct}%` }} />}
              <span>{label}</span>
              {showResults && <span>{pct} %</span>}
            </button>
          );
        })}
        {showResults && <small>{total} vote{total > 1 ? "s" : ""}</small>}
      </div>
    );
  }

  const value = slide ?? (mine !== null ? Number(mine) : 50);
  return (
    <div className="onvm-ix onvm-ix--slider" onPointerDown={stop} onMouseDown={stop} onTouchStart={stop} onTouchEnd={stop} onMouseUp={stop}>
      <b>{overlay.text}</b>
      <div className="onvm-ix__track">
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          disabled={!canAnswer || mine !== null}
          onChange={(e) => setSlide(Number(e.target.value))}
          onPointerUp={(e) => canAnswer && mine === null && onAnswer(overlay.id, e.currentTarget.value)}
          onTouchEnd={(e) => canAnswer && mine === null && onAnswer(overlay.id, e.currentTarget.value)}
          style={{ "--emoji-pos": `${value}%` }}
        />
        <span className="onvm-ix__emoji" style={{ left: `${value}%` }}>{overlay.emoji || "😍"}</span>
        {(isOwner || mine !== null) && result?.average != null && (
          <span className="onvm-ix__avg" style={{ left: `${result.average}%` }} title="Moyenne" />
        )}
      </div>
      {(isOwner || mine !== null) && result?.total ? <small>Moyenne {result.average} % · {result.total} réponse{result.total > 1 ? "s" : ""}</small> : null}
    </div>
  );
}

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
  results,
  onAnswer,
  isOwner = false,
  onVideoMeta,
  onRatio,
  children,
}) {
  const stageRef = useRef(null);
  const [ratio, setRatioState] = useState(null);
  const setRatio = (value) => {
    setRatioState(value);
    onRatio?.(value);
  };
  const fitMode = fitModeOf(story, ratio);
  const src = story.mediaUrl || story.media;
  const blurSrc = story.type === "video" ? videoPoster(src, 200) : story.type === "image" ? fastImage(src, 200) : null;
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
      {/* Photo/vidéo entière sur fond flou (rien n'est coupé), ou plein écran */}
      {fitMode === "fit" && (story.type === "image" || story.type === "video") && (
        <span
          className="onvm-story-stage__blur"
          aria-hidden="true"
          style={blurSrc ? { backgroundImage: `url("${blurSrc}")` } : undefined}
        />
      )}
      {story.type === "image" && (
        <img
          className={`onvm-story-stage__media ${fitMode === "fit" ? "is-fit" : ""}`}
          src={story.mediaUrl || story.media}
          alt=""
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        />
      )}
      {story.type === "video" && (
        <video
          ref={videoRef}
          className={`onvm-story-stage__media ${fitMode === "fit" ? "is-fit" : ""}`}
          src={story.mediaUrl || story.media}
          autoPlay
          loop={editable}
          playsInline
          muted={muted}
          onLoadedMetadata={(e) => {
            setRatio(e.currentTarget.videoWidth / Math.max(1, e.currentTarget.videoHeight));
            onVideoMeta?.(e);
          }}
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
            {mentionNodes(story.text)}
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
              {editable ? o.text : mentionNodes(o.text)}
            </span>
          )}
          {o.kind === "sticker" && <span className={`onvm-story-ov__sticker is-${o.style || "white"}`}>{o.text}</span>}
          {o.kind === "emoji" && <span className="onvm-story-ov__emoji">{o.text}</span>}
          {["question", "poll", "slider"].includes(o.kind) && (
            <Interactive overlay={o} result={results?.[o.id]} onAnswer={editable ? null : onAnswer} isOwner={isOwner} />
          )}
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
