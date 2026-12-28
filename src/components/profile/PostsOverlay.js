import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft } from "react-icons/fi";
import { useBackClose } from "../../utils/backButton";
import PostCard from "../discover/PostCard";
import "./Profile2.css";

// Liste de publications en plein écran (depuis une grille, une collection, les archives)
export default function PostsOverlay({ title, posts, startId, empty, right, onMenu, onShare, onClose }) {
  useBackClose(() => onClose?.());
  const listRef = useRef(null);
  const placed = useRef(false);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    if (placed.current || !startId || !posts?.length) return;
    placed.current = true;
    listRef.current?.querySelector(`[data-post="${startId}"]`)?.scrollIntoView({ block: "start" });
  }, [posts, startId]);

  return createPortal(
    <div className="p2-over" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <button type="button" className="p2-round" onClick={onClose} aria-label="Retour"><FiArrowLeft /></button>
        <b>{title}</b>
        {right}
      </header>
      <div className="p2-over__list" ref={listRef}>
        {!posts && <p className="p2-note">Chargement…</p>}
        {posts?.length === 0 && <p className="p2-note">{empty}</p>}
        {(posts || []).map((post) => (
          <div key={post.id} data-post={post.id}>
            <PostCard post={post} onShare={onShare} onMenu={onMenu ? () => onMenu(post) : undefined} />
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
}
