import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiBookmark } from "react-icons/fi";
import PostCard from "./discover/PostCard";
import BottomNav from "./BottomNav";
import "./discover/Discover.css";

// Page « Enregistrés » : les publications que tu as gardées
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export default function SavedPosts({ user }) {
  const navigate = useNavigate();
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.id) return;
    const token = localStorage.getItem("token");
    fetch(`${API}/api/publications/saved?userId=${user.id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((data) => setPosts(Array.isArray(data) ? data : []))
      .catch(() => setError("Impossible de charger tes enregistrements."));
  }, [user?.id]);

  return (
    <main className="onvm-saved">
      <header className="onvm-saved__top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">
          <FiArrowLeft />
        </button>
        <h1>Enregistrés</h1>
      </header>

      {error && <p className="onvm-saved__empty">{error}</p>}
      {!error && posts === null && <p className="onvm-saved__empty">Chargement…</p>}
      {posts && posts.length === 0 && (
        <div className="onvm-saved__empty">
          <span>
            <FiBookmark />
          </span>
          <b>Rien d’enregistré pour l’instant</b>
          <p>Touche 🔖 sous une publication ou une vidéo pour la retrouver ici.</p>
        </div>
      )}
      <div className="onvm-saved__list">
        {(posts || []).map((post) => (
          <PostCard key={post.id} post={{ ...post, savedByMe: true }} />
        ))}
      </div>
      <BottomNav />
    </main>
  );
}
