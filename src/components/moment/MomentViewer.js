import { useBackClose } from "../../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiX, FiSend, FiZap } from "react-icons/fi";
import { playMusic, stopMusic } from "./music";
import { sendToOnvmFriend } from "../../utils/share";
import { showToast } from "../../utils/toast";
import "./MomentViewer.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
export const EMOJIS = [
  { kind: "wow", emoji: "😮" },
  { kind: "haha", emoji: "😂" },
  { kind: "miam", emoji: "😋" },
  { kind: "top", emoji: "🔥" },
  { kind: "love", emoji: "❤️" },
];

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

function ago(value) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `il y a ${hours} h`;
}

// Moments en plein écran, façon stories
export default function MomentViewer({ posts, startIndex = 0, prompt, currentUser, onClose, onReact }) {
  useBackClose(() => onClose?.());
  const [index, setIndex] = useState(startIndex);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const videoRef = useRef(null);
  const holdRef = useRef(null);
  const post = posts[index];

  const length = post?.mediaKind === "video" ? 0 : post?.music ? 15000 : 6000;
  const [videoLength, setVideoLength] = useState(0);
  const total = length || videoLength || 15000;

  const next = useCallback(() => {
    if (index < posts.length - 1) setIndex((i) => i + 1);
    else onClose();
  }, [index, posts.length, onClose]);
  const prev = () => setIndex((i) => Math.max(0, i - 1));

  // Change de moment : remet le chrono à zéro et lance la musique
  useEffect(() => {
    setElapsed(0);
    setVideoLength(0);
    setReply("");
    if (post?.music) playMusic(post.music, { key: `viewer-${post.id}` });
    else stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);

  useEffect(() => () => stopMusic(), []);

  // Avance automatique
  useEffect(() => {
    if (paused || !post) return undefined;
    const step = 50;
    const timer = setInterval(() => {
      setElapsed((value) => {
        if (value + step >= total) {
          clearInterval(timer);
          setTimeout(next, 0);
          return total;
        }
        return value + step;
      });
    }, step);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, total, next, post?.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (paused) video.pause();
    else video.play().catch(() => undefined);
  }, [paused, index]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, onClose]);

  if (!post) return null;

  const pressStart = () => {
    holdRef.current = { at: Date.now() };
    setPaused(true);
  };
  const pressEnd = (event) => {
    const held = holdRef.current ? Date.now() - holdRef.current.at : 0;
    holdRef.current = null;
    setPaused(false);
    if (held > 250) return; // appui long = pause seulement
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.changedTouches?.[0]?.clientX ?? event.clientX) - rect.left;
    if (x < rect.width * 0.3) prev();
    else next();
  };

  const sendReply = async () => {
    const text = reply.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await sendToOnvmFriend({
        fromId: currentUser.id,
        toId: post.userId,
        url: "",
        text: `💬 Réponse à ton moment${prompt ? ` « ${prompt} »` : ""} : ${text}`,
      });
      setReply("");
      showToast(`Réponse envoyée à ${post.username}`, "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setSending(false);
    }
  };

  const reactionTotal = Object.values(post.reactions || {}).reduce((sum, n) => sum + n, 0);

  return createPortal(
    <div className="onvm-viewer-moment" role="dialog" aria-label={`Moment de ${post.username}`}>
      <div className="onvm-viewer-moment__media">
        {post.mediaKind === "video" ? (
          <video
            ref={videoRef}
            key={post.id}
            src={post.mediaUrl}
            autoPlay
            playsInline
            muted={Boolean(post.music) && post.muteVideo}
            onLoadedMetadata={(e) => setVideoLength(Math.min(30000, (e.currentTarget.duration || 15) * 1000))}
          />
        ) : (
          <img key={post.id} src={post.mediaUrl} alt={post.caption || `Moment de ${post.username}`} />
        )}
      </div>

      <div
        className="onvm-viewer-moment__tap"
        onMouseDown={pressStart}
        onMouseUp={pressEnd}
        onTouchStart={pressStart}
        onTouchEnd={(e) => {
          e.preventDefault();
          pressEnd(e);
        }}
      />

      <div className="onvm-viewer-moment__bars">
        {posts.map((item, i) => (
          <span key={item.id}>
            <i style={{ width: i < index ? "100%" : i === index ? `${Math.min(100, (elapsed / total) * 100)}%` : "0%" }} />
          </span>
        ))}
      </div>

      <header className="onvm-viewer-moment__head">
        <img src={avatar(post.profilePicture)} alt="" data-avatar="true" />
        <span>
          <b>
            {post.mine ? "Toi" : post.username}
            <em className={post.late ? "is-late" : ""}>{post.late ? `+${post.lateMinutes} min` : "À l’heure"}</em>
          </b>
          <small>{ago(post.createdAt)}</small>
        </span>
        <button type="button" onClick={onClose} aria-label="Fermer">
          <FiX />
        </button>
      </header>

      {prompt && (
        <span className="onvm-viewer-moment__prompt">
          <FiZap aria-hidden="true" /> {prompt}
        </span>
      )}

      {post.music && (
        <div className="onvm-viewer-moment__music">
          <span className="onvm-viewer-moment__disc">{post.music.cover ? <img src={post.music.cover} alt="" /> : "♪"}</span>
          <span>
            <b>{post.music.title}</b>
            <small>{post.music.artist}</small>
          </span>
        </div>
      )}

      <footer className="onvm-viewer-moment__foot">
        {post.caption && <p>{post.caption}</p>}
        {post.mine ? (
          <div className="onvm-viewer-moment__mine">
            {EMOJIS.filter((e) => post.reactions?.[e.kind]).map((e) => (
              <span key={e.kind}>
                {e.emoji} {post.reactions[e.kind]}
              </span>
            ))}
            {!reactionTotal && <span>Pas encore de réaction</span>}
          </div>
        ) : (
          <>
            <div className="onvm-viewer-moment__reactions">
              {EMOJIS.map((e) => (
                <button
                  key={e.kind}
                  type="button"
                  className={post.myReaction === e.kind ? "is-on" : ""}
                  onClick={() => onReact?.(post, e.kind)}
                  aria-label={e.kind}
                >
                  {e.emoji}
                </button>
              ))}
            </div>
            <label className="onvm-viewer-moment__reply">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onKeyDown={(e) => e.key === "Enter" && sendReply()}
                placeholder={`Répondre à ${post.username}…`}
                maxLength={500}
              />
              <button type="button" onClick={sendReply} disabled={!reply.trim() || sending} aria-label="Envoyer">
                <FiSend />
              </button>
            </label>
          </>
        )}
      </footer>
    </div>,
    document.body
  );
}
