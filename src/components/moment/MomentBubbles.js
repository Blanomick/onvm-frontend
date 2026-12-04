import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiLock, FiPlus, FiZap } from "react-icons/fi";
import MomentViewer from "./MomentViewer";
import { reactToMoment } from "./momentApi";
import { checkSession } from "../../utils/session";
import { showToast } from "../../utils/toast";
import "./MomentBubbles.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function headers() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Bannière + bulles du moment du jour, en haut d'Autour
export default function MomentBubbles({ user }) {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [viewer, setViewer] = useState(null); // { posts, index }

  const load = useCallback(() => {
    fetch(`${API}/api/moments/today/bubbles`, { headers: headers() })
      .then((r) => {
        if (r.status === 401) checkSession({ force: true });
        return r.ok ? r.json() : null;
      })
      .then((data) => setInfo((current) => data || current || { state: "waiting", people: [] }))
      .catch(() => setInfo((current) => current || { state: "waiting", people: [] }));
  }, []);

  useEffect(() => {
    load();
    const refresh = setInterval(load, 60000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [load]);

  const openViewer = async (userId) => {
    try {
      const r = await fetch(`${API}/api/moments/today/feed?scope=circles`, { headers: headers() });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error || "Moments indisponibles.");
      const posts = data.posts || [];
      const index = Math.max(0, posts.findIndex((p) => Number(p.userId) === Number(userId)));
      if (posts.length) setViewer({ posts, index, prompt: data.prompt });
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const react = async (post, kind) => {
    const update = (mine) =>
      setViewer((v) => ({
        ...v,
        posts: v.posts.map((item) => {
          if (item.id !== post.id) return item;
          const reactions = { ...item.reactions };
          if (item.myReaction) reactions[item.myReaction] = Math.max(0, (reactions[item.myReaction] || 1) - 1);
          if (mine) reactions[mine] = (reactions[mine] || 0) + 1;
          return { ...item, reactions, myReaction: mine };
        }),
      }));
    const previous = post.myReaction;
    update(previous === kind ? null : kind);
    try {
      await reactToMoment(post.id, kind);
    } catch {
      update(previous);
    }
  };

  if (!info) return <div className="onvm-mb onvm-skeleton" style={{ height: 190, margin: "8px 14px" }} />;

  const open = info.state !== "waiting";
  const left = info.onTimeUntil ? info.onTimeUntil - now : 0;
  const people = info.people || [];

  let title = "Le moment arrive aujourd’hui";
  let sub = "À une heure surprise, le même défi pour tout le monde.";
  let badge = null;
  if (open && !info.posted) {
    title = info.prompt;
    sub = left > 0 ? "Le moment du jour est ouvert" : "Tu es en retard, poste quand même !";
    badge = left > 0 ? clock(left) : "En retard";
  } else if (info.posted) {
    title = info.prompt;
    sub = `${info.count} moment${info.count > 1 ? "s" : ""} aujourd’hui · voir le mur`;
    badge = info.streak > 0 ? `⚡ ${info.streak} j` : null;
  }

  return (
    <section className="onvm-mb" aria-label="Le moment du jour">
      <button type="button" className={`onvm-mb__banner ${open && !info.posted ? "is-live" : ""}`} onClick={() => navigate("/moment")}>
        <span className="onvm-mb__bolt">
          <FiZap />
        </span>
        <span className="onvm-mb__text">
          <b>{title}</b>
          <small>{sub}</small>
        </span>
        {badge && <span className={`onvm-mb__timer ${left <= 0 && !info.posted ? "is-late" : ""}`}>{badge}</span>}
      </button>

      {open && (
        <>
          <div className="onvm-mb__row">
            <button
              type="button"
              className="onvm-mb__bubble"
              onClick={() => (info.posted ? openViewer(user?.id) : navigate("/moment"))}
            >
              <span className={`onvm-mb__ring ${info.posted ? "" : "is-me"}`}>
                <img src={avatar(user?.profilePicture)} alt="" data-avatar="true" />
                {!info.posted && (
                  <span className="onvm-mb__plus">
                    <FiPlus />
                  </span>
                )}
              </span>
              <small>{info.posted ? "Mon moment" : "Poster"}</small>
            </button>

            {people.map((person) => (
              <button
                key={person.postId}
                type="button"
                className="onvm-mb__bubble"
                onClick={() => {
                  if (info.posted) openViewer(person.userId);
                  else {
                    showToast("Poste ton moment pour voir ceux de tes amis 🔒");
                    navigate("/moment");
                  }
                }}
              >
                <span className={`onvm-mb__ring ${info.posted ? "" : "is-locked"}`}>
                  <img src={avatar(person.profilePicture)} alt="" data-avatar="true" />
                  {!info.posted && (
                    <span className="onvm-mb__lock">
                      <FiLock />
                    </span>
                  )}
                </span>
                <small>{person.username}</small>
              </button>
            ))}

            {people.length === 0 && (
              <p className="onvm-mb__empty">Personne de tes cercles n’a encore posté aujourd’hui.</p>
            )}
          </div>

          {!info.posted && people.length > 0 && (
            <p className="onvm-mb__note">
              <FiLock aria-hidden="true" /> Poste ton moment pour voir ceux de tes amis
            </p>
          )}
        </>
      )}

      {viewer && (
        <MomentViewer
          posts={viewer.posts}
          startIndex={viewer.index}
          prompt={viewer.prompt}
          currentUser={user}
          onReact={react}
          onClose={() => setViewer(null)}
        />
      )}
    </section>
  );
}
