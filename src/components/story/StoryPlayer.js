import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiX, FiSend, FiEye, FiTrash2, FiStar, FiBookmark } from "react-icons/fi";
import { StoryInsights, HighlightSheet } from "./StoryInsights";
import StoryCanvas from "./StoryCanvas";
import { playMusic, stopMusic } from "../moment/music";
import { sendToOnvmFriend } from "../../utils/share";
import { showToast } from "../../utils/toast";
import "../moment/MomentViewer.css";
import "./Story.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const QUICK = ["😂", "😍", "🔥", "👏", "😮", "❤️"];
export const SEEN_KEY = "onvm_seen_stories";

export function seenStories() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]").map(String));
  } catch {
    return new Set();
  }
}

function markSeen(id) {
  const set = seenStories();
  set.add(String(id));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...set].slice(-400)));
}

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

function ago(value) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 60 ? `il y a ${minutes} min` : `il y a ${Math.round(minutes / 60)} h`;
}

function parse(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// Stories en plein écran : groupes par personne, progression, musique, réponse
export default function StoryPlayer({ groups, startGroup = 0, currentUser, onClose, onDeleted, highlight }) {
  const [g, setG] = useState(startGroup);
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [videoLength, setVideoLength] = useState(0);
  const [reply, setReply] = useState("");
  const [views, setViews] = useState(null);
  const [results, setResults] = useState(null);
  const [sheet, setSheet] = useState(null); // 'insights' | 'highlight'
  const holdRef = useRef(null);
  const group = groups[g];
  const raw = group?.stories[i];
  const story = raw ? { ...raw, overlays: parse(raw.overlays) || [], music: parse(raw.music) } : null;
  const mine = Number(group?.userId) === Number(currentUser?.id);
  const total = story?.type === "video" ? videoLength || 15000 : story?.music ? 15000 : 6000;

  const next = useCallback(() => {
    if (i < group.stories.length - 1) setI((v) => v + 1);
    else if (g < groups.length - 1) {
      setG((v) => v + 1);
      setI(0);
    } else onClose();
  }, [i, g, group, groups.length, onClose]);

  const prev = () => {
    if (i > 0) setI((v) => v - 1);
    else if (g > 0) {
      setG((v) => v - 1);
      setI(0);
    }
  };

  useEffect(() => {
    if (!story) return;
    setElapsed(0);
    setVideoLength(0);
    setViews(null);
    markSeen(story.id);
    if (story.music) playMusic(story.music, { key: `story-${story.id}` });
    else stopMusic();
    setResults(null);
    const token = localStorage.getItem("token");
    const auth = { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    if (!mine && currentUser?.id && !highlight) {
      fetch(`${API}/api/stories/${story.id}/seen`, { method: "POST", headers: auth, body: JSON.stringify({ userId: currentUser.id }) }).catch(() => undefined);
    }
    if (mine) {
      fetch(`${API}/api/stories/${story.id}/insights`, { headers: auth })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => setViews(data))
        .catch(() => setViews(null));
    }
    if ((story.overlays || []).some((o) => ["question", "poll", "slider"].includes(o.kind))) {
      fetch(`${API}/api/stories/${story.id}/answers?viewer=${currentUser?.id || ""}`, { headers: auth })
        .then((r) => (r.ok ? r.json() : null))
        .then(setResults)
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story?.id]);

  useEffect(() => () => stopMusic(), []);

  useEffect(() => {
    if (paused || sheet || !story) return undefined;
    const timer = setInterval(() => {
      setElapsed((value) => {
        if (value + 50 >= total) {
          clearInterval(timer);
          setTimeout(next, 0);
          return total;
        }
        return value + 50;
      });
    }, 50);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, sheet, total, next, story?.id]);

  if (!story) return null;

  const pressStart = () => {
    holdRef.current = Date.now();
    setPaused(true);
  };
  const pressEnd = (event) => {
    const held = holdRef.current ? Date.now() - holdRef.current : 0;
    holdRef.current = null;
    setPaused(false);
    if (held > 250) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.changedTouches?.[0]?.clientX ?? event.clientX) - rect.left;
    if (x < rect.width * 0.3) prev();
    else next();
  };

  const send = async (text) => {
    const value = String(text || "").trim();
    if (!value) return;
    try {
      const token = localStorage.getItem("token");
      const isEmoji = value.length <= 4 && !/[a-z0-9]/i.test(value);
      fetch(`${API}/api/stories/${story.id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(isEmoji ? { emoji: value, userId: currentUser.id } : { reply: value, userId: currentUser.id }),
      }).catch(() => undefined);
      await sendToOnvmFriend({ fromId: currentUser.id, toId: group.userId, url: "", text: `💬 Réponse à ta story : ${value}` });
      setReply("");
      showToast(`Envoyé à ${group.username}`, "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const answer = async (overlayId, value) => {
    try {
      const token = localStorage.getItem("token");
      const r = await fetch(`${API}/api/stories/${story.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ overlayId, value, userId: currentUser.id }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Réponse impossible.");
      setResults(data);
      showToast("Réponse envoyée ✓", "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const remove = async () => {
    if (!window.confirm(highlight?.id ? "Retirer cette story de « À la une » ?" : "Supprimer cette story ?")) return;
    try {
      const token = localStorage.getItem("token");
      const url = highlight?.id
        ? `${API}/api/stories/highlights/${highlight.id}?storyId=${story.id}`
        : `${API}/api/stories/${story.id}`;
      const r = await fetch(url, { method: "DELETE", headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!r.ok) throw new Error("Suppression impossible.");
      showToast("Story supprimée", "success");
      onDeleted?.(story.id);
      onClose();
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  return createPortal(
    <div className="onvm-viewer-moment onvm-storyplayer" role="dialog" aria-label={`Story de ${group.username}`}>
      <StoryCanvas
        key={story.id}
        story={{ ...story, mediaUrl: story.media }}
        muted={Boolean(story.music)}
        results={results}
        onAnswer={answer}
        isOwner={mine}
        onVideoMeta={(e) => setVideoLength(Math.min(30000, (e.currentTarget.duration || 15) * 1000))}
      />
      <div className="onvm-viewer-moment__tap" onMouseDown={pressStart} onMouseUp={pressEnd} onTouchStart={pressStart} onTouchEnd={(e) => { e.preventDefault(); pressEnd(e); }} />

      <div className="onvm-viewer-moment__bars">
        {group.stories.map((item, n) => (
          <span key={item.id}>
            <i style={{ width: n < i ? "100%" : n === i ? `${Math.min(100, (elapsed / total) * 100)}%` : "0%" }} />
          </span>
        ))}
      </div>

      <header className="onvm-viewer-moment__head">
        <img src={avatar(group.profilePicture)} alt="" data-avatar="true" />
        <span>
          <b>
            {mine ? "Ta story" : group.username}
            {story.audience === "close" && (
              <em className="is-close">
                <FiStar /> Cercle proche
              </em>
            )}
          </b>
          <small>{ago(story.created_at)}</small>
        </span>
        <button type="button" onClick={onClose} aria-label="Fermer">
          <FiX />
        </button>
      </header>

      <footer className="onvm-viewer-moment__foot">
        {mine ? (
          <div className="onvm-storyplayer__mine">
            <button type="button" className="onvm-storyplayer__views" onClick={() => setSheet("insights")}>
              <span className="onvm-storyplayer__faces">
                {(views?.people || []).slice(0, 3).map((p) => (
                  <img key={p.id} src={avatar(p.profilePicture)} alt="" data-avatar="true" />
                ))}
              </span>
              <span>
                <b>
                  <FiEye /> {views ? `${views.counts.views} vue${views.counts.views > 1 ? "s" : ""}` : "…"}
                </b>
                <small>
                  {views?.counts.reactions ? `${views.counts.reactions} réaction${views.counts.reactions > 1 ? "s" : ""} · ` : ""}
                  Voir qui
                </small>
              </span>
            </button>
            {!highlight && (
              <button type="button" onClick={() => setSheet("highlight")} aria-label="Mettre à la une">
                <FiBookmark />
              </button>
            )}
            <button type="button" onClick={remove} aria-label="Supprimer la story">
              <FiTrash2 />
            </button>
          </div>
        ) : (
          <>
            <div className="onvm-storyplayer__quick">
              {QUICK.map((emoji) => (
                <button key={emoji} type="button" onClick={() => send(emoji)}>
                  {emoji}
                </button>
              ))}
            </div>
            <label className="onvm-viewer-moment__reply">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onKeyDown={(e) => e.key === "Enter" && send(reply)}
                placeholder={`Répondre à ${group.username}…`}
                maxLength={500}
              />
              <button type="button" onClick={() => send(reply)} disabled={!reply.trim()} aria-label="Envoyer">
                <FiSend />
              </button>
            </label>
          </>
        )}
      </footer>

      {sheet === "insights" && (
        <StoryInsights story={story} data={views} results={results} currentUser={currentUser} onClose={() => setSheet(null)} />
      )}
      {sheet === "highlight" && <HighlightSheet story={story} onClose={() => setSheet(null)} />}
    </div>,
    document.body
  );
}
