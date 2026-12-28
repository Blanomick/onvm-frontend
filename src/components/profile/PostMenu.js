import React, { useState } from "react";
import { FiArchive, FiBarChart2, FiDownload, FiShare2, FiTrash2 } from "react-icons/fi";
import { BsPinAngle } from "react-icons/bs";
import Sheet, { Row } from "./Sheet";
import DeletePost from "../DeletePost";
import { plus } from "../../utils/profilePlus";
import { showToast } from "../../utils/toast";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

// Menu d'une de mes publications (« … » ou appui long dans la grille)
export default function PostMenu({ post, archived, userId, onChange, onShare, onClose }) {
  const [view, setView] = useState("menu"); // menu | stats | delete
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(false);
  const canDownload = post.allowDownload !== false;
  const hasMedia = (post.media || []).some((m) => m?.url && !/audio/i.test(m.kind || ""));

  const act = async (work, message) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      showToast(message, "success");
      onClose?.();
    } catch (e) {
      showToast(e.message, "error");
      setBusy(false);
    }
  };

  const openStats = () => {
    setView("stats");
    plus(`/posts/${post.id}/stats`).then(setStats).catch((e) => { showToast(e.message, "error"); setView("menu"); });
  };

  if (view === "delete") return <DeletePost direct postId={post.id} userId={userId} onClose={onClose} />;

  if (view === "stats") {
    const rows = stats && [
      ["Vues", stats.views], ["Personnes touchées", stats.people], ["J’aime", stats.likes],
      ["Commentaires", stats.comments], ["Gardée par", stats.saves], ["Repartagée", stats.shares],
    ];
    return (
      <Sheet title="Statistiques" onClose={onClose}>
        {!rows && <p className="p2-note">Chargement…</p>}
        {rows && <dl className="p2-stats">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString("fr-FR")}</dd></div>)}</dl>}
        <p className="p2-note">Les vues sont comptées depuis la mise à jour du 28 décembre 2026.</p>
      </Sheet>
    );
  }

  return (
    <Sheet label="Ma publication" onClose={onClose}>
      {!archived && (
        <Row
          icon={<BsPinAngle />}
          note={post.pinned ? "Elle reprendra sa place normale" : "3 publications au maximum"}
          disabled={busy}
          onClick={() => act(async () => {
            await plus(`/posts/${post.id}/pin`, "PUT", { on: !post.pinned });
            onChange?.({ type: "pin", id: post.id, on: !post.pinned });
          }, post.pinned ? "Publication détachée" : "Publication épinglée 📌")}
        >
          {post.pinned ? "Ne plus épingler" : "Épingler en haut du profil"}
        </Row>
      )}
      <Row icon={<FiBarChart2 />} note="Vues, j’aime, personnes touchées" onClick={openStats}>Voir les statistiques</Row>
      {!archived && onShare && <Row icon={<FiShare2 />} note="Statut WhatsApp, lien, amis" onClick={() => { onClose?.(); onShare(post); }}>Partager</Row>}
      {hasMedia && (
        <Row
          icon={<FiDownload />}
          note={canDownload ? "Les autres peuvent l’enregistrer et la mettre en statut" : "Personne d’autre ne peut l’enregistrer"}
          disabled={busy}
          onClick={() => act(async () => {
            const token = localStorage.getItem("token");
            const r = await fetch(`${API}/api/premium/publication/${post.id}/download`, {
              method: "PUT",
              headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
              body: JSON.stringify({ allow: !canDownload }),
            });
            if (!r.ok) throw new Error("Modification impossible.");
            onChange?.({ type: "download", id: post.id, on: !canDownload });
          }, canDownload ? "Téléchargement bloqué 🔒" : "Téléchargement autorisé ⬇️")}
        >
          {canDownload ? "Bloquer le téléchargement" : "Autoriser le téléchargement"}
        </Row>
      )}
      <Row
        icon={<FiArchive />}
        note={archived ? "Elle redevient visible par tous" : "Cachée aux autres, gardée pour toi"}
        disabled={busy}
        onClick={() => act(async () => {
          await plus(`/posts/${post.id}/archive`, "PUT", { on: !archived });
          onChange?.({ type: "archive", id: post.id, on: !archived });
        }, archived ? "Publication remise sur ton profil" : "Publication archivée")}
      >
        {archived ? "Remettre sur mon profil" : "Archiver"}
      </Row>
      <Row icon={<FiTrash2 />} danger note="On te demande confirmation" onClick={() => setView("delete")}>Supprimer</Row>
    </Sheet>
  );
}
