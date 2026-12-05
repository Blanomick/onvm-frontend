import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiLock, FiPlus, FiZap } from "react-icons/fi";
import MomentViewer from "./MomentViewer";
import StoryPlayer, { seenStories } from "../story/StoryPlayer";
import WeekRecap from "./WeekRecap";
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
  const [stories, setStories] = useState([]); // groupes par personne
  const [player, setPlayer] = useState(null);
  const [seenTick, setSeenTick] = useState(0);
  const [week, setWeek] = useState(null);
  const [weekOpen, setWeekOpen] = useState(false);

  // Le récap de la semaine apparaît le dimanche et le lundi
  useEffect(() => {
    const day = new Date().getDay();
    if (day !== 0 && day !== 1) return;
    fetch(`${API}/api/moments/week`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data?.total > 0 && setWeek(data))
      .catch(() => undefined);
  }, []);

  const loadStories = useCallback(() => {
    fetch(`${API}/api/stories?viewer=${user?.id || ""}`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        const byUser = new Map();
        (Array.isArray(list) ? list : [])
          .slice()
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
          .forEach((story) => {
            const key = Number(story.userId);
            if (!byUser.has(key)) {
              byUser.set(key, { userId: key, username: story.username, profilePicture: story.profilePicture, stories: [] });
            }
            byUser.get(key).stories.push(story);
          });
        setStories([...byUser.values()]);
      })
      .catch(() => undefined);
  }, [user?.id]);

  useEffect(() => {
    loadStories();
    const timer = setInterval(loadStories, 120000);
    return () => clearInterval(timer);
  }, [loadStories]);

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

      {(() => {
        const seen = seenStories();
        const myStories = stories.find((group) => Number(group.userId) === Number(user?.id));
        const others = stories
          .filter((group) => Number(group.userId) !== Number(user?.id))
          .map((group) => ({ ...group, unseen: group.stories.some((story) => !seen.has(String(story.id))) }))
          .sort((x, y) => Number(y.unseen) - Number(x.unseen));
        const playerGroups = [...(myStories ? [myStories] : []), ...others];
        return (
          <>
            <div className="onvm-mb__row" data-tick={seenTick}>
              <button
                type="button"
                className="onvm-mb__bubble"
                onClick={() => (myStories ? setPlayer({ groups: playerGroups, start: 0 }) : navigate("/create-story"))}
              >
                <span className={`onvm-mb__ring ${myStories ? "" : "is-me"}`}>
                  <img src={avatar(user?.profilePicture)} alt="" data-avatar="true" />
                  <span
                    className="onvm-mb__plus"
                    role="button"
                    tabIndex={0}
                    onClick={(event) => {
                      event.stopPropagation();
                      navigate("/create-story");
                    }}
                  >
                    <FiPlus />
                  </span>
                </span>
                <small>Ta story</small>
              </button>

              {week && (
                <button type="button" className="onvm-mb__bubble" onClick={() => setWeekOpen(true)}>
                  <span className="onvm-mb__ring is-week">
                    <span className="onvm-mb__weekicon">{week.total}</span>
                  </span>
                  <small>Ta semaine</small>
                </button>
              )}

              {open && info.posted && (
                <button type="button" className="onvm-mb__bubble" onClick={() => openViewer(user?.id)}>
                  <span className="onvm-mb__ring is-moment">
                    <img src={avatar(user?.profilePicture)} alt="" data-avatar="true" />
                    <span className="onvm-mb__zap"><FiZap /></span>
                  </span>
                  <small>Mon moment</small>
                </button>
              )}

              {open &&
                people.map((person) => (
                  <button
                    key={`m${person.postId}`}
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
                    <span className={`onvm-mb__ring is-moment ${info.posted ? "" : "is-locked"}`}>
                      <img src={avatar(person.profilePicture)} alt="" data-avatar="true" />
                      {info.posted ? (
                        <span className="onvm-mb__zap"><FiZap /></span>
                      ) : (
                        <span className="onvm-mb__lock"><FiLock /></span>
                      )}
                    </span>
                    <small>{person.username}</small>
                  </button>
                ))}

              {others.map((group) => (
                <button
                  key={`s${group.userId}`}
                  type="button"
                  className="onvm-mb__bubble"
                  onClick={() => setPlayer({ groups: playerGroups, start: playerGroups.indexOf(group) })}
                >
                  <span className={`onvm-mb__ring ${group.unseen ? "" : "is-seen"}`}>
                    <img src={avatar(group.profilePicture)} alt="" data-avatar="true" />
                  </span>
                  <small>{group.username}</small>
                </button>
              ))}
            </div>

            {open && !info.posted && people.length > 0 && (
              <p className="onvm-mb__note">
                <FiLock aria-hidden="true" /> Poste ton moment pour voir ceux de tes amis ⚡
              </p>
            )}
          </>
        );
      })()}

      {weekOpen && week && <WeekRecap week={week} onClose={() => setWeekOpen(false)} />}

      {player && (
        <StoryPlayer
          groups={player.groups}
          startGroup={player.start}
          currentUser={user}
          onDeleted={() => loadStories()}
          onClose={() => {
            setPlayer(null);
            setSeenTick((t) => t + 1);
          }}
        />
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
