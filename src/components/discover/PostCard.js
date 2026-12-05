import React from "react";
import { useNavigate } from "react-router-dom";
import { FiHeart, FiMessageCircle, FiShare2 } from "react-icons/fi";
import RichText from "./RichText";
import DeletePost from "../DeletePost";
import useLeaving from "../../utils/useLeaving";
import { readUser } from "../../utils/currentUser";
import "./Discover.css";
import Translatable from "../Translatable";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export function mediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

function isVideo(item) {
  return /video/i.test(item.kind || item.type || "") || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(item.url || "");
}

// Carte de publication simple (pages hashtag, Près de moi…)
export default function PostCard({ post, onShare }) {
  const navigate = useNavigate();
  const me = readUser();
  const mine = me?.id && Number(me.id) === Number(post.userId);
  const leave = useLeaving();
  return (
    <article ref={leave.ref} className={`onvm-tagpost ${leave.className}`}>
      <div className="onvm-tagpost__head">
      <button
        type="button"
        className="onvm-tagpost__author"
        onClick={() => navigate(`/profile/${post.userId}`)}
      >
        <img src={mediaUrl(post.profilePicture) || "/default-profile.svg"} alt="" data-avatar="true" />
        <span>
          <strong>{post.username || "Membre ONVM"}</strong>
          <small>
            {new Date(post.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
          </small>
        </span>
      </button>
      {mine && <DeletePost postId={post.id} userId={me.id} onLeaving={leave.onLeaving} />}
      </div>

      {post.content && (
        <Translatable text={post.content} className="onvm-tagpost__text">
          <RichText as="p" className="onvm-tagpost__text" text={post.content} />
        </Translatable>
      )}

      {(post.media || []).slice(0, 1).map((item, index) =>
        isVideo(item) ? (
          <video key={index} src={mediaUrl(item.url)} controls playsInline preload="metadata" />
        ) : (
          <img key={index} src={mediaUrl(item.url)} alt="" loading="lazy" />
        )
      )}

      <footer>
        <span><FiHeart /> {post.likeCount || 0}</span>
        <span><FiMessageCircle /> {(post.comments || []).length}</span>
        {onShare && (
          <button type="button" onClick={() => onShare(post)}>
            <FiShare2 /> Partager
          </button>
        )}
      </footer>
    </article>
  );
}
