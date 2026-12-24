import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./PostMedia.css";
import { FiVolume2, FiVolumeX, FiX, FiPlay, FiHeart, FiMessageCircle, FiDownload } from "react-icons/fi";
import { fastImage, videoPoster, lightVideo } from "../../utils/fastMedia";
import { downloadPublicationMedia } from "../../utils/premium";
import SpoilerMedia from "../SpoilerMedia";
import { canAutoplay, countSavedVideo } from "../../utils/dataSaver";
const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
function mediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function isVideoItem(item) {
  return /video/i.test(item?.kind || item?.type || "") || /\.(mp4|mov|webm|m4v|3gp)(\?|$)/i.test(item?.url || "");
}

// Vidéo dans le fil : muette, joue seule quand elle est visible (comme Threads)
function InlineVideo({ src, muted, onToggleMute, onOpen, poster, onRatio }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.6 && !document.hidden) {
          if (!canAutoplay()) {
            // Mode petit forfait : la vidéo attend un toucher
            if (!video.dataset.counted) { video.dataset.counted = "1"; countSavedVideo(); }
            return;
          }
          video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        } else {
          video.pause();
          setPlaying(false);
        }
      },
      { threshold: [0, 0.6, 1] }
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [src]);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  return (
    <>
      <video
        ref={ref}
        src={lightVideo(src)}
        poster={poster}
        muted={muted}
        loop
        playsInline
        preload={canAutoplay() ? "metadata" : "none"}
        onClick={onOpen}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          if (v.videoWidth && v.videoHeight) onRatio?.(v.videoWidth / v.videoHeight);
        }}
      />
      {duration > 0 && (
        <span className="onvm-pmedia__badge">
          ▶ {Math.floor(duration / 60)}:{String(Math.floor(duration % 60)).padStart(2, "0")}
        </span>
      )}
      {!playing && (
        <span className="onvm-pmedia__play" aria-hidden="true">
          <FiPlay />
        </span>
      )}
      {!playing && !canAutoplay() && (
        <span className="onvm-pmedia__saver">⚡ Petit forfait · toucher pour lire</span>
      )}
      <button
        type="button"
        className="onvm-pmedia__mute"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
        aria-label={muted ? "Activer le son" : "Couper le son"}
      >
        {muted ? <FiVolumeX /> : <FiVolume2 />}
      </button>
    </>
  );
}

// Point touché, en proportions (0 à 1) de la photo ENTIÈRE : dans le fil la photo
// est souvent recadrée (object-fit), il faut compter la partie qu'on ne voit pas.
function pointInImage(img, clientX, clientY) {
  const r = img.getBoundingClientRect();
  const nw = img.naturalWidth || r.width;
  const nh = img.naturalHeight || r.height;
  const fit = window.getComputedStyle(img).objectFit;
  const k = (fit === "contain" ? Math.min : Math.max)(r.width / nw, r.height / nh);
  const w = nw * k;
  const h = nh * k;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  return {
    x: clamp((clientX - r.left - (r.width - w) / 2) / w),
    y: clamp((clientY - r.top - (r.height - h) / 2) / h),
  };
}

// ✂️ Appui long sur une photo : « répondre avec un morceau »
function pressHandlers(pressRef, onFire) {
  const cancel = () => {
    const p = pressRef.current;
    if (p && !p.fired) { window.clearTimeout(p.timer); pressRef.current = null; }
  };
  return {
    onPointerDown: (e) => {
      cancel();
      pressRef.current = null;
      if (e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;
      const img = e.currentTarget.tagName === "IMG" ? e.currentTarget : e.currentTarget.querySelector("img");
      if (!img) return;
      const p = { sx: e.clientX, sy: e.clientY };
      p.timer = window.setTimeout(() => {
        p.fired = true;
        onFire(pointInImage(img, p.sx, p.sy));
      }, 420);
      pressRef.current = p;
    },
    onPointerMove: (e) => {
      const p = pressRef.current;
      if (p && !p.fired && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e) => e.preventDefault(),
  };
}

// Grand écran : on glisse horizontalement entre les photos et vidéos
function Viewer({ items, start, onClose, author, liked, likes, comments, onLike, onComments, publicationId, allowDownload, onPiece }) {
  useBackClose(() => onClose?.());
  const trackRef = useRef(null);
  const swipeRef = useRef(null);
  const pressRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [index, setIndex] = useState(start);
  const [drag, setDrag] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (track) track.scrollLeft = start * track.clientWidth;
    const onKey = (e) => e.key === "Escape" && closeRef.current?.();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [start]);

  // Seule la vidéo affichée joue
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    Array.from(track.querySelectorAll("video")).forEach((video) => {
      if (Number(video.dataset.index) === index) video.play().catch(() => undefined);
      else video.pause();
    });
  }, [index]);

  return createPortal(
    <div
      className="onvm-pviewer"
      role="dialog"
      aria-label="Média en grand"
      style={drag ? { transform: `translateY(${drag}px)`, opacity: Math.max(0.4, 1 - drag / 500) } : undefined}
      onTouchStart={(e) => {
        const t = e.touches[0];
        swipeRef.current = { x: t.clientX, y: t.clientY, down: null };
      }}
      onTouchMove={(e) => {
        const s0 = swipeRef.current;
        if (!s0) return;
        const t = e.touches[0];
        const dx = t.clientX - s0.x;
        const dy = t.clientY - s0.y;
        if (s0.down === null && Math.abs(dx) + Math.abs(dy) > 10) s0.down = dy > 0 && Math.abs(dy) > Math.abs(dx);
        if (s0.down) setDrag(Math.max(0, dy));
      }}
      onTouchEnd={() => {
        const closing = drag > 110;
        swipeRef.current = null;
        setDrag(0);
        if (closing) onClose();
      }}
    >
      <button type="button" className="onvm-pviewer__close" onClick={onClose} aria-label="Fermer">
        <FiX />
      </button>
      {allowDownload !== false && (
        <button
          type="button"
          className="onvm-pviewer__save"
          onClick={() =>
            downloadPublicationMedia({
              publicationId,
              url: mediaUrl(items[index]?.url),
              kind: isVideoItem(items[index]) ? "video" : "image",
            })
          }
          aria-label="Enregistrer dans la galerie"
        >
          <FiDownload />
        </button>
      )}
      {onPiece && !isVideoItem(items[index]) && <span className="onvm-pviewer__tip">✂️ Appuie longtemps sur un détail pour répondre avec</span>}
      {items.length > 1 && (
        <span className="onvm-pviewer__count">
          {index + 1} / {items.length}
        </span>
      )}
      <div
        className="onvm-pviewer__track"
        ref={trackRef}
        onScroll={(e) => {
          const t = e.currentTarget;
          const i = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
          if (i !== index) setIndex(i);
        }}
      >
        {items.map((item, i) => (
          <div key={i} className="onvm-pviewer__slide" onClick={(e) => e.target === e.currentTarget && onClose()}>
            {isVideoItem(item) ? (
              <video data-index={i} src={mediaUrl(item.url)} controls playsInline loop autoPlay={i === start} />
            ) : (
              <img
                src={fastImage(mediaUrl(item.url), 1600)}
                alt=""
                draggable={false}
                {...(onPiece ? pressHandlers(pressRef, (point) => { onClose(); onPiece({ index: i, url: item.url, point }); }) : {})}
              />
            )}
          </div>
        ))}
      </div>
      {author && (
        <div className="onvm-pviewer__bar">
          {author.avatar ? <img src={author.avatar} alt="" data-avatar="true" /> : <span className="onvm-pviewer__av" />}
          <span className="onvm-pviewer__who">
            <b>{author.name}</b>
            {author.text && <small>{author.text}</small>}
          </span>
          <button type="button" className={liked ? "is-on" : ""} onClick={onLike} aria-pressed={liked} aria-label="J’aime">
            <FiHeart /> {likes}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onComments?.();
            }}
            aria-label="Commentaires"
          >
            <FiMessageCircle /> {comments}
          </button>
        </div>
      )}
      {items.length > 1 && (
        <div className="onvm-pviewer__dots" aria-hidden="true">
          {items.map((_, i) => (
            <i key={i} className={i === index ? "is-on" : ""} />
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}

// Médias d'une publication, façon Threads :
// - un seul média : assez grand mais sans couvrir l'écran ;
// - plusieurs : une rangée qu'on fait défiler horizontalement ;
// - toucher ouvre le grand écran.
export default function PostMedia({ media, author, liked, likes, comments, onLike, onComments, publicationId, allowDownload = true, onPiece, onFirstImage }) {
  const items = (media || []).filter((item) => item?.url && !/audio/i.test(item.kind || item.type || ""));
  const locked = (media || []).filter((item) => item?.locked && item.kind !== "audio");
  const [open, setOpen] = useState(null);
  const [muted, setMuted] = useState(true);
  const pressRef = useRef(null);
  // Présentation « réponds avec un morceau de photo » : une seule fois, sur la première photo vue
  const firstImage = (media || []).find((m) => m?.url && !/video|audio/i.test(m.kind || m.type || "") && !/\.(mp4|mov|webm)(\?|$)/i.test(m.url))?.url;
  useEffect(() => {
    if (!onFirstImage || !firstImage || window.__onvmPieceIntro) return undefined;
    try { if (localStorage.getItem("onvm_piece_intro")) return undefined; } catch { return undefined; }
    window.__onvmPieceIntro = true;
    const t = window.setTimeout(() => {
      try { localStorage.setItem("onvm_piece_intro", "1"); } catch { /* ignore */ }
      onFirstImage(fastImage(mediaUrl(firstImage), 900));
    }, 3500);
    return () => { window.clearTimeout(t); window.__onvmPieceIntro = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstImage]);
  // Largeur réelle de la colonne : les tailles sont calculées comme Threads
  const boxRef = useRef(null);
  const [colW, setColW] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const measure = () => setColW(Math.round(el.getBoundingClientRect().width) || 0);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Chaque média garde sa vraie forme (paysage, portrait, carré), comme sur Threads
  const [ratios, setRatios] = useState({});
  const setRatio = (i, r) => {
    if (!r || !Number.isFinite(r)) return;
    setRatios((m) => (Math.abs((m[i] || 0) - r) < 0.01 ? m : { ...m, [i]: r }));
  };
  const ratioOf = (item, i) => {
    const known = ratios[i] || (item.width && item.height ? item.width / item.height : 0);
    if (known) return known;
    return isVideoItem(item) ? 9 / 16 : 4 / 5;
  };

  // 👑 Compte Premium vu par un compte gratuit : médias cachés façon Threads
  if (locked.length) {
    return (
      <div className={`onvm-pmedia ${locked.length === 1 ? "is-single" : "is-multi"}`} onClick={(e) => e.stopPropagation()}>
        {locked.map((item, i) => (
          <div key={i} className={`onvm-pmedia__item ${item.kind === "video" ? "is-video" : ""}`}>
            <SpoilerMedia blurUrl={item.blurUrl} kind={item.kind} />
          </div>
        ))}
      </div>
    );
  }

  if (!items.length) return null;
  const single = items.length === 1;

  const startPiece = (item, i) => (point) => onPiece({ index: i, url: item.url, point });

  // Géométrie Threads (mesurée sur l'appli) :
  // - un seul média : toute la largeur de la colonne, hauteur max = 1,6 × largeur
  //   (un portrait 9:16 devient donc un peu plus étroit) ;
  // - plusieurs médias : même hauteur pour tous (≈ 0,76 × largeur de colonne),
  //   largeur selon la forme de chacun, et on fait défiler.
  const sizeOf = (item, i) => {
    if (!colW) return undefined;
    const r = Math.min(1.91, Math.max(0.56, ratioOf(item, i)));
    if (single) {
      let w = colW;
      let h = w / r;
      const maxH = colW * 1.6;
      if (h > maxH) { h = maxH; w = h * r; }
      return { width: Math.round(w), height: Math.round(h) };
    }
    const h = Math.round(colW * 0.76);
    // Comme Threads : une photo très haute (9:16) est recadrée en 4:5 dans le carrousel,
    // donc presque carrée au lieu d'une bande longue et étroite
    return { width: Math.round(Math.min(colW * 0.92, h * Math.min(Math.max(r, 0.8), 1.5))), height: h };
  };

  return (
    <>
      <div ref={boxRef} className={`onvm-pmedia-col`} aria-hidden="true" />
      <div className={`onvm-pmedia ${single ? "is-single" : "is-multi"} ${colW ? "is-sized" : ""}`} onClick={(e) => e.stopPropagation()}>
        {items.map((item, i) => {
          const video = isVideoItem(item);
          return (
            <div
              key={`${item.url}-${i}`}
              className={`onvm-pmedia__item ${video ? "is-video" : ""} ${ratioOf(item, i) >= 1.05 ? "is-wide" : ratioOf(item, i) <= 0.95 ? "is-tall" : "is-square"}`}
              style={{ "--r": Math.min(1.9, Math.max(0.56, ratioOf(item, i))), ...(sizeOf(item, i) || {}) }}
              onClick={() => {
                if (pressRef.current?.fired) { pressRef.current = null; return; } // c'était un appui long
                if (!video) setOpen(i);
              }}
              {...(video || !onPiece ? {} : pressHandlers(pressRef, startPiece(item, i)))}
              role={video ? undefined : "button"}
              aria-label={video ? undefined : `Voir la photo ${i + 1} en grand`}
            >
              {video ? (
                <InlineVideo
                  src={mediaUrl(item.url)}
                  poster={item.thumbnail ? mediaUrl(item.thumbnail) : videoPoster(mediaUrl(item.url))}
                  muted={muted}
                  onToggleMute={() => setMuted((m) => !m)}
                  onOpen={() => setOpen(i)}
                  onRatio={(r) => setRatio(i, r)}
                />
              ) : (
                <img
                  src={fastImage(mediaUrl(item.url), 900)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onLoad={(e) => setRatio(i, e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
                />
              )}
            </div>
          );
        })}
      </div>
      {open != null && (
        <Viewer
          items={items}
          start={open}
          onClose={() => setOpen(null)}
          author={author}
          liked={liked}
          likes={likes}
          comments={comments}
          onLike={onLike}
          onComments={onComments}
          publicationId={publicationId}
          allowDownload={allowDownload}
          onPiece={onPiece}
        />
      )}
    </>
  );
}
