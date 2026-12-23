import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState } from "react";
import { FiSearch, FiSend, FiX } from "react-icons/fi";
import "./ChatExtras.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

// Choisir où transférer un message
export default function ForwardSheet({ userId, onPick, onClose }) {
  useBackClose(() => onClose?.());
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState({});

  useEffect(() => {
    fetch(`${apiUrl}/api/conversations/${userId}`)
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => setItems(Array.isArray(list) ? list.filter((item) => !item.is_request) : []))
      .catch(() => setItems([]));
  }, [userId]);

  const visible = (items || []).filter((item) =>
    String(item.groupName || item.username || "").toLowerCase().includes(query.trim().toLowerCase())
  );

  const send = async (item) => {
    const key = `${item.is_group ? "g" : "c"}${item.id}`;
    if (sent[key]) return;
    setSent((current) => ({ ...current, [key]: "sending" }));
    const ok = await onPick(item.is_group ? { group_id: item.id } : { conversation_id: item.id });
    setSent((current) => ({ ...current, [key]: ok ? "done" : undefined }));
  };

  return (
    <div className="onvm-msg-actions__backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="onvm-forward" role="dialog" aria-label="Transférer le message">
        <header>
          <strong>Transférer à…</strong>
          <button type="button" onClick={onClose} aria-label="Fermer">
            <FiX />
          </button>
        </header>
        <label className="onvm-forward__search">
          <FiSearch aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher" />
        </label>
        {!items && <span className="onvm-skeleton" style={{ display: "block", height: 54, margin: "8px 0" }} />}
        <ul>
          {visible.map((item) => {
            const key = `${item.is_group ? "g" : "c"}${item.id}`;
            return (
              <li key={key}>
                <img src={avatar(item.profilePicture || item.groupPicture)} alt="" data-avatar="true" />
                <span>
                  <strong>{item.groupName || item.username}</strong>
                  <small>{item.is_group ? "Cercle" : "Discussion"}</small>
                </span>
                <button type="button" disabled={Boolean(sent[key])} onClick={() => send(item)} className={sent[key] === "done" ? "is-sent" : ""}>
                  {sent[key] === "done" ? "Envoyé" : sent[key] === "sending" ? "…" : <><FiSend aria-hidden="true" /> Envoyer</>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
