import { useBackClose } from "../../utils/backButton";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiBell, FiCamera, FiLock, FiRefreshCw, FiZap, FiImage, FiMusic, FiVolume2, FiVolumeX, FiX, FiShare2 } from "react-icons/fi";
import MusicSheet, { Cover } from "./MusicSheet";
import MomentViewer from "./MomentViewer";
import { FiPlay, FiPause } from "react-icons/fi";
import { playMusic, stopMusic, onMusicChange, playingKey, playProgress } from "./music";
import BottomNav from "../BottomNav";
import { getUploadSignature, uploadToCloudinary } from "../../utils/cloudinaryUpload";
import { showToast } from "../../utils/toast";
import "./Moment.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const SCOPES = [
  { id: "circles", label: "Mes cercles" },
  { id: "nearby", label: "Autour de moi" },
  { id: "world", label: "Monde" },
];
const TILE_COLORS = ["#C7C2FF", "#9EE6D0", "#FFD6A8", "#B8D8FF", "#FFB8C8", "#A8E1FF"];

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function api(path, options = {}) {
  const response = await fetch(`${apiUrl}/api/moments${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Erreur réseau.");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function mediaUrl(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// Photo réduite avant l'envoi (plus rapide sur réseau mobile)
async function shrinkImage(file, max = 1440) {
  if (!/^image\//.test(file.type) || /gif/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], "moment.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

function isToday(file) {
  const t = Number(file?.lastModified) || 0;
  if (!t) return true;
  return new Date(t).toDateString() === new Date().toDateString();
}

function kindOfFile(file) {
  const t = String(file?.type || "");
  if (t.startsWith("video/") || /\.(mp4|mov|webm|3gp|mkv)$/i.test(file?.name || "")) return "video";
  if (t.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file?.name || "")) return "image";
  return null;
}

// Photo partagée depuis Snapchat, la galerie… (appli Android)
export const SHARED_KEY = "onvm_shared";
async function readSharedFile() {
  let shared = null;
  try {
    shared = JSON.parse(localStorage.getItem(SHARED_KEY) || "null");
  } catch {
    shared = null;
  }
  if (!shared?.path) return null;
  localStorage.removeItem(SHARED_KEY);
  if (Date.now() - Number(shared.at || 0) > 30 * 60 * 1000) return null;
  const cap = window.Capacitor;
  const src = cap?.convertFileSrc ? cap.convertFileSrc(`file://${shared.path}`) : null;
  if (!src) return null;
  const response = await fetch(src);
  const blob = await response.blob();
  const file = new File([blob], shared.name || "partage", { type: shared.type || blob.type, lastModified: Date.now() });
  return { file, from: /snap/i.test(`${shared.from || ""} ${shared.name || ""}`) ? "Snapchat" : "une autre appli" };
}

// Petit autocollant musique (sur la photo / la carte)
function MusicSticker({ music, playKey, compact }) {
  const [playing, setPlaying] = useState(playingKey() === playKey);
  useEffect(() => onMusicChange((key) => setPlaying(key === playKey)), [playKey]);
  if (!music) return null;
  return (
    <button
      type="button"
      className={`onvm-music-sticker ${playing ? "is-playing" : ""} ${compact ? "is-compact" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        if (playing) stopMusic();
        else playMusic(music, { key: playKey });
      }}
      aria-label={playing ? "Couper la musique" : `Écouter ${music.title}`}
    >
      <span className="onvm-music-sticker__disc">
        {music.cover ? <img src={music.cover} alt="" /> : <FiMusic />}
      </span>
      <span className="onvm-music-sticker__text">
        <b>{music.title}</b>
        {!compact && <small>{music.artist}</small>}
      </span>
    </button>
  );
}

// Forme du son + choix du passage de 15 s, avec écoute du passage
function SegmentPicker({ music, onChange }) {
  const total = 30;
  const length = 15;
  const start = music.start || 0;
  const [playing, setPlaying] = useState(playingKey() === "draft");
  const [pos, setPos] = useState(0);
  useEffect(() => onMusicChange((key) => setPlaying(key === "draft")), []);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => setPos(playProgress()), 120);
    return () => clearInterval(timer);
  }, [playing]);
  const bars = React.useMemo(
    () => Array.from({ length: 36 }, (_, i) => 25 + Math.round(Math.abs(Math.sin((i + 1) * ((Number(music.id) || 3) % 7 + 1.3))) * 70)),
    [music.id]
  );
  const listen = (next = music) => playMusic(next, { key: "draft" });
  const head = playing && pos >= start ? Math.min(100, ((pos - start) / length) * 100) : 0;
  return (
    <div className="onvm-segment">
      <div className="onvm-segment__wave">
        {bars.map((h, i) => (
          <i key={i} style={{ height: `${h}%` }} />
        ))}
        <span className="onvm-segment__window" style={{ left: `${(start / total) * 100}%`, width: `${(length / total) * 100}%` }}>
          {playing && <span className="onvm-segment__head" style={{ left: `${head}%` }} />}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={total - length}
        step={1}
        value={start}
        onChange={(e) => {
          stopMusic();
          onChange({ ...music, start: Number(e.target.value), duration: length });
        }}
        onPointerUp={(e) => listen({ ...music, start: Number(e.currentTarget.value), duration: length })}
        onTouchEnd={(e) => listen({ ...music, start: Number(e.currentTarget.value), duration: length })}
        aria-label="Choisir le passage"
      />
      <div className="onvm-segment__bar">
        <button type="button" className="onvm-segment__play" onClick={() => (playing ? stopMusic() : listen())}>
          {playing ? <FiPause /> : <FiPlay />}
          {playing ? "Pause" : "Écouter le passage"}
        </button>
        <small>
          0:{String(start).padStart(2, "0")} → 0:{String(start + length).padStart(2, "0")}
        </small>
      </div>
      <p className="onvm-segment__hint">Fais glisser le cadre violet pour choisir le passage, puis écoute-le.</p>
    </div>
  );
}

export default function Moment() {
  const navigate = useNavigate();
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [music, setMusic] = useState(null);
  const [muteVideo, setMuteVideo] = useState(false);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [draft, setDraft] = useState(null); // { file, preview, kind, source, from }
  const [caption, setCaption] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scope, setScope] = useState("circles");
  const [feed, setFeed] = useState(null);
  const [viewerIndex, setViewerIndex] = useState(null);
  useBackClose(() => { if (!sending) { stopMusic(); setDraft(null); } }, Boolean(draft));
  useBackClose(() => setSourceOpen(false), sourceOpen);

  const load = useCallback(async () => {
    setError("");
    try {
      setInfo(await api("/today"));
    } catch (loadError) {
      setError(loadError.status === 401 ? "Reconnecte-toi pour jouer." : "Impossible de charger le moment du jour.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Chrono (et passage automatique « en attente » → « ouvert »)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (info?.state !== "waiting") return undefined;
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [info?.state, load]);

  useEffect(() => {
    if (!info?.posted) return;
    setFeed(null);
    api(`/today/feed?scope=${scope}`)
      .then(setFeed)
      .catch(() => setFeed({ posts: [] }));
  }, [info?.posted, scope]);

  useEffect(() => () => draft?.preview && URL.revokeObjectURL(draft.preview), [draft]);

  const applyFile = useCallback((file, source, from) => {
    const kind = kindOfFile(file);
    if (!kind) {
      showToast("Choisis une photo ou une vidéo.", "error");
      return;
    }
    if (source === "gallery" && !isToday(file)) {
      showToast("Choisis une photo ou une vidéo prise aujourd’hui : le moment, c’est maintenant.", "error");
      return;
    }
    if (kind === "video" && file.size > 100 * 1024 * 1024) {
      showToast("Vidéo trop lourde : 100 Mo maximum.", "error");
      return;
    }
    setMusic(null);
    setMuteVideo(false);
    setDraft({ file, preview: URL.createObjectURL(file), kind, source, from });
  }, []);

  const pick = (source) => (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setSourceOpen(false);
    if (file) applyFile(file, source);
  };

  // Partage reçu depuis Snapchat / la galerie (appli Android)
  useEffect(() => {
    if (!info) return undefined;
    const take = async () => {
      if (!localStorage.getItem(SHARED_KEY)) return;
      if (info.state === "waiting") {
        showToast("Le moment du jour n’a pas encore commencé. Garde ta photo pour tout à l’heure !", "error");
        localStorage.removeItem(SHARED_KEY);
        return;
      }
      if (info.posted) {
        showToast("Tu as déjà posté ton moment aujourd’hui.", "error");
        localStorage.removeItem(SHARED_KEY);
        return;
      }
      try {
        const shared = await readSharedFile();
        if (shared) applyFile(shared.file, "share", shared.from);
      } catch {
        showToast("Impossible d’ouvrir le fichier partagé.", "error");
      }
    };
    take();
    window.addEventListener("onvm:shared", take);
    return () => window.removeEventListener("onvm:shared", take);
  }, [info, applyFile]);

  useEffect(() => () => stopMusic(), []);

  const send = async () => {
    if (!draft || sending) return;
    setSending(true);
    setProgress(0);
    try {
      const token = localStorage.getItem("token");
      const signature = await getUploadSignature(apiUrl, token);
      const file = draft.kind === "image" ? await shrinkImage(draft.file) : draft.file;
      const uploaded = await uploadToCloudinary(file, signature, draft.kind, (loaded, total) =>
        setProgress(total ? Math.min(99, Math.round((loaded / total) * 100)) : 0)
      );
      const result = await api("/today/post", {
        method: "POST",
        body: JSON.stringify({
          mediaUrl: uploaded.url,
          mediaKind: draft.kind,
          caption,
          source: draft.source,
          music: music ? { ...music, preview: music.source === "onvm" ? music.preview : null } : null,
          muteVideo: draft.kind === "video" && Boolean(music) && muteVideo,
        }),
      });
      stopMusic();
      setDraft(null);
      setMusic(null);
      setCaption("");
      showToast(
        result.streak > 1 ? `Moment posté ! Série : ${result.streak} jours` : "Moment posté !",
        "success"
      );
      await load();
    } catch (sendError) {
      showToast(sendError.message || "Envoi impossible, réessaie.", "error");
    } finally {
      setSending(false);
    }
  };

  const react = async (post, kind) => {
    const previous = post.myReaction;
    const next = previous === kind ? null : kind;
    // Mise à jour immédiate, corrigée si le serveur refuse
    const apply = (mine) =>
      setFeed((current) => ({
        ...current,
        posts: current.posts.map((item) => {
          if (item.id !== post.id) return item;
          const reactions = { ...item.reactions };
          if (item.myReaction) reactions[item.myReaction] = Math.max(0, (reactions[item.myReaction] || 1) - 1);
          if (mine) reactions[mine] = (reactions[mine] || 0) + 1;
          return { ...item, reactions, myReaction: mine };
        }),
      }));
    apply(next);
    try {
      await api(`/posts/${post.id}/react`, { method: "POST", body: JSON.stringify({ kind }) });
    } catch {
      apply(previous);
      showToast("Réaction impossible.", "error");
    }
  };

  const left = info?.onTimeUntil ? info.onTimeUntil - now : 0;
  const late = info?.state === "late" || (info?.state === "open" && left <= 0);
  const lateMinutes = info?.onTimeUntil ? Math.max(1, Math.round((now - info.onTimeUntil) / 60000)) : 0;

  return (
    <main className={`onvm-moment ${info ? "is-dark" : ""}`}>
      <header className="onvm-moment__top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">
          <FiArrowLeft />
        </button>
        <span className="onvm-moment__eyebrow">
          <FiZap aria-hidden="true" /> Le moment du jour
        </span>
        {info?.streak > 0 ? (
          <span className="onvm-moment__streak" title="Jours d’affilée">
            {info.streak} j
          </span>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </header>

      {!info && !error && (
        <div className="onvm-moment__center">
          <span className="onvm-skeleton" style={{ width: 160, height: 64 }} />
          <span className="onvm-skeleton" style={{ width: 260, height: 28 }} />
        </div>
      )}

      {error && (
        <div className="onvm-moment__center">
          <p>{error}</p>
          <button type="button" className="onvm-moment__ghost" onClick={load}>
            <FiRefreshCw /> Réessayer
          </button>
        </div>
      )}

      {/* En attente de l'heure surprise */}
      {info?.state === "waiting" && (
        <section className="onvm-moment__center">
          <div className="onvm-moment__pulse" aria-hidden="true">
            <FiZap />
          </div>
          <h1>Le moment arrive aujourd’hui</h1>
          <p>
            À une heure surprise, tout le monde reçoit le même défi. Tu auras 10 minutes pour poster une photo prise
            sur le moment.
          </p>
          <p className="onvm-moment__hint">
            <FiBell aria-hidden="true" /> Garde les notifications activées pour ne pas le rater.
          </p>
          {info.streak > 0 && <p className="onvm-moment__hint">Ta série : {info.streak} jour{info.streak > 1 ? "s" : ""} d’affilée.</p>}
        </section>
      )}

      {/* Ouvert, pas encore posté */}
      {info && info.state !== "waiting" && !info.posted && !draft && (
        <section className="onvm-moment__play">
          <p className="onvm-moment__label">{late ? "Tu es en retard de" : "Il te reste"}</p>
          <p className={`onvm-moment__timer ${late ? "is-late" : ""}`}>{late ? `${lateMinutes} min` : clock(left)}</p>
          <h1>{info.prompt}</h1>
          <p className="onvm-moment__sub">Pas de filtre, pas de retouche. Ce qui se passe vraiment, là, maintenant.</p>

          <div className="onvm-moment__locked">
            {TILE_COLORS.map((color) => (
              <span key={color} style={{ background: color }} />
            ))}
            <div>
              <FiLock aria-hidden="true" />
              <strong>
                {info.count} moment{info.count > 1 ? "s" : ""} caché{info.count > 1 ? "s" : ""}
              </strong>
              <small>Poste le tien pour les débloquer</small>
            </div>
          </div>

          <button type="button" className="onvm-moment__cta" onClick={() => setSourceOpen(true)}>
            <FiCamera aria-hidden="true" /> Capturer mon moment
          </button>
        </section>
      )}

      {/* Aperçu avant envoi */}
      {draft && (
        <section className="onvm-moment__draft">
          <div className="onvm-moment__stage">
            {draft.kind === "video" ? (
              <video src={draft.preview} autoPlay loop playsInline muted={Boolean(music) && muteVideo} />
            ) : (
              <img src={draft.preview} alt="Aperçu de ton moment" />
            )}
            {draft.source === "share" && (
              <span className="onvm-moment__from">Reçu de {draft.from || "une autre appli"}</span>
            )}
            {draft.source === "gallery" && <span className="onvm-moment__from is-gallery">Depuis la galerie</span>}
            <div className="onvm-moment__tools">
              <button
                type="button"
                className={music ? "is-on" : ""}
                onClick={() => setMusicOpen(true)}
                aria-label="Ajouter une musique"
              >
                <FiMusic />
              </button>
              {draft.kind === "video" && music && (
                <button type="button" onClick={() => setMuteVideo((v) => !v)} aria-label={muteVideo ? "Remettre le son de la vidéo" : "Couper le son de la vidéo"}>
                  {muteVideo ? <FiVolumeX /> : <FiVolume2 />}
                </button>
              )}
            </div>
            {music && <MusicSticker music={music} playKey="draft" />}
          </div>

          {music && (
            <div className="onvm-moment__music">
              <div className="onvm-moment__music-head">
                <Cover music={music} size={40} />
                <span>
                  <b>{music.title}</b>
                  <small>{music.artist}</small>
                </span>
                <button type="button" onClick={() => setMusicOpen(true)}>Changer</button>
                <button type="button" aria-label="Retirer la musique" onClick={() => { stopMusic(); setMusic(null); }}>
                  <FiX />
                </button>
              </div>
              <SegmentPicker
                music={music}
                onChange={setMusic}
              />
            </div>
          )}

          <label className="onvm-moment__caption">
            <span>Légende (facultatif)</span>
            <input
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={200}
              placeholder="Un mot sur ton moment…"
            />
          </label>
          <div className="onvm-moment__row">
            <button type="button" className="onvm-moment__ghost" onClick={() => { stopMusic(); setDraft(null); }} disabled={sending}>
              Reprendre
            </button>
            <button type="button" className="onvm-moment__cta" onClick={send} disabled={sending}>
              {sending ? `Envoi… ${progress ? `${progress} %` : ""}` : "Publier mon moment"}
            </button>
          </div>
        </section>
      )}

      {/* Après avoir posté : les moments des autres */}
      {info?.posted && (
        <section className="onvm-moment__feed">
          <h1>{info.prompt}</h1>
          <p className="onvm-moment__sub">
            {info.count} moment{info.count > 1 ? "s" : ""} aujourd’hui · touche pour voir en plein écran
          </p>
          <nav className="onvm-moment__scopes" aria-label="Voir les moments de">
            {SCOPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={scope === item.id ? "is-active" : ""}
                aria-pressed={scope === item.id}
                onClick={() => setScope(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {!feed && (
            <div className="onvm-moment__grid">
              <span className="onvm-skeleton" style={{ height: 260 }} />
              <span className="onvm-skeleton" style={{ height: 260 }} />
            </div>
          )}

          {feed && (
            <>
              {feed.posts.filter((post) => post.mine).map((post) => (
                <button
                  key={post.id}
                  type="button"
                  className="onvm-wall__mine"
                  onClick={() => setViewerIndex(feed.posts.indexOf(post))}
                >
                  {post.mediaKind === "video" ? (
                    <video src={post.mediaUrl} muted playsInline preload="metadata" />
                  ) : (
                    <img src={post.mediaUrl} alt="Ton moment" />
                  )}
                  <span className="onvm-wall__mine-label">
                    Ton moment ·{" "}
                    {Object.values(post.reactions || {}).reduce((sum, n) => sum + n, 0)} réaction
                    {Object.values(post.reactions || {}).reduce((sum, n) => sum + n, 0) > 1 ? "s" : ""}
                  </span>
                  {post.music && <span className="onvm-wall__song">🎵 {post.music.title}</span>}
                </button>
              ))}
              <div className="onvm-wall">
                {feed.posts.filter((post) => !post.mine).map((post, i) => (
                  <button
                    key={post.id}
                    type="button"
                    className={`onvm-wall__tile ${i % 5 === 0 ? "is-tall" : ""}`}
                    onClick={() => setViewerIndex(feed.posts.indexOf(post))}
                    aria-label={`Moment de ${post.username}`}
                  >
                    {post.mediaKind === "video" ? (
                      <video src={post.mediaUrl} muted playsInline preload="metadata" />
                    ) : (
                      <img src={post.mediaUrl} alt="" loading="lazy" />
                    )}
                    {post.music && <span className="onvm-wall__note">🎵</span>}
                    {post.late && <span className="onvm-wall__late">+{post.lateMinutes} min</span>}
                    <img className="onvm-wall__face" src={mediaUrl(post.profilePicture)} alt="" data-avatar="true" />
                  </button>
                ))}
              </div>
              {feed.posts.filter((post) => !post.mine).length === 0 && (
                <p className="onvm-moment__empty">
                  {scope === "circles"
                    ? "Personne de tes cercles n’a encore posté. Regarde « Autour de moi » ou « Monde »."
                    : "Personne d’autre n’a encore posté ici. Reviens un peu plus tard !"}
                </p>
              )}
              {viewerIndex !== null && feed.posts[viewerIndex] && (
                <MomentViewer
                  posts={feed.posts}
                  startIndex={viewerIndex}
                  prompt={feed.prompt}
                  currentUser={JSON.parse(localStorage.getItem("user") || "{}")}
                  onReact={react}
                  onClose={() => setViewerIndex(null)}
                />
              )}
            </>
          )}
        </section>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={pick("camera")} />
      <input ref={galleryRef} type="file" accept="image/*,video/*" hidden onChange={pick("gallery")} />

      {sourceOpen && (
        <div className="onvm-music__back" onClick={() => setSourceOpen(false)} role="presentation">
          <div className="onvm-music onvm-source" role="dialog" aria-label="D’où vient ton moment" onClick={(e) => e.stopPropagation()}>
            <span className="onvm-music__grip" aria-hidden="true" />
            <h3>D’où vient ton moment ?</h3>
            <p className="onvm-source__sub">Une photo ou une vidéo de maintenant, d’où tu veux.</p>
            <button type="button" className="onvm-source__opt" onClick={() => cameraRef.current?.click()}>
              <span className="onvm-source__ico is-ink"><FiCamera /></span>
              <span><b>Appareil photo</b><small>Photo prise tout de suite</small></span>
              {!late && <em>À l’heure</em>}
            </button>
            <button type="button" className="onvm-source__opt" onClick={() => galleryRef.current?.click()}>
              <span className="onvm-source__ico is-violet"><FiImage /></span>
              <span><b>Galerie</b><small>Une photo ou vidéo d’aujourd’hui</small></span>
            </button>
            <div className="onvm-source__opt is-info">
              <span className="onvm-source__ico is-snap"><FiShare2 /></span>
              <span><b>Depuis Snapchat et autres applis</b><small>Dans Snapchat : Partager → ONVM</small></span>
            </div>
            <p className="onvm-source__note">Une photo plus ancienne qu’aujourd’hui est refusée, pour garder l’esprit « vrai, maintenant ».</p>
          </div>
        </div>
      )}

      {musicOpen && (
        <MusicSheet
          onClose={() => setMusicOpen(false)}
          onPick={(picked) => {
            const next = { ...picked, start: 0, duration: 15 };
            setMusic(next);
            setMusicOpen(false);
            playMusic(next, { key: "draft" });
          }}
        />
      )}

      <BottomNav />
    </main>
  );
}
