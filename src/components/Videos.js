import SaveSheet from "./profile/SaveSheet";
import { markSeen } from "../utils/profilePlus";
import { useBackClose } from "../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import ShareSheet from "./ShareSheet";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FiHeart,
  FiMessageCircle,
  FiShare2,
  FiVolume2,
  FiVolumeX,
  FiPlay,
  FiSearch,
  FiBookmark,
  FiMapPin,
  FiDownload,
  FiSend,
  FiLink,
  FiEyeOff,
  FiUserX,
  FiFlag,
} from "react-icons/fi";

import ProfileAvatar from "./ProfileAvatar";
import CommentsSection from "./CommentsSection";
import BottomNav from "./BottomNav";
import SmartVideo from "./SmartVideo";
import { canPreload } from "../utils/dataSaver";
import SpoilerMedia from "./SpoilerMedia";
import { openPremiumUpsell, downloadPublicationMedia } from "../utils/premium";
import Translatable from "./Translatable";
import "./Videos.css";
import RichText from "./discover/RichText";
import { usePostRemoval } from "../utils/postRemoval";
import VerifiedBadge from "./VerifiedBadge";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const PAGE_SIZE = 6;
const TABS = [
  { id: "following", label: "Abonnés" },
  { id: "foryou", label: "Pour toi" },
  { id: "around", label: "Autour" },
];
const SPEEDS = [0.5, 1, 1.5, 2];

function formatCount(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".0", "")} M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(".0", "")} k`;
  return String(n);
}

function ago(date) {
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (!date || Number.isNaN(s)) return "";
  if (s < 60) return "à l’instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 604800) return `il y a ${Math.floor(s / 86400)} j`;
  return new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function VideoSlide({
  item,
  active,
  near,
  muted,
  speed,
  isMe,
  onLike,
  onSave,
  onFollow,
  onOpenComments,
  onShare,
  onOpenProfile,
  onHold,
}) {
  const videoRef = useRef(null);
  const lastTapRef = useRef(0);
  const tapTimerRef = useRef(null);
  const holdRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [burst, setBurst] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seeking, setSeeking] = useState(false);

  // Lecture automatique de la vidéo visible uniquement
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (active) {
      video.muted = muted;
      const attempt = video.play();
      if (attempt?.catch) {
        attempt.catch(() => {
          // Le navigateur bloque le son : on relance en muet
          video.muted = true;
          video.play().catch(() => setPaused(true));
        });
      }
      setPaused(false);
    } else {
      video.pause();
      if (!near) video.currentTime = 0;
    }
  }, [active, near, muted]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed, active]);

  // « 0:32 » touché dans un commentaire : on saute à ce moment de la vidéo
  useEffect(() => {
    const onSeek = (event) => {
      const { publicationId, seconds } = event.detail || {};
      const video = videoRef.current;
      if (!video || String(publicationId) !== String(item.id)) return;
      video.currentTime = Math.min(seconds, (video.duration || seconds + 1) - 0.2);
      video.play?.().catch(() => {});
    };
    window.addEventListener("onvm:seek", onSeek);
    return () => window.removeEventListener("onvm:seek", onSeek);
  }, [item.id]);

  useEffect(
    () => () => {
      clearTimeout(tapTimerRef.current);
      clearTimeout(holdRef.current?.timer);
    },
    []
  );

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setPaused(false);
    } else {
      video.pause();
      setPaused(true);
    }
  };

  // Appui long : pause + menu
  const pressStart = (event) => {
    const t = event.touches?.[0] || event;
    holdRef.current = {
      x: t.clientX,
      y: t.clientY,
      fired: false,
      timer: setTimeout(() => {
        if (!holdRef.current) return;
        holdRef.current.fired = true;
        videoRef.current?.pause();
        setPaused(true);
        navigator.vibrate?.(15);
        onHold(item, () => {
          videoRef.current?.play().catch(() => {});
          setPaused(false);
        });
      }, 480),
    };
  };
  const pressMove = (event) => {
    const t = event.touches?.[0] || event;
    const h = holdRef.current;
    if (h && Math.abs(t.clientX - h.x) + Math.abs(t.clientY - h.y) > 12) {
      clearTimeout(h.timer);
      holdRef.current = null;
    }
  };
  const pressEnd = () => {
    const h = holdRef.current;
    if (h) clearTimeout(h.timer);
    holdRef.current = null;
    return Boolean(h?.fired);
  };

  const handleTap = (event) => {
    if (pressEnd()) return;
    const now = Date.now();
    const rect = event.currentTarget.getBoundingClientRect();

    if (now - lastTapRef.current < 280) {
      // Double tap : j’aime, le cœur apparaît sous le doigt
      clearTimeout(tapTimerRef.current);
      lastTapRef.current = 0;
      setBurst({ id: now, x: event.clientX - rect.left, y: event.clientY - rect.top });
      if (!item.userHasLiked) onLike(item);
      return;
    }

    lastTapRef.current = now;
    tapTimerRef.current = setTimeout(togglePlay, 280);
  };

  // Barre de progression : glisser pour avancer
  const seek = (event) => {
    const video = videoRef.current;
    if (!video?.duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setProgress(ratio * 100);
  };

  const caption = (item.content || "").trim();

  return (
    <section className="onvm-reel" aria-label={`Vidéo de ${item.username || "ONVM"}`}>
      <div
        className="onvm-reel__stage"
        onClick={handleTap}
        onTouchStart={pressStart}
        onTouchMove={pressMove}
        onMouseDown={pressStart}
        onMouseMove={(e) => holdRef.current && pressMove(e)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {item.locked ? (
          <div className="onvm-reel__video onvm-reel__locked">
            <SpoilerMedia blurUrl={item.video?.blurUrl} kind="video" label="👑 Vidéo Premium" />
            <button type="button" className="onvm-reel__unlock" onClick={(e) => { e.stopPropagation(); openPremiumUpsell(); }}>
              Passer Premium pour regarder
            </button>
          </div>
        ) : failed ? (
          <div className="onvm-reel__failed">Cette vidéo ne peut pas être lue.</div>
        ) : near || active ? (
          <SmartVideo
            ref={videoRef}
            className="onvm-reel__video"
            media={item.video}
            loop
            muted={muted}
            preload={active ? (canPreload() ? "auto" : "metadata") : canPreload() ? "metadata" : "none"}
            onTimeUpdate={(event) => {
              const v = event.currentTarget;
              if (v.duration && !seeking) setProgress((v.currentTime / v.duration) * 100);
            }}
            onFail={() => setFailed(true)}
          />
        ) : (
          <div
            className="onvm-reel__video onvm-reel__poster"
            style={item.video.thumbnail ? { backgroundImage: `url(${item.video.thumbnail})` } : undefined}
          />
        )}

        {paused && !failed && (
          <span className="onvm-reel__paused" aria-hidden="true">
            <FiPlay />
          </span>
        )}

        {burst && (
          <span key={burst.id} className="onvm-reel__burst" style={{ left: burst.x, top: burst.y }} aria-hidden="true">
            <FiHeart />
          </span>
        )}
      </div>

      {item.commune && (
        <span className="onvm-reel__near">
          <FiMapPin /> {item.commune}
        </span>
      )}

      <aside className="onvm-reel__rail">
        <button
          type="button"
          className={`onvm-reel__action ${item.userHasLiked ? "is-liked" : ""}`}
          onClick={() => onLike(item)}
          aria-pressed={item.userHasLiked}
          aria-label="J’aime"
        >
          <i>
            <FiHeart />
          </i>
          <span>{formatCount(item.likeCount)}</span>
        </button>

        <button type="button" className="onvm-reel__action" onClick={() => onOpenComments(item)} aria-label="Commentaires">
          <i>
            <FiMessageCircle />
          </i>
          <span>{formatCount(item.commentCount)}</span>
        </button>

        <button
          type="button"
          className={`onvm-reel__action ${item.savedByMe ? "is-saved" : ""}`}
          onClick={() => onSave(item)}
          aria-pressed={item.savedByMe}
          aria-label="Garder"
        >
          <i>
            <FiBookmark />
          </i>
          <span>{item.savedByMe ? "Gardée" : "Garder"}</span>
        </button>

        <button type="button" className="onvm-reel__action" onClick={() => onShare(item)} aria-label="Partager">
          <i>
            <FiShare2 />
          </i>
          <span>Fais tourner</span>
        </button>

        <button
          type="button"
          className={`onvm-reel__disc ${active && !paused ? "is-spinning" : ""}`}
          onClick={() => onOpenProfile(item)}
          aria-label={`Profil de ${item.username || "l’auteur"}`}
        >
          <ProfileAvatar src={item.profilePicture} name={item.username} size={26} />
        </button>
      </aside>

      <footer className="onvm-reel__info">
        <div className="onvm-reel__author">
          <button type="button" className="onvm-reel__av" onClick={() => onOpenProfile(item)} aria-label={`Profil de ${item.username}`}>
            <ProfileAvatar src={item.profilePicture} name={item.username} size={42} />
          </button>
          <button type="button" className="onvm-reel__who" onClick={() => onOpenProfile(item)}>
            <b>@{item.username || "onvm"}<VerifiedBadge userId={item.userId} size={15} /></b>
            <small>{ago(item.created_at)}</small>
          </button>
          {!isMe && !item.isFollowing && (
            <button type="button" className="onvm-reel__follow" onClick={() => onFollow(item)}>
              Suivre
            </button>
          )}
        </div>

        {caption && (
          <div className={`onvm-reel__caption ${expanded ? "is-expanded" : ""}`} onClick={() => setExpanded((value) => !value)}>
            <Translatable text={caption} compact>
              <p>
                <RichText text={caption} />
              </p>
            </Translatable>
          </div>
        )}
      </footer>

      <div
        className={`onvm-reel__progress ${seeking ? "is-seeking" : ""}`}
        onPointerDown={(e) => {
          setSeeking(true);
          e.currentTarget.setPointerCapture?.(e.pointerId);
          seek(e);
        }}
        onPointerMove={(e) => seeking && seek(e)}
        onPointerUp={() => setSeeking(false)}
        onPointerCancel={() => setSeeking(false)}
        role="slider"
        aria-label="Avancer dans la vidéo"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${active ? progress : 0}%` }} />
      </div>
    </section>
  );
}

export default function Videos({ user }) {
  const navigate = useNavigate();
  const location = useLocation();
  const feedRef = useRef(null);
  const loadingRef = useRef(false);
  const tabRef = useRef("foryou");

  const [tab, setTab] = useState("foryou");
  const [items, setItems] = useState([]);
  usePostRemoval(setItems);
  const [cursor, setCursor] = useState(undefined);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [empty, setEmpty] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [commentsFor, setCommentsFor] = useState(null);
  const [toast, setToast] = useState("");
  const [shareFor, setShareFor] = useState(null);
  const [hold, setHold] = useState(null); // { item, resume }
  useBackClose(() => closeHold(), Boolean(hold));

  const userId = user?.id;
  const startId = Number(new URLSearchParams(location.search).get("v")) || null;

  const loadMore = useCallback(async () => {
    if (loadingRef.current || done || !apiUrl) return;
    loadingRef.current = true;
    setLoading(true);
    setError("");

    try {
      const before =
        cursor === undefined ? (startId && tab === "foryou" ? startId + 1 : undefined) : cursor;
      const { data } = await axios.get(`${apiUrl}/api/publications/videos`, {
        params: { userId, limit: PAGE_SIZE, before, tab },
        timeout: 20000,
      });

      if (tabRef.current !== tab) return; // onglet changé entre-temps
      const incoming = Array.isArray(data?.items) ? data.items : [];
      setItems((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        return [...previous, ...incoming.filter((item) => !seen.has(item.id))];
      });
      setEmpty(data?.empty || null);
      setCursor(data?.nextCursor ?? null);
      if (!data?.nextCursor) setDone(true);
    } catch {
      setError("Impossible de charger les vidéos. Vérifie ta connexion.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cursor, done, startId, userId, tab]);

  // Premier chargement et changement d’onglet
  useEffect(() => {
    if (cursor === undefined && !done) loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, cursor, done]);

  const switchTab = (next) => {
    if (next === tab) {
      feedRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setItems([]);
    setActiveIndex(0);
    setEmpty(null);
    setDone(false);
    setCursor(undefined);
    feedRef.current?.scrollTo({ top: 0 });
    tabRef.current = next;
    loadingRef.current = false;
    setTab(next);
  };

  // Détecte la vidéo visible
  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveIndex(Number(entry.target.dataset.index));
          }
        });
      },
      { root, threshold: 0.65 }
    );

    root.querySelectorAll("[data-index]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [items.length]);

  // Vue comptée quand la vidéo reste à l’écran plus d’une seconde
  const activeId = items[activeIndex]?.id;
  useEffect(() => {
    if (!activeId) return undefined;
    const t = setTimeout(() => markSeen(activeId), 1000);
    return () => clearTimeout(t);
  }, [activeId]);

  // Charge la suite avant d’arriver au bout
  useEffect(() => {
    if (items.length && activeIndex >= items.length - 2) loadMore();
  }, [activeIndex, items.length, loadMore]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const updateItem = (id, patch) =>
    setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const needLogin = () => {
    if (userId) return false;
    navigate("/auth");
    return true;
  };

  const handleLike = async (item) => {
    if (needLogin()) return;

    const liked = !item.userHasLiked;
    updateItem(item.id, {
      userHasLiked: liked,
      likeCount: Math.max(0, item.likeCount + (liked ? 1 : -1)),
    });

    try {
      if (liked) {
        await axios.post(`${apiUrl}/api/publications/${item.id}/like`, { userId });
      } else {
        await axios.delete(`${apiUrl}/api/publications/${item.id}/like`, {
          data: { userId },
        });
      }
    } catch (likeError) {
      // "déjà liké" n’est pas une vraie erreur
      if (liked && likeError.response?.status === 400) return;
      updateItem(item.id, {
        userHasLiked: item.userHasLiked,
        likeCount: item.likeCount,
      });
      setToast("Action impossible pour le moment.");
    }
  };

  const [rangeFor, setRangeFor] = useState(null); // vidéo gardée à ranger dans une collection
  const handleSave = async (item, remove = false) => {
    if (needLogin()) return;
    if (item.savedByMe && remove !== true) { setRangeFor(item); return; }
    const saved = !item.savedByMe;
    updateItem(item.id, { savedByMe: saved });
    try {
      if (saved) await axios.post(`${apiUrl}/api/publications/${item.id}/save`, { userId });
      else await axios.delete(`${apiUrl}/api/publications/${item.id}/save`, { data: { userId } });
      if (saved) setRangeFor({ ...item, savedByMe: true });
      else setToast("Retirée de tes vidéos gardées");
    } catch {
      updateItem(item.id, { savedByMe: item.savedByMe });
      setToast("Action impossible pour le moment.");
    }
  };

  const handleFollow = async (item) => {
    if (needLogin()) return;
    setItems((previous) => previous.map((it) => (it.userId === item.userId ? { ...it, isFollowing: true } : it)));
    try {
      await axios.post(`${apiUrl}/api/users/follow`, { followerId: userId, followingId: item.userId }, { headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` } });
      setToast(`Tu suis @${item.username} ✨`);
    } catch (followError) {
      if (followError.response?.status === 400) return; // déjà suivi
      setItems((previous) => previous.map((it) => (it.userId === item.userId ? { ...it, isFollowing: false } : it)));
      setToast("Action impossible pour le moment.");
    }
  };

  const hide = async (item, author) => {
    setItems((previous) => previous.filter((it) => (author ? it.userId !== item.userId : it.id !== item.id)));
    setToast(author ? `Tu ne verras plus @${item.username}` : "On t’en montrera moins comme ça");
    try {
      await axios.post(`${apiUrl}/api/publications/videos/hide`, {
        userId,
        publicationId: item.id,
        authorId: author ? item.userId : undefined,
      });
    } catch {
      // déjà retiré de l’écran
    }
  };

  const report = async (item) => {
    const token = localStorage.getItem("token");
    try {
      const r = await fetch(`${apiUrl}/api/safety-reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          target: `Vidéo #${item.id} de @${item.username || item.userId}`,
          description: "Signalement depuis le fil Vidéos : contenu à vérifier.",
        }),
      });
      setToast(r.ok ? "Merci, on va vérifier cette vidéo." : "Signalement impossible pour le moment.");
    } catch {
      setToast("Signalement impossible pour le moment.");
    }
  };

  const videoUrl = (item) => item.video?.url || item.video?.src || item.video?.secure_url || (typeof item.video === "string" ? item.video : "");

  const download = (item) => {
    if (item.locked) { openPremiumUpsell("download"); return; }
    const url = videoUrl(item);
    if (!url) return;
    if (item.allowDownload === false && Number(item.userId) !== Number(user?.id)) return;
    downloadPublicationMedia({ publicationId: item.id, url, kind: "video", name: `onvm-${item.id}.mp4` });
  };


  const copyLink = async (item) => {
    const url = `${window.location.origin}/p/${item.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast("Lien copié 🔗");
    } catch {
      setToast(url);
    }
  };

  const closeHold = (resume = true) => {
    if (resume) hold?.resume?.();
    setHold(null);
  };

  // Lien unique de la vidéo + WhatsApp, Facebook, amis ONVM…
  const handleShare = (item) => setShareFor(item);

  const openComments = async (item) => {
    setCommentsFor({ ...item, comments: item.comments || [] });
    try {
      const { data } = await axios.get(`${apiUrl}/api/publications/${item.id}/comments`);
      if (Array.isArray(data)) {
        setCommentsFor((current) => (current?.id === item.id ? { ...current, comments: data } : current));
        updateItem(item.id, { commentCount: data.length, comments: data });
      }
    } catch {
      // la section affiche ce qu’elle a
    }
  };

  const emptyText =
    empty === "following"
      ? "Suis des personnes pour voir leurs vidéos ici."
      : empty === "commune"
        ? "Indique ta commune dans ton profil pour voir les vidéos autour de toi."
        : tab === "around"
          ? "Pas encore de vidéo autour de toi. Lance la première !"
          : tab === "following"
            ? "Les personnes que tu suis n’ont pas encore posté de vidéo."
            : "Aucune vidéo pour l’instant.";

  return (
    <main className="onvm-videos">
      <header className="onvm-videos__top">
        <button type="button" className="onvm-videos__round" onClick={() => navigate("/search")} aria-label="Rechercher">
          <FiSearch />
        </button>
        <nav className="onvm-videos__tabs" aria-label="Fils vidéo">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? "is-active" : ""}
              aria-pressed={tab === t.id}
              onClick={() => switchTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="onvm-videos__round"
          onClick={() => setMuted((value) => !value)}
          aria-label={muted ? "Activer le son" : "Couper le son"}
        >
          {muted ? <FiVolumeX /> : <FiVolume2 />}
        </button>
      </header>

      <div className="onvm-videos__feed" ref={feedRef}>
        {items.map((item, index) => (
          <div key={item.id} data-index={index} className="onvm-videos__slot">
            <VideoSlide
              item={item}
              active={index === activeIndex && !commentsFor && !shareFor && !hold}
              near={Math.abs(index - activeIndex) <= 1}
              muted={muted}
              speed={speed}
              isMe={Number(item.userId) === Number(userId)}
              onLike={handleLike}
              onSave={handleSave}
              onFollow={handleFollow}
              onOpenComments={openComments}
              onShare={handleShare}
              onOpenProfile={(target) => navigate(`/profile/${target.userId}`)}
              onHold={(target, resume) => setHold({ item: target, resume })}
            />
          </div>
        ))}

        {!items.length && !loading && !error && (
          <div className="onvm-videos__empty">
            <span className="onvm-videos__emptyicon">{tab === "around" ? "📍" : tab === "following" ? "👥" : "🎬"}</span>
            <p>{emptyText}</p>
            {empty === "following" || empty === "commune" ? (
              <button type="button" onClick={() => navigate(empty === "commune" ? "/pres-de-moi" : "/search")}>
                {empty === "commune" ? "Choisir ma commune" : "Trouver des personnes"}
              </button>
            ) : (
              <button type="button" onClick={() => navigate("/create-publication")}>
                Publier une vidéo
              </button>
            )}
          </div>
        )}

        {loading && !items.length && (
          <div className="onvm-videos__empty">
            <span className="onvm-videos__spinner" aria-label="Chargement" />
          </div>
        )}

        {error && (
          <div className="onvm-videos__empty">
            <p>{error}</p>
            <button type="button" onClick={loadMore}>
              Réessayer
            </button>
          </div>
        )}
      </div>

      {hold && (
        <div className="onvm-videos__sheet-backdrop" onClick={(e) => e.target === e.currentTarget && closeHold()}>
          <div className="onvm-vsheet" role="dialog" aria-label="Options de la vidéo">
            <span className="onvm-vsheet__grip" />
            <h3>Vitesse</h3>
            <div className="onvm-vsheet__speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={speed === s ? "is-active" : ""}
                  onClick={() => {
                    setSpeed(s);
                    closeHold();
                  }}
                >
                  {String(s).replace(".", ",")}×
                </button>
              ))}
            </div>
            <div className="onvm-vsheet__grid">
              {(hold.item.allowDownload !== false || Number(hold.item.userId) === Number(user?.id)) && (
                <button type="button" onClick={() => { download(hold.item); closeHold(); }}>
                  <i><FiDownload /></i>Télécharger
                </button>
              )}
              <button type="button" onClick={() => { const it = hold.item; closeHold(false); setShareFor(it); }}>
                <i><FiSend /></i>Envoyer à un ami
              </button>
              <button type="button" onClick={() => { copyLink(hold.item); closeHold(); }}>
                <i><FiLink /></i>Copier le lien
              </button>
              <button type="button" onClick={() => { handleSave(hold.item, true); closeHold(); }}>
                <i><FiBookmark /></i>{hold.item.savedByMe ? "Retirer" : "Garder"}
              </button>
            </div>
            {Number(hold.item.userId) !== Number(userId) && (
              <>
                <button type="button" className="onvm-vsheet__row" onClick={() => { hide(hold.item, false); closeHold(false); }}>
                  <FiEyeOff /> Pas intéressé <small>moins de vidéos comme ça</small>
                </button>
                <button type="button" className="onvm-vsheet__row" onClick={() => { hide(hold.item, true); closeHold(false); }}>
                  <FiUserX /> Ne plus voir @{hold.item.username}
                </button>
                <button type="button" className="onvm-vsheet__row is-danger" onClick={() => { report(hold.item); closeHold(); }}>
                  <FiFlag /> Signaler
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {commentsFor && (
        <CommentsSection
          key={commentsFor.id}
          publication={commentsFor}
          user={user}
          onClose={() => setCommentsFor(null)}
          onUpdated={(comments) => {
            setCommentsFor((current) => (current ? { ...current, comments } : current));
            updateItem(commentsFor.id, {
              comments,
              commentCount: comments.length,
            });
          }}
        />
      )}

      {rangeFor && <SaveSheet postId={rangeFor.id} onRemove={() => handleSave(rangeFor, true)} onClose={() => setRangeFor(null)} />}

      {shareFor && (
        <ShareSheet
          type="p"
          id={shareFor.id}
          title={`Vidéo de @${shareFor.username || "ONVM"}`}
          text={(shareFor.content || "Regarde cette vidéo sur ONVM").slice(0, 100)}
          currentUser={user}
          onClose={() => setShareFor(null)}
        />
      )}

      {toast && (
        <div className="onvm-videos__toast" role="status">
          {toast}
        </div>
      )}

      <BottomNav />
    </main>
  );
}
