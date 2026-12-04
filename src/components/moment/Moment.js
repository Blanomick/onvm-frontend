import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiBell, FiCamera, FiLock, FiRefreshCw, FiZap } from "react-icons/fi";
import BottomNav from "../BottomNav";
import { getUploadSignature, uploadToCloudinary } from "../../utils/cloudinaryUpload";
import { showToast } from "../../utils/toast";
import "./Moment.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const REACTIONS = [
  { kind: "wow", label: "Wow" },
  { kind: "miam", label: "Miam" },
  { kind: "haha", label: "Haha" },
  { kind: "top", label: "Top" },
];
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

function PostCard({ post, big, onReact }) {
  const total = Object.values(post.reactions || {}).reduce((sum, n) => sum + n, 0);
  return (
    <article className={`onvm-moment-card ${big ? "is-big" : ""}`}>
      <div className="onvm-moment-card__media">
        {post.mediaKind === "video" ? (
          <video src={post.mediaUrl} playsInline muted loop autoPlay />
        ) : (
          <img src={post.mediaUrl} alt={post.caption || `Moment de ${post.username}`} loading="lazy" />
        )}
        <span className={`onvm-moment-badge ${post.late ? "is-late" : ""}`}>
          {post.late ? `En retard de ${post.lateMinutes} min` : "À l’heure"}
        </span>
      </div>
      <div className="onvm-moment-card__body">
        <div className="onvm-moment-card__who">
          <img src={mediaUrl(post.profilePicture)} alt="" data-avatar="true" />
          <strong>{post.mine ? "Toi" : post.username}</strong>
          {total > 0 && <small>{total} réaction{total > 1 ? "s" : ""}</small>}
        </div>
        {post.caption && <p>{post.caption}</p>}
        {!post.mine && (
          <div className="onvm-moment-reactions">
            {REACTIONS.map((reaction) => (
              <button
                key={reaction.kind}
                type="button"
                className={post.myReaction === reaction.kind ? "is-active" : ""}
                aria-pressed={post.myReaction === reaction.kind}
                onClick={() => onReact(post, reaction.kind)}
              >
                {reaction.label}
                {post.reactions?.[reaction.kind] ? <span>{post.reactions[reaction.kind]}</span> : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export default function Moment() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [draft, setDraft] = useState(null); // { file, preview }
  const [caption, setCaption] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scope, setScope] = useState("circles");
  const [feed, setFeed] = useState(null);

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

  const pick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      showToast("Le moment du jour, c’est une photo.", "error");
      return;
    }
    setDraft({ file, preview: URL.createObjectURL(file) });
  };

  const send = async () => {
    if (!draft || sending) return;
    setSending(true);
    setProgress(0);
    try {
      const token = localStorage.getItem("token");
      const signature = await getUploadSignature(apiUrl, token);
      const file = await shrinkImage(draft.file);
      const uploaded = await uploadToCloudinary(file, signature, "image", (loaded, total) =>
        setProgress(total ? Math.min(99, Math.round((loaded / total) * 100)) : 0)
      );
      const result = await api("/today/post", {
        method: "POST",
        body: JSON.stringify({ mediaUrl: uploaded.url, mediaKind: "image", caption }),
      });
      setDraft(null);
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
    <main className={`onvm-moment ${info && !info.posted ? "is-dark" : ""}`}>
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

          <button type="button" className="onvm-moment__cta" onClick={() => fileRef.current?.click()}>
            <FiCamera aria-hidden="true" /> Capturer mon moment
          </button>
        </section>
      )}

      {/* Aperçu avant envoi */}
      {draft && (
        <section className="onvm-moment__draft">
          <img src={draft.preview} alt="Aperçu de ton moment" />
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
            <button type="button" className="onvm-moment__ghost" onClick={() => setDraft(null)} disabled={sending}>
              Reprendre
            </button>
            <button type="button" className="onvm-moment__cta" onClick={send} disabled={sending}>
              {sending ? `Envoi… ${progress ? `${progress} %` : ""}` : "Poster mon moment"}
            </button>
          </div>
        </section>
      )}

      {/* Après avoir posté : les moments des autres */}
      {info?.posted && (
        <section className="onvm-moment__feed">
          <h1>{info.prompt}</h1>
          <p className="onvm-moment__sub">
            {info.count} moment{info.count > 1 ? "s" : ""} aujourd’hui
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
                <PostCard key={post.id} post={post} big onReact={react} />
              ))}
              <div className="onvm-moment__grid">
                {feed.posts.filter((post) => !post.mine).map((post) => (
                  <PostCard key={post.id} post={post} onReact={react} />
                ))}
              </div>
              {feed.posts.filter((post) => !post.mine).length === 0 && (
                <p className="onvm-moment__empty">
                  {scope === "circles"
                    ? "Personne de tes cercles n’a encore posté. Regarde « Autour de moi » ou « Monde »."
                    : "Personne d’autre n’a encore posté ici. Reviens un peu plus tard !"}
                </p>
              )}
            </>
          )}
        </section>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={pick}
      />

      <BottomNav />
    </main>
  );
}
