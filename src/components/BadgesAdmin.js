import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiSearch } from "react-icons/fi";
import ProfileAvatar from "./ProfileAvatar";
import { BadgeIcon, forgetBadge } from "./VerifiedBadge";
import { showToast } from "../utils/toast";

// Administration ONVM : donner le badge jaune ou noir
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export default function BadgesAdmin() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      fetch(`${API}/api/badges/admin/users?q=${encodeURIComponent(q)}`, { headers: auth() })
        .then(async (r) => {
          const body = await r.json().catch(() => null);
          if (!r.ok) throw new Error(body?.error || "Accès refusé.");
          return body;
        })
        .then((body) => {
          setData(body);
          setError("");
        })
        .catch((e) => setError(e.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const give = async (user, badge) => {
    try {
      const r = await fetch(`${API}/api/badges/admin/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...auth() },
        body: JSON.stringify({ badge }),
      });
      if (!r.ok) throw new Error();
      forgetBadge(user.id);
      setData((d) => ({ ...d, users: d.users.map((u) => (u.id === user.id ? { ...u, badge } : u)) }));
      showToast(badge ? `Badge ${badge === "gold" ? "jaune" : "noir"} donné à ${user.username}` : `Badge retiré à ${user.username}`, "success");
    } catch {
      showToast("Action impossible.", "error");
    }
  };

  const shown = (u) => (u.badge === "gold" || u.badge === "black" ? u.badge : u.followers >= (data?.blueMin || 1000) ? "blue" : null);

  return (
    <main className="onvm-badmin">
      <header>
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour">
          <FiArrowLeft />
        </button>
        <h1>Badges</h1>
      </header>
      <p className="onvm-badmin__info">
        <BadgeIcon badge="blue" size={16} /> Bleu : automatique dès {data?.blueMin || 1000} abonnés. &nbsp;
        <BadgeIcon badge="gold" size={16} /> Jaune et <BadgeIcon badge="black" size={16} /> noir : donnés ici.
      </p>
      <label className="onvm-badmin__search">
        <FiSearch aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un compte…" aria-label="Chercher un compte" />
      </label>
      {error && <p className="onvm-badmin__error">{error}</p>}
      <ul>
        {(data?.users || []).map((u) => (
          <li key={u.id}>
            <ProfileAvatar src={u.profilePicture} name={u.username} size={42} />
            <span className="onvm-badmin__who">
              <b>
                {u.username}
                {shown(u) && <BadgeIcon badge={shown(u)} size={15} />}
              </b>
              <small>{u.followers} abonnés</small>
            </span>
            <span className="onvm-badmin__acts">
              <button type="button" className={u.badge === "gold" ? "is-on" : ""} onClick={() => give(u, u.badge === "gold" ? null : "gold")} aria-label="Badge jaune">
                <BadgeIcon badge="gold" size={20} />
              </button>
              <button type="button" className={u.badge === "black" ? "is-on" : ""} onClick={() => give(u, u.badge === "black" ? null : "black")} aria-label="Badge noir">
                <BadgeIcon badge="black" size={20} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
