import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FiUsers, FiArrowRight } from "react-icons/fi";
import ProfileAvatar from "../ProfileAvatar";
import { AFTER_LOGIN_KEY } from "../SharedLink";
import "./ChatPlus.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

// Page ouverte par un lien d'invitation : https://.../c/<code>
export default function JoinCircle({ user }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [circle, setCircle] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    fetch(`${API}/api/groups/join/${encodeURIComponent(code)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error(data?.error || "Lien introuvable.");
        setCircle(data);
      })
      .catch((e) => setError(e.message));
  }, [code, user?.id]);

  const join = async () => {
    if (!user) {
      try {
        sessionStorage.setItem(AFTER_LOGIN_KEY, `/c/${code}`);
        localStorage.setItem(AFTER_LOGIN_KEY, `/c/${code}`);
      } catch {
        // ignore
      }
      navigate("/auth");
      return;
    }
    if (circle?.isMember) {
      navigate(`/chat/group/${circle.id}`);
      return;
    }
    if (circle?.requested) return;
    setBusy(true);
    try {
      const token = localStorage.getItem("token");
      const r = await fetch(`${API}/api/groups/join/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Impossible de rejoindre.");
      if (data.requested) {
        // 🔒 Cercle privé : la demande part aux admins
        setCircle((c) => ({ ...c, requested: true }));
        return;
      }
      navigate(`/chat/group/${data.groupId}`, { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="onvm-join">
      <div className="onvm-join__card">
        <span className="onvm-join__brand">ONVM · Cercle</span>
        {error && !circle ? (
          <>
            <h1>Lien invalide</h1>
            <p>{error}</p>
            <button type="button" className="onvm-btn-primary" onClick={() => navigate("/")}>
              Découvrir ONVM
            </button>
          </>
        ) : !circle ? (
          <p className="onvm-join__loading">Chargement de l’invitation…</p>
        ) : (
          <>
            <div className="onvm-join__photo">
              {circle.profile_photo ? (
                <img src={circle.profile_photo} alt="" data-avatar="true" />
              ) : (
                <span>{(circle.name || "C").slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <small className="onvm-join__invited">{circle.isPrivate ? "🔒 Cercle privé" : "Tu es invité(e) à rejoindre"}</small>
            <h1>{circle.name}</h1>
            {circle.description && <p>{circle.description}</p>}
            {circle.isPrivate && !circle.isMember && (
              <p className="onvm-join__private">
                {circle.requested
                  ? "✅ Ta demande est envoyée. Un admin doit l’accepter, tu seras prévenu(e)."
                  : "Les membres et les messages restent cachés. Un admin doit accepter ta demande."}
              </p>
            )}
            <div className="onvm-join__members">
              <span className="onvm-join__faces">
                {circle.members.map((m) => (
                  <ProfileAvatar key={m.id} src={m.profilePicture} name={m.username} size={32} />
                ))}
              </span>
              <span>
                <FiUsers /> {circle.membersCount} membre{circle.membersCount > 1 ? "s" : ""}
              </span>
            </div>
            {error && <p className="onvm-join__error">{error}</p>}
            <button type="button" className="onvm-btn-primary onvm-join__cta" onClick={join} disabled={busy}>
              {busy
                ? "Un instant…"
                : !user
                  ? "Se connecter pour rejoindre"
                  : circle.isMember
                    ? "Ouvrir le cercle"
                    : circle.requested
                      ? "Demande envoyée"
                      : circle.isPrivate
                        ? "Demander à rejoindre"
                        : "Rejoindre le cercle"}
              <FiArrowRight />
            </button>
          </>
        )}
      </div>
    </main>
  );
}
