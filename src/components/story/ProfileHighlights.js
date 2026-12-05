import React, { useCallback, useEffect, useState } from "react";
import { FiPlus } from "react-icons/fi";
import StoryPlayer from "./StoryPlayer";
import { showToast } from "../../utils/toast";
import "./Story.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

// Bulles « À la une » sous la bio du profil
export default function ProfileHighlights({ user, isOwner, currentUser }) {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => {
    if (!user?.id) return;
    fetch(`${API}/api/stories/highlights/user/${user.id}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setList(Array.isArray(d) ? d : []))
      .catch(() => setList([]));
  }, [user?.id]);

  useEffect(load, [load]);

  const removeHighlight = async (h) => {
    if (!window.confirm(`Supprimer « ${h.title} » de ton profil ?`)) return;
    const token = localStorage.getItem("token");
    await fetch(`${API}/api/stories/highlights/${h.id}`, { method: "DELETE", headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => undefined);
    load();
  };

  if (!list.length && !isOwner) return null;

  return (
    <>
      <div className="onvm-highlights" aria-label="À la une">
        {isOwner && (
          <button type="button" className="is-new" onClick={() => showToast("Ouvre une de tes stories et touche 📌 pour la garder à la une.")}>
            <i>
              <FiPlus />
            </i>
            <small>Nouveau</small>
          </button>
        )}
        {list.map((h) => {
          const cover = h.stories.find((s) => s.type === "image")?.media;
          let timer;
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => setOpen(h)}
              onContextMenu={(e) => {
                if (!isOwner) return;
                e.preventDefault();
                removeHighlight(h);
              }}
              onTouchStart={() => {
                if (isOwner) timer = setTimeout(() => removeHighlight(h), 700);
              }}
              onTouchEnd={() => clearTimeout(timer)}
            >
              <i>
                <span>{cover ? <img src={cover} alt="" /> : h.emoji || "⭐"}</span>
              </i>
              <small>
                {cover ? `${h.emoji || ""} ` : ""}
                {h.title}
              </small>
            </button>
          );
        })}
      </div>
      {open && (
        <StoryPlayer
          highlight={open}
          groups={[{ userId: user.id, username: user.username, profilePicture: user.profilePicture, stories: open.stories }]}
          currentUser={currentUser}
          onDeleted={load}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
