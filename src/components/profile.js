import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Cropper from "react-cropper";
import "cropperjs/dist/cropper.css";
import { BsPinAngleFill, BsQrCode } from "react-icons/bs";
import {
  FiAlignLeft, FiArrowLeft, FiBarChart2, FiBookmark, FiCamera, FiEye, FiGrid, FiHeart, FiImage, FiLock,
  FiMessageCircle, FiPlay, FiRepeat, FiSettings, FiShare2, FiZap,
} from "react-icons/fi";
import BottomNav from "./BottomNav";
import BioText from "./BioText";
import PhotoViewer from "./PhotoViewer";
import ShareSheet from "./ShareSheet";
import VerifiedBadge from "./VerifiedBadge";
import ProfileHighlights from "./story/ProfileHighlights";
import PostCard from "./discover/PostCard";
import MyWeek from "./profile/MyWeek";
import PostMenu from "./profile/PostMenu";
import PostsOverlay from "./profile/PostsOverlay";
import SavedTab from "./profile/SavedTab";
import Sheet, { Row } from "./profile/Sheet";
import { postThumb } from "./profile/thumb";
import { DEFAULT_AVATAR, isDefaultAvatar } from "../utils/avatarFallback";
import { updateSavedUser } from "../utils/currentUser";
import { usePostRemoval } from "../utils/postRemoval";
import { usePresence } from "../utils/presence";
import { plus } from "../utils/profilePlus";
import { decodeSpoilers, hasSpoiler } from "../utils/spoiler";
import { showToast } from "../utils/toast";
import "./Profile.css"; // styles encore utilisés par d’autres écrans
import "./profile/Profile2.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};
const photoUrl = (url) => {
  if (isDefaultAvatar(url)) return DEFAULT_AVATAR;
  if (/^https?:\/\//i.test(url)) return url.replace(/^http:\/\/(?!localhost|127\.)/i, "https://");
  return `${apiUrl}/${String(url).replace(/\\/g, "/").replace(/^\/+/, "")}`;
};
const fr = (n) => Number(n || 0).toLocaleString("fr-FR");
const plural = (n, word) => `${word}${n > 1 ? "s" : ""}`;

function lastSeen(p) {
  if (!p.known) return "";
  if (p.online) return "En ligne";
  const t = new Date(p.lastSeen || 0).getTime();
  if (!p.lastSeen || !t) return "";
  const min = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (min < 60) return `En ligne il y a ${min} min`;
  if (min < 1440) return `En ligne il y a ${Math.round(min / 60)} h`;
  if (min < 7 * 1440) return `En ligne il y a ${Math.round(min / 1440)} j`;
  return "";
}

const TABS = [
  { id: "posts", label: "Posts", icon: FiAlignLeft },
  { id: "media", label: "Médias", icon: FiGrid },
  { id: "shares", label: "Partages", icon: FiRepeat },
  { id: "saved", label: "Gardés", icon: FiBookmark, own: true },
  { id: "likes", label: "J’aime", icon: FiHeart, own: true },
];

// Une case de la grille : toucher ouvre, appui long montre le menu (chez moi)
function Tile({ post, onOpen, onHold }) {
  const timer = useRef(null);
  const held = useRef(false);
  const from = useRef(null);
  const stop = () => { clearTimeout(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const thumb = postThumb(post);
  return (
    <button
      type="button"
      className="p2-tile"
      aria-label={thumb?.isVideo ? "Vidéo" : thumb ? "Photo" : "Texte"}
      onPointerDown={(e) => {
        held.current = false;
        from.current = { x: e.clientX, y: e.clientY };
        if (onHold) timer.current = setTimeout(() => { held.current = true; try { navigator.vibrate?.(12); } catch { /* rien */ } onHold(post); }, 450);
      }}
      onPointerMove={(e) => { if (from.current && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 10) stop(); }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (held.current) { held.current = false; return; } onOpen(post); }}
    >
      {thumb?.image
        ? <img src={thumb.image} alt="" loading="lazy" draggable={false} />
        : thumb?.isVideo
          ? <video src={thumb.url} muted playsInline preload="metadata" />
          : <span className="p2-tile__text">{hasSpoiler(post.content) ? "✨ Texte caché" : decodeSpoilers(post.content || "").slice(0, 110)}</span>}
      {post.pinned ? <i><BsPinAngleFill /></i> : thumb?.locked ? <i><FiLock /></i> : thumb?.isVideo ? <i><FiPlay /></i> : null}
      {typeof post.views === "number" && <em><FiEye /> {fr(post.views)}</em>}
    </button>
  );
}

export default function Profile({ currentUser }) {
  const { id } = useParams();
  // une personne = une page neuve (aucun mélange entre deux profils)
  return <ProfilePage key={id} id={id} currentUser={currentUser} />;
}

function ProfilePage({ id, currentUser }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isOwner = Number(currentUser?.id) === Number(id);
  const presence = usePresence(isOwner ? null : id);

  const [person, setPerson] = useState(null);
  const [failed, setFailed] = useState(false);
  const [summary, setSummary] = useState(null);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [moments, setMoments] = useState(null);
  const [posts, setPosts] = useState(null);
  const [shares, setShares] = useState(null);
  const [likes, setLikes] = useState(null);
  usePostRemoval(setPosts);
  usePostRemoval(setShares);
  usePostRemoval(setLikes);
  const wanted = params.get("tab");
  const [tab, setTab] = useState(TABS.some((t) => t.id === wanted && (!t.own || isOwner)) ? wanted : "posts");
  const [showMoments, setShowMoments] = useState(false); // dans Médias : mes moments du jour

  const [menu, setMenu] = useState(null); // { post, archived }
  const [overlay, setOverlay] = useState(null); // publication ouverte depuis la grille
  const [share, setShare] = useState(null);
  const [week, setWeek] = useState(false);
  const [bigPhoto, setBigPhoto] = useState(false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [version, setVersion] = useState(0); // recharge l'onglet Gardés
  const fileRef = useRef(null);
  const tabsRef = useRef(null);
  const [crop, setCrop] = useState(null);
  const [cropper, setCropper] = useState(null);
  const [photoSaving, setPhotoSaving] = useState(false);

  /* ---------- Chargement ---------- */
  const load = useCallback(() => {
    setFailed(false);
    fetch(`${apiUrl}/api/users/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then(setPerson)
      .catch(() => setFailed(true));
    plus(`/user/${id}/summary`).then(setSummary).catch(() => undefined);
    plus(`/user/${id}/posts`).then(setPosts).catch(() => setPosts((p) => p || []));
    fetch(`${apiUrl}/api/moments/user/${id}`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : null)).then(setMoments).catch(() => undefined);
    if (!isOwner && currentUser?.id) {
      fetch(`${apiUrl}/api/users/${id}/is-following?followerId=${currentUser.id}`)
        .then((r) => r.json()).then((d) => setFollowing(Boolean(d.isFollowing))).catch(() => undefined);
    }
  }, [id, isOwner, currentUser?.id]);
  useEffect(load, [load]);

  useEffect(() => {
    if (tab === "shares" && !shares) plus(`/user/${id}/shares`).then(setShares).catch(() => setShares([]));
    if (tab === "likes" && isOwner) plus("/me/likes").then(setLikes).catch(() => setLikes((l) => l || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, id, isOwner]);

  const pickTab = (next) => {
    setTab(next);
    // garde les onglets en haut si on avait déjà défilé
    const el = tabsRef.current;
    if (el && el.getBoundingClientRect().top <= 1) window.scrollTo({ top: el.offsetTop });
  };

  const gridPosts = useMemo(() => posts || [], [posts]);

  /* ---------- Actions ---------- */
  const onChange = ({ type, id: postId, on }) => {
    setVersion((v) => v + 1);
    if (type === "archive") {
      if (on) setPosts((list) => (list || []).filter((p) => p.id !== postId));
      else plus(`/user/${id}/posts`).then(setPosts).catch(() => undefined);
      plus(`/user/${id}/summary`).then(setSummary).catch(() => undefined);
      return;
    }
    if (type === "download") setPosts((list) => (list || []).map((p) => (p.id === postId ? { ...p, allowDownload: on } : p)));
    if (type === "pin") plus(`/user/${id}/posts`).then(setPosts).catch(() => undefined);
  };

  const toggleFollow = async () => {
    if (followBusy) return;
    const next = !following;
    setFollowBusy(true);
    setFollowing(next);
    setSummary((s) => s && { ...s, followers: Math.max(0, s.followers + (next ? 1 : -1)) });
    try {
      const r = await fetch(`${apiUrl}/api/users/${next ? "follow" : "unfollow"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ followerId: currentUser.id, followingId: Number(id) }),
      });
      if (!r.ok) throw new Error();
    } catch {
      setFollowing(!next);
      setSummary((s) => s && { ...s, followers: Math.max(0, s.followers + (next ? -1 : 1)) });
      showToast("Action impossible pour le moment.", "error");
    } finally {
      setFollowBusy(false);
    }
  };

  const openChat = async () => {
    try {
      const r = await fetch(`${apiUrl}/api/conversations/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ sender_id: currentUser.id, receiver_id: Number(id) }),
      });
      const convo = await r.json();
      if (!r.ok || !convo?.id) throw new Error();
      navigate(`/chat/${convo.id}`);
    } catch {
      showToast("Impossible d’ouvrir la discussion.", "error");
    }
  };

  /* ---------- Photo de profil ---------- */
  const hasPhoto = !isDefaultAvatar(person?.profilePicture);
  const seePhoto = () => {
    if (!hasPhoto) showToast("Pas encore de photo de profil.", "info");
    else setBigPhoto(true);
  };

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) { showToast("Choisis une image (JPG, PNG, WEBP…).", "error"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const probe = new Image();
      probe.onload = () => setCrop(reader.result);
      probe.onerror = () => showToast("Ce format d’image n’est pas lisible ici. Choisis une photo JPG ou PNG.", "error");
      probe.src = reader.result;
    };
    reader.onerror = () => showToast("Impossible de lire cette image.", "error");
    reader.readAsDataURL(file);
  };

  const savePhoto = () => {
    if (!cropper || photoSaving) return;
    const canvas = cropper.getCroppedCanvas({ width: 640, height: 640, fillColor: "#fff", imageSmoothingEnabled: true, imageSmoothingQuality: "high" });
    if (!canvas) { showToast("Impossible de préparer l’image. Essaie une autre photo.", "error"); return; }
    setPhotoSaving(true);
    canvas.toBlob(async (blob) => {
      try {
        if (!blob) throw new Error("image illisible");
        const form = new FormData();
        form.append("profilePicture", blob, "profile-picture.jpg");
        const r = await fetch(`${apiUrl}/api/users/${id}/profile-picture`, { method: "PUT", headers: auth(), body: form });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.message || `erreur ${r.status}`);
        updateSavedUser({ profilePicture: data.profilePicture });
        setPerson((p) => p && { ...p, profilePicture: data.profilePicture });
        setCrop(null);
        setCropper(null);
        showToast("Photo de profil enregistrée", "success");
      } catch (error) {
        showToast(`Impossible d’enregistrer la photo : ${error.message}`, "error");
      } finally {
        setPhotoSaving(false);
      }
    }, "image/jpeg", 0.9);
  };

  /* ---------- Affichage ---------- */
  const back = () => (Number(window.history.state?.idx) > 0 ? navigate(-1) : navigate("/autour"));

  if (!person) {
    return (
      <main className="p2">
        <div className="p2-bar"><button type="button" className="p2-round" onClick={back} aria-label="Retour"><FiArrowLeft /></button></div>
        {failed ? (
          <div className="p2-empty"><b>Ce profil ne s’affiche pas</b><p>Vérifie ta connexion.</p><button type="button" onClick={load}>Réessayer</button></div>
        ) : (
          <div className="p2-id"><span className="p2-face onvm-skeleton" /><div style={{ flex: 1 }}><span className="onvm-skeleton" style={{ display: "block", height: 26, width: "60%" }} /></div></div>
        )}
        <BottomNav />
      </main>
    );
  }

  const name = person.username || "Membre ONVM";
  const seen = isOwner ? "" : lastSeen(presence);
  const mutual = summary?.mutual;
  const list = (items, empty) => {
    if (!items) return <div className="p2-loading"><span className="onvm-skeleton" /><span className="onvm-skeleton" /></div>;
    if (!items.length) return <div className="p2-empty">{empty}</div>;
    return items.map((post) => (
      <PostCard
        key={post.id}
        post={post}
        onShare={setShare}
        onMenu={isOwner && Number(post.userId) === Number(id) ? () => setMenu({ post: gridPosts.find((p) => p.id === post.id) || post }) : undefined}
      />
    ));
  };

  return (
    <main className="p2">
      <div className="p2-bar">
        {!isOwner && <button type="button" className="p2-round" onClick={back} aria-label="Retour"><FiArrowLeft /></button>}
        <span />
        <button type="button" className="p2-round" onClick={() => setShare({ profile: true })} aria-label={isOwner ? "Mon QR code et mon lien" : "Partager ce profil"}>
          {isOwner ? <BsQrCode /> : <FiShare2 />}
        </button>
        {isOwner && <button type="button" className="p2-round" onClick={() => navigate("/settings")} aria-label="Paramètres du compte"><FiSettings /></button>}
      </div>

      <section className="p2-id">
        <button type="button" className="p2-face" onClick={() => (isOwner ? setPhotoMenu(true) : seePhoto())} aria-label={isOwner ? "Gérer ma photo de profil" : "Voir la photo de profil"}>
          <img src={photoUrl(person.profilePicture)} alt="" data-avatar="true" />
          {isOwner && <i><FiCamera /></i>}
          {!isOwner && presence.online && <i className="is-online" />}
        </button>
        <div>
          <h1>{name}<VerifiedBadge userId={person.id} size={20} /></h1>
          <p>
            {person.commune && <button type="button" onClick={() => navigate("/pres-de-moi")}>📍 {person.commune}</button>}
            {seen && <span>{seen}</span>}
            {moments?.total > 0 && (
              isOwner
                ? <button type="button" onClick={() => { setShowMoments(true); pickTab("media"); }}>{moments.total} {plural(moments.total, "moment")} du jour</button>
                : <span>{moments.total} {plural(moments.total, "moment")} du jour</span>
            )}
            {moments?.streak > 0 && <span className="is-streak"><FiZap /> {moments.streak} j</span>}
          </p>
        </div>
      </section>

      {(person.bio || isOwner) && (
        <div className="p2-bio">
          {person.bio ? <BioText value={person.bio} /> : <button type="button" onClick={() => navigate(`/edit-bio/${id}`)}>Ajoute quelques mots sur toi</button>}
        </div>
      )}

      <p className="p2-nums">
        <span><b>{fr(summary?.followers)}</b> {plural(summary?.followers, "abonné")}</span>
        <span><b>{fr(summary?.following)}</b> {plural(summary?.following, "abonnement")}</span>
        <span><b>{fr(summary?.likes)}</b> j’aime</span>
      </p>

      {mutual?.total > 0 && (
        <div className="p2-mutual">
          <span>{mutual.people.map((m) => <img key={m.id} src={photoUrl(m.profilePicture)} alt="" data-avatar="true" />)}</span>
          <p>
            Suivi par {mutual.people.slice(0, 2).map((m) => m.username).join(mutual.total > 2 ? ", " : " et ")}
            {mutual.total > 2 && ` et ${mutual.total - 2} ${mutual.total - 2 > 1 ? "autres" : "autre"} que tu suis`}
          </p>
        </div>
      )}

      <div className="p2-acts">
        {isOwner ? (
          <>
            <button type="button" onClick={() => navigate(`/edit-bio/${id}`)}>Modifier le profil</button>
            <button type="button" onClick={() => setWeek(true)}><FiBarChart2 /> Ma semaine</button>
          </>
        ) : (
          <>
            <button type="button" className={following ? "" : "is-main"} onClick={toggleFollow} disabled={followBusy}>{following ? "Abonné" : "Suivre"}</button>
            <button type="button" onClick={openChat}><FiMessageCircle /> Message</button>
          </>
        )}
      </div>

      <ProfileHighlights user={person} isOwner={isOwner} currentUser={currentUser} />

      <nav className="p2-tabs" ref={tabsRef} aria-label="Contenu du profil">
        {TABS.filter((t) => !t.own || isOwner).map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? "is-on" : ""} aria-pressed={tab === t.id} onClick={() => pickTab(t.id)}>
            <t.icon />{t.label}
          </button>
        ))}
      </nav>

      <div className="p2-body">
        {tab === "posts" && list(posts, isOwner
          ? <><b>Ta première publication commence ici</b><button type="button" onClick={() => navigate("/create-publication")}>Publier</button></>
          : <b>Aucune publication pour le moment.</b>)}

        {tab === "media" && (
          <>
            {isOwner && moments?.recent?.length > 0 && (
              <div className="p2-chips">
                <button type="button" className={showMoments ? "" : "is-on"} onClick={() => setShowMoments(false)}>Publications</button>
                <button type="button" className={showMoments ? "is-on" : ""} onClick={() => setShowMoments(true)}>Moments du jour</button>
              </div>
            )}
            {isOwner && showMoments && moments?.recent?.length > 0 ? (
              <div className="p2-grid">
                {moments.recent.map((m) => (
                  <figure key={m.id} className="p2-tile">
                    <img src={m.mediaUrl} alt={m.prompt} loading="lazy" />
                    <em>{new Date(`${m.day}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</em>
                  </figure>
                ))}
              </div>
            ) : !posts ? (
              <div className="p2-loading"><span className="onvm-skeleton" /></div>
            ) : gridPosts.length ? (
              <>
                <div className="p2-grid">
                  {gridPosts.map((post) => (
                    <Tile key={post.id} post={post} onOpen={(p) => setOverlay(p.id)} onHold={isOwner ? (p) => setMenu({ post: p }) : undefined} />
                  ))}
                </div>
                {isOwner && <p className="p2-note">Appuie longtemps sur une publication pour l’épingler, l’archiver ou voir ses vues.</p>}
              </>
            ) : <div className="p2-empty"><b>Aucune publication pour le moment.</b></div>}
          </>
        )}

        {tab === "shares" && list(shares, <><b>{isOwner ? "Tu n’as rien repartagé" : "Aucun partage pour le moment"}</b>{isOwner && <p>Les publications que tu repartages apparaissent ici.</p>}</>)}

        {tab === "saved" && isOwner && (
          <SavedTab user={currentUser} onShare={setShare} version={version} onArchiveMenu={(post) => setMenu({ post, archived: true })} />
        )}

        {tab === "likes" && isOwner && (
          <>
            <p className="p2-priv"><FiLock /> Visible seulement par toi</p>
            {list(likes, <><b>Rien ici pour l’instant</b><p>Touche ♡ sous une publication pour la retrouver ici.</p></>)}
          </>
        )}
      </div>

      {/* Fenêtres */}
      {overlay && (
        <PostsOverlay
          title={name}
          posts={gridPosts}
          startId={overlay}
          empty="Aucune publication pour le moment."
          onShare={setShare}
          onMenu={isOwner ? (post) => setMenu({ post }) : undefined}
          onClose={() => setOverlay(null)}
        />
      )}
      {menu && (
        <PostMenu
          post={menu.post}
          archived={menu.archived}
          userId={currentUser?.id}
          onChange={onChange}
          onShare={setShare}
          onClose={() => { setMenu(null); if (menu.archived) setVersion((v) => v + 1); }}
        />
      )}
      {week && <MyWeek onClose={() => setWeek(false)} />}
      {bigPhoto && <PhotoViewer src={photoUrl(person.profilePicture)} title={name} onClose={() => setBigPhoto(false)} />}
      {photoMenu && (
        <Sheet title="Ma photo de profil" onClose={() => setPhotoMenu(false)}>
          <Row icon={<FiImage />} onClick={() => { setPhotoMenu(false); seePhoto(); }}>Voir la photo</Row>
          <Row icon={<FiCamera />} onClick={() => { setPhotoMenu(false); fileRef.current?.click(); }}>Changer la photo</Row>
        </Sheet>
      )}
      <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,image/*" onChange={pickPhoto} />
      {crop && (
        <Sheet title="Ajuster la photo" onClose={() => { if (!photoSaving) { setCrop(null); setCropper(null); } }}>
          <Cropper
            style={{ height: 320, width: "100%" }}
            src={crop}
            aspectRatio={1}
            initialAspectRatio={1}
            viewMode={1}
            guides={false}
            minCropBoxHeight={40}
            minCropBoxWidth={40}
            background={false}
            responsive
            autoCropArea={1}
            checkOrientation={false}
            onInitialized={setCropper}
          />
          <button type="button" className="p2-main" onClick={savePhoto} disabled={photoSaving}>{photoSaving ? "Enregistrement…" : "Enregistrer la photo"}</button>
        </Sheet>
      )}
      {share && (
        <ShareSheet
          type={share.profile ? "u" : "p"}
          id={share.profile ? person.id : share.id}
          title={share.profile ? `${name} sur ONVM` : `Publication de ${share.username || name}`}
          text={share.profile ? (isOwner ? "Retrouve-moi sur ONVM 👇" : `Suis ${name} sur ONVM`) : "Regarde cette publication sur ONVM"}
          name={share.profile ? name : ""}
          showQr={Boolean(share.profile)}
          currentUser={currentUser}
          onClose={() => setShare(null)}
        />
      )}

      <BottomNav />
    </main>
  );
}
