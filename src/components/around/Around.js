import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiBell, FiChevronDown, FiMapPin, FiRadio, FiSearch, FiZap } from "react-icons/fi";
import BottomNav from "../BottomNav";
import ShareSheet from "../ShareSheet";
import PostCard from "../discover/PostCard";
import { avatarUrl, connectLives, request } from "../live/liveSocket";
import "./Around.css";
import { checkSession } from "../../utils/session";
import { usePostRemoval } from '../../utils/postRemoval';

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Carte du moment du jour
function MomentCard({ moment, now, onOpen }) {
  if (!moment) return <div className="onvm-around__moment onvm-skeleton" style={{ height: 168 }} />;

  const left = moment.onTimeUntil ? moment.onTimeUntil - now : 0;
  let badge = null;
  let title = "Le moment arrive aujourd’hui";
  let text = "À une heure surprise, tout le monde reçoit le même défi. Sois prêt !";
  let action = "Comment ça marche ?";

  if (moment.state !== "waiting" && !moment.posted) {
    badge = left > 0 ? clock(left) : "En retard";
    title = moment.prompt;
    text = `${moment.count} personne${moment.count > 1 ? "s ont" : " a"} déjà posté. Poste pour voir leurs moments.`;
    action = "Je poste";
  } else if (moment.posted) {
    badge = moment.streak > 1 ? `Série ${moment.streak} j` : "Posté";
    title = moment.prompt;
    text = `${moment.count} moment${moment.count > 1 ? "s" : ""} aujourd’hui. Va voir ce que font tes cercles.`;
    action = "Voir les moments";
  }

  return (
    <button type="button" className="onvm-around__moment" onClick={onOpen}>
      <span className="onvm-around__moment-head">
        <span className="onvm-around__eyebrow">
          <FiZap aria-hidden="true" /> Le moment du jour
        </span>
        {badge && <span className="onvm-around__badge">{badge}</span>}
      </span>
      <strong>{title}</strong>
      <span className="onvm-around__moment-text">{text}</span>
      <span className="onvm-around__moment-action">{action}</span>
    </button>
  );
}

export default function Around({ user }) {
  const navigate = useNavigate();
  const [moment, setMoment] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [lives, setLives] = useState([]);
  const [commune, setCommune] = useState(user?.commune || null);
  const [unread, setUnread] = useState(0);
  const [tab, setTab] = useState("nearby");
  const [posts, setPosts] = useState(null);
  usePostRemoval(setPosts);
  const [shareId, setShareId] = useState(null);

  // Moment du jour
  useEffect(() => {
    let stopped = false;
    // En cas de souci (hors ligne, session), la carte s'affiche quand même
    const fallback = { state: "waiting", count: 0, streak: 0 };
    const load = () =>
      fetch(`${apiUrl}/api/moments/today`, { headers: authHeaders() })
        .then((response) => {
          if (response.status === 401) checkSession({ force: true });
          return response.ok ? response.json() : null;
        })
        .then((data) => !stopped && setMoment((current) => data || current || fallback))
        .catch(() => !stopped && setMoment((current) => current || fallback));
    load();
    const refresh = setInterval(load, 60000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stopped = true;
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, []);

  // Commune + notifications non lues
  useEffect(() => {
    if (!user?.id) return;
    fetch(`${apiUrl}/api/users/${user.id}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => data && setCommune(data.commune || null))
      .catch(() => undefined);
    fetch(`${apiUrl}/api/notifications/${user.id}`)
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => Array.isArray(list) && setUnread(list.filter((item) => item.is_read === false).length))
      .catch(() => undefined);
  }, [user?.id]);

  // Lives en cours
  useEffect(() => {
    const socket = connectLives();
    socket.on("connect", () =>
      request(socket, "live:list")
        .then((result) => setLives(result.lives || []))
        .catch(() => undefined)
    );
    socket.on("live:list", (list) => setLives(Array.isArray(list) ? list : []));
    return () => socket.disconnect();
  }, []);

  // Publications : près de moi / pour toi / abonnements
  useEffect(() => {
    setPosts(null);
    const params = new URLSearchParams({ limit: "40" });
    if (user?.id) params.set("userId", user.id);
    if (tab === "nearby" && commune) params.set("commune", commune);
    else params.set("feed", tab === "following" ? "following" : "foryou");
    fetch(`${apiUrl}/api/publications?${params}`)
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => setPosts(Array.isArray(list) ? list : []))
      .catch(() => setPosts([]));
  }, [tab, commune, user?.id]);

  const tabs = [
    { id: "nearby", label: "Près de moi" },
    { id: "foryou", label: "Pour toi" },
    { id: "following", label: "Abonnements" },
  ];

  return (
    <main className="onvm-around">
      <header className="onvm-around__top">
        <button type="button" className="onvm-around__place" onClick={() => navigate("/pres-de-moi")}>
          <FiMapPin aria-hidden="true" />
          <span>
            <small>Autour de moi</small>
            <strong>{commune || "Choisir ma zone"}</strong>
          </span>
          <FiChevronDown aria-hidden="true" />
        </button>
        <div className="onvm-around__actions">
          <button type="button" aria-label="Rechercher" onClick={() => navigate("/tendances")}>
            <FiSearch />
          </button>
          <button
            type="button"
            aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"}
            onClick={() => navigate("/notifications")}
          >
            <FiBell />
            {unread > 0 && <span className="onvm-around__dot" aria-hidden="true" />}
          </button>
        </div>
      </header>

      <MomentCard moment={moment} now={now} onOpen={() => navigate("/moment")} />

      <section className="onvm-around__section" aria-labelledby="around-live">
        <div className="onvm-around__section-head">
          <h2 id="around-live">En direct</h2>
          <button type="button" onClick={() => navigate("/lives")}>
            Tout voir
          </button>
        </div>
        <div className="onvm-around__lives">
          <button type="button" className="onvm-around__live is-new" onClick={() => navigate("/lives/new")}>
            <span className="onvm-around__live-ring">
              <FiRadio aria-hidden="true" />
            </span>
            <small>Mon live</small>
          </button>
          {lives.map((live) => (
            <button
              key={live.id}
              type="button"
              className="onvm-around__live"
              onClick={() => navigate(`/lives/${live.id}`)}
            >
              <span className="onvm-around__live-ring">
                <img src={avatarUrl(live.host.profilePicture)} alt="" data-avatar="true" />
                <span className="onvm-around__live-tag">LIVE</span>
              </span>
              <small>{live.host.username}</small>
            </button>
          ))}
          {lives.length === 0 && <p className="onvm-around__muted">Personne en direct pour l’instant.</p>}
        </div>
      </section>

      <section className="onvm-around__section" aria-labelledby="around-feed">
        <div className="onvm-around__section-head">
          <h2 id="around-feed">Ça se passe maintenant</h2>
          <button type="button" onClick={() => navigate("/publication")}>
            Fil complet
          </button>
        </div>
        <nav className="onvm-around__tabs" aria-label="Choisir le fil">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "is-active" : ""}
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {tab === "nearby" && !commune && (
          <div className="onvm-around__empty">
            <p>Choisis ta zone pour voir ce qui se passe près de toi.</p>
            <button type="button" onClick={() => navigate("/pres-de-moi")}>
              Choisir ma zone
            </button>
          </div>
        )}

        {!posts && (
          <div className="onvm-around__list">
            <span className="onvm-skeleton" style={{ height: 120 }} />
            <span className="onvm-skeleton" style={{ height: 260 }} />
          </div>
        )}

        {posts && posts.length === 0 && (tab !== "nearby" || commune) && (
          <div className="onvm-around__empty">
            <p>Rien de neuf ici pour l’instant.</p>
            <button type="button" onClick={() => navigate("/create-publication")}>
              Publier quelque chose
            </button>
          </div>
        )}

        <div className="onvm-around__list">
          {(posts || []).map((post) => (
            <PostCard key={post.id} post={post} onShare={(item) => setShareId(item.id)} />
          ))}
        </div>
      </section>

      {shareId && (
        <ShareSheet
          type="p"
          id={shareId}
          title="ONVM"
          text="Regarde ça sur ONVM"
          currentUser={user}
          onClose={() => setShareId(null)}
        />
      )}

      <BottomNav />
    </main>
  );
}
