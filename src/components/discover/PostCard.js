import { DEFAULT_AVATAR, isDefaultAvatar } from "../../utils/avatarFallback";
import React, { useEffect, useState } from "react";
import CommentsSection from "../CommentsSection";
import { showToast } from "../../utils/toast";
import { useNavigate } from "react-router-dom";
import { FiHeart, FiMessageCircle, FiShare2, FiBookmark, FiMoreHorizontal, FiEye } from "react-icons/fi";
import { BsPinAngleFill } from "react-icons/bs";
import RichText from "./RichText";
import DeletePost from "../DeletePost";
import useLeaving from "../../utils/useLeaving";
import { readUser } from "../../utils/currentUser";
import "./Discover.css";
import Translatable from "../Translatable";
import PostMedia from "./PostMedia";
import PhotoPiece, { PieceIntro } from "../PhotoPiece";
import { uploadChatFile } from "../../utils/chatUpload";
import { fastImage } from "../../utils/fastMedia";
import SaveSheet from "../profile/SaveSheet";
import { watchPost } from "../../utils/profilePlus";
import VerifiedBadge from "../VerifiedBadge";

// Heure relative façon Threads : « 13 min », « 7 h », « 2 j »
function timeAgo(value) {
  const t = new Date(value).getTime();
  if (!t) return "";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "à l’instant";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} j`;
  return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export function mediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}


// Carte de publication simple (pages hashtag, Près de moi…)
export default function PostCard({ post, onShare, onMenu }) {
  const navigate = useNavigate();
  const me = readUser();
  const mine = me?.id && Number(me.id) === Number(post.userId);
  const leave = useLeaving();
  const [liked, setLiked] = useState(Boolean(post.userHasLiked));
  const [likes, setLikes] = useState(Number(post.likeCount) || 0);
  const [comments, setComments] = useState(post.comments || []);
  const [showComments, setShowComments] = useState(false);
  const [piece, setPiece] = useState(null); // ✂️ morceau de photo en cours
  const [prefill, setPrefill] = useState(null);
  const [intro, setIntro] = useState(null);
  const [pop, setPop] = useState(false);
  const [saved, setSaved] = useState(Boolean(post.savedByMe));
  const [ranging, setRanging] = useState(false); // choix de la collection
  const [canDownload, setCanDownload] = useState(post.allowDownload !== false);
  useEffect(() => setCanDownload(post.allowDownload !== false), [post.allowDownload]);
  const cardRef = leave.ref;
  useEffect(() => { if (!mine) watchPost(cardRef.current, post.id); }, [cardRef, mine, post.id]);
  const hasMedia = Array.isArray(post.media) && post.media.some((m) => m && (m.url || m.locked) && !/audio/i.test(m.kind || ""));

  // Le créateur autorise ou bloque le téléchargement (bouton glissant)
  const toggleDownload = async () => {
    const next = !canDownload;
    setCanDownload(next);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${apiUrl}/api/premium/publication/${post.id}/download`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ allow: next }),
      });
      if (!res.ok) throw new Error();
      showToast(next ? "Téléchargement autorisé ⬇️" : "Téléchargement bloqué 🔒", "success");
    } catch {
      setCanDownload(!next);
      showToast("Modification impossible.", "error");
    }
  };

  // Enregistrer la publication (page « Enregistrés »)
  const toggleSave = async (remove = false) => {
    if (!me?.id) return showToast("Connecte-toi pour enregistrer.", "error");
    if (saved && remove !== true) return setRanging(true);
    const next = !saved;
    setSaved(next);
    try {
      const token = localStorage.getItem("token");
      const r = await fetch(`${apiUrl}/api/publications/${post.id}/save`, {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ userId: me.id }),
      });
      if (!r.ok) throw new Error();
      if (next) setRanging(true);
      else showToast("Retirée de tes enregistrements", "success");
    } catch {
      setSaved(!next);
      showToast("Action impossible pour le moment.", "error");
    }
  };

  const toggleLike = async () => {
    if (!me?.id) {
      showToast("Connecte-toi pour aimer une publication.", "error");
      return;
    }
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    if (next) {
      setPop(true);
      setTimeout(() => setPop(false), 400);
    }
    try {
      const token = localStorage.getItem("token");
      const r = await fetch(`${apiUrl}/api/publications/${post.id}/like${next ? "" : `?userId=${me.id}`}`, {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ userId: me.id }),
      });
      // « déjà liké » : on garde l'état aimé
      if (!r.ok && !(next && r.status === 400)) throw new Error();
    } catch {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      showToast("Action impossible pour le moment.", "error");
    }
  };

  return (
    <article ref={leave.ref} className={`onvm-tagpost ${leave.className}`}>
      {post.pinned && <p className="onvm-tagpost__pin"><BsPinAngleFill /> Épinglé</p>}
      <div className="onvm-tagpost__head">
      <button
        type="button"
        className="onvm-tagpost__author"
        onClick={() => navigate(`/profile/${post.userId}`)}
      >
        <img src={isDefaultAvatar(post.profilePicture) ? DEFAULT_AVATAR : mediaUrl(post.profilePicture)} alt="" data-avatar="true" />
        <span>
          <strong>{post.username || "Membre ONVM"}<VerifiedBadge userId={post.userId} /></strong>
          <small>{timeAgo(post.created_at)}</small>
        </span>
      </button>
      {mine && onMenu && (
        <button type="button" className="onvm-tagpost__menu" onClick={onMenu} aria-label="Options de la publication"><FiMoreHorizontal /></button>
      )}
      {mine && !onMenu && hasMedia && (
        <button
          type="button"
          role="switch"
          aria-checked={canDownload}
          className={`onvm-dlswitch ${canDownload ? "is-on" : ""}`}
          onClick={toggleDownload}
          title={canDownload ? "Téléchargement autorisé" : "Téléchargement bloqué"}
        >
          <span>{canDownload ? "⬇️" : "🔒"}</span>
          <i><b /></i>
        </button>
      )}
      {mine && !onMenu && <DeletePost postId={post.id} userId={me.id} onLeaving={leave.onLeaving} />}
      </div>

      {post.content && (
        <Translatable text={post.content} className="onvm-tagpost__text">
          <RichText as="p" className="onvm-tagpost__text" text={post.content} />
        </Translatable>
      )}

      <PostMedia
        media={post.media}
        publicationId={post.id}
        allowDownload={mine || canDownload}
        author={{ name: post.username || "Membre ONVM", avatar: isDefaultAvatar(post.profilePicture) ? DEFAULT_AVATAR : mediaUrl(post.profilePicture), text: post.content }}
        liked={liked}
        likes={likes}
        comments={comments.length}
        onLike={toggleLike}
        onComments={() => setShowComments(true)}
        onPiece={me?.id ? (p) => setPiece(p) : undefined}
        onFirstImage={me?.id ? (url) => setIntro(url) : undefined}
      />

      {piece && (
        <PhotoPiece
          src={fastImage(mediaUrl(piece.url), 1600)}
          point={piece.point}
          index={piece.index}
          onClose={() => setPiece(null)}
          onDone={async (out) => {
            const source = post.username || "ce membre";
            if (out.kind === "sticker") {
              try {
                const file = new File([out.blob], `morceau-${Date.now()}.png`, { type: "image/png" });
                const up = await uploadChatFile(file);
                const url = `${up.media_url}${up.media_url.includes("?") ? "&" : "?"}sticker=1`;
                setPrefill({ gif: { id: url, url, preview: url, sticker: true }, piece: out.piece, source });
              } catch {
                showToast("Envoi du sticker impossible, réessaie.", "error");
                return;
              }
            } else {
              setPrefill({ file: new File([out.blob], `morceau-${Date.now()}.jpg`, { type: "image/jpeg" }), piece: out.piece, source });
            }
            setPiece(null);
            setShowComments(true);
          }}
        />
      )}
      {intro && <PieceIntro src={intro} onClose={() => setIntro(null)} />}

      <footer>
        <button
          type="button"
          className={`onvm-tagpost__like ${liked ? "is-on" : ""} ${pop ? "is-pop" : ""}`}
          onClick={toggleLike}
          aria-pressed={liked}
          aria-label={liked ? "Je n’aime plus" : "J’aime"}
        >
          <FiHeart /> {likes}
        </button>
        <button
          type="button"
          className={`onvm-tagpost__comment ${showComments ? "is-on cx-bounce" : ""}`}
          onClick={() => setShowComments((v) => !v)}
          aria-label="Afficher les commentaires"
        >
          <FiMessageCircle /> {comments.length}
        </button>
        <button
          type="button"
          className={`onvm-tagpost__save ${saved ? "is-on" : ""}`}
          onClick={toggleSave}
          aria-pressed={saved}
          aria-label={saved ? "Ranger ou retirer des enregistrements" : "Enregistrer"}
        >
          <FiBookmark />
        </button>
        {typeof post.views === "number" && <span className="onvm-tagpost__views"><FiEye /> {post.views}</span>}
        {onShare && (
          <button type="button" onClick={() => onShare(post)} aria-label="Partager">
            <FiShare2 />{typeof post.views === "number" ? null : " Partager"}
          </button>
        )}
      </footer>

      {ranging && <SaveSheet postId={post.id} onRemove={() => toggleSave(true)} onClose={() => setRanging(false)} />}

      {showComments && (
        <CommentsSection
          publication={{ ...post, comments }}
          user={me}
          prefill={prefill}
          onClose={() => { setShowComments(false); setPrefill(null); }}
          onUpdated={(list) => setComments(list || [])}
        />
      )}
    </article>
  );
}
