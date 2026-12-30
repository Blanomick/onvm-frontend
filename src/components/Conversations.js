import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FiEdit3, FiSearch, FiPlus, FiX, FiPhone, FiVideo, FiPhoneMissed } from "react-icons/fi";
import "./Conversations.css";
import BottomNav from "./BottomNav";
import { personName } from "../utils/mentions";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

const tabs = [
  { id: "principal", label: "Principal" },
  { id: "demandes", label: "Demandes" },
  { id: "groupes", label: "Groupes" },
];

// Mode « Cercles » : les groupes d'amis passent en premier
const circleTabs = [
  { id: "groupes", label: "Mes cercles" },
  { id: "principal", label: "Discussions" },
  { id: "demandes", label: "Demandes" },
];

function resolveMediaUrl(value) {
  if (!value) return null;

  try {
    if (/default-profile/i.test(value)) return null;
    const url = new URL(value, `${apiUrl}/`);
    if (url.protocol === "http:" && !/^(localhost|127\.)/.test(url.hostname)) url.protocol = "https:";
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function ConversationAvatar({ name, source }) {
  const [failedSource, setFailedSource] = useState(null);
  const url = resolveMediaUrl(source);

  return (
    <span className="onvm-inbox-avatar">
      <img src="/default-profile.svg" alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />

      {url && failedSource !== url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => setFailedSource(url)}
        />
      )}
    </span>
  );
}

function formatTime(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();

  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return "Hier";
  }

  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== today.getFullYear()
      ? { year: "numeric" }
      : {}),
  });
}

function previewText(value) {
  if (!value) return "Commencez la conversation.";

  const text = String(value);

  if (/<(img|video|audio)\b/i.test(text)) {
    return "Média partagé";
  }

  return text;
}

// Ligne d'aperçu façon WhatsApp : coches sur mes messages, appels manqués en rouge
function Ticks({ read }) {
  return (
    <svg className={`onvm-inbox-ticks ${read ? "is-read" : ""}`} viewBox="0 0 24 16" width="17" height="12" aria-label={read ? "Vu" : "Envoyé"}>
      {read ? (
        <>
          <path d="M1.5 8.5l3.5 3.5L13.5 3.5" />
          <path d="M8 11l1 1L19.5 3.5" />
        </>
      ) : (
        <path d="M4 8.5l3.5 3.5L16 3.5" />
      )}
    </svg>
  );
}

function LastLine({ conversation }) {
  const call = conversation.last_call;
  if (call) {
    const video = call.type === "video";
    const kind = video ? "vidéo" : "vocal";
    const mine = conversation.last_from_me;
    const missed = !mine && (call.status === "missed" || call.status === "declined");
    const text =
      call.status === "completed"
        ? conversation.last_message || `Appel ${kind}`
        : mine
          ? call.status === "declined"
            ? `Appel ${kind} refusé`
            : `Appel ${kind} sans réponse`
          : `Appel ${kind} manqué`;
    const Icon = missed ? FiPhoneMissed : video ? FiVideo : FiPhone;
    return (
      <span className={`onvm-inbox-call ${missed ? "is-missed" : ""}`}>
        <Icon aria-hidden="true" /> {text}
      </span>
    );
  }
  return (
    <>
      {conversation.last_from_me && <Ticks read={conversation.last_read} />}
      <span className="onvm-inbox-previewtext">{previewText(conversation.last_message)}</span>
    </>
  );
}

// Où on en était : onglet, liste et défilement, gardés quand on ouvre une discussion
const kept = { userId: null, list: null, scroll: {} };
const tabKey = (circles) => `onvm_inbox_tab_${circles ? "cercles" : "messages"}`;
function lastTab(circles) {
  const list = circles ? circleTabs : tabs;
  try {
    const saved = sessionStorage.getItem(tabKey(circles));
    if (list.some((t) => t.id === saved)) return saved;
  } catch { /* stockage indisponible */ }
  return list[0].id;
}

const Conversations = ({ currentUser, mode }) => {
  const circles = mode === "circles";
  const navigate = useNavigate();
  const userId = currentUser?.id;

  const known = kept.userId === userId ? kept.list : null;
  const [conversations, setConversations] = useState(known || []);
  // 📱 Rappel : ajoute ton numéro pour que tes proches te trouvent
  const [needPhone, setNeedPhone] = useState(false);
  useEffect(() => {
    if (localStorage.getItem("onvm_phone_banner_off")) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    fetch(`${apiUrl}/api/phone/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && !d.phone && setNeedPhone(true))
      .catch(() => {});
  }, []);
  const [activeTab, setTab] = useState(() => lastTab(circles));
  const setActiveTab = (id) => {
    setTab(id);
    try { sessionStorage.setItem(tabKey(circles), id); } catch { /* stockage indisponible */ }
  };
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(!known);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setError("");

    if (!userId) {
      setLoading(false);
      return;
    }

    let active = true;
    let fetching = false;
    const controller = new AbortController();

    // la dernière liste connue s'affiche tout de suite, puis se met à jour
    if (kept.userId !== userId) {
      kept.userId = userId;
      kept.list = null;
      kept.scroll = {};
      setConversations([]);
    }
    setLoading(!kept.list);

    const fetchConversations = async () => {
      if (fetching || document.hidden) return;
      fetching = true;

      try {
        const { data } = await axios.get(
          `${apiUrl}/api/conversations/${userId}`,
          {
            signal: controller.signal,
            timeout: 15000,
          }
        );

        if (!Array.isArray(data)) {
          throw new Error("Réponse de conversations invalide.");
        }

        if (active) {
          kept.list = data;
          setConversations(data);
          setError("");
        }
      } catch (err) {
        if (active && !axios.isCancel(err)) {
          console.error("[CONVERSATIONS]", err);
          setError("Impossible d’actualiser les conversations.");
        }
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    };

    fetchConversations();

    const interval = window.setInterval(fetchConversations, 5000);

    window.addEventListener("focus", fetchConversations);
    document.addEventListener("visibilitychange", fetchConversations);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", fetchConversations);
      document.removeEventListener("visibilitychange", fetchConversations);
    };
  }, [userId, retry]);

  // Revenir exactement à la même hauteur dans la liste
  const place = `${circles ? "c" : "m"}-${activeTab}`;
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current || loading) return;
    placed.current = true;
    const top = kept.scroll[place];
    if (top) window.scrollTo(0, top);
  }, [loading, place]);
  useEffect(() => {
    const onScroll = () => { if (placed.current) kept.scroll[place] = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [place]);

  const search = query.trim().toLocaleLowerCase("fr");

  // Non lus par onglet (Mes cercles / Discussions / Demandes)
  const tabUnread = (id) =>
    conversations
      .filter((c) =>
        id === "groupes" ? c.is_group : id === "demandes" ? !c.is_group && c.is_request : !c.is_group && !c.is_request
      )
      .reduce((sum, c) => sum + (Number(c.unread_count) || 0), 0);

  const filteredConversations = conversations
    .filter((conversation) => {
      const matchesTab =
        activeTab === "principal"
          ? !conversation.is_request && !conversation.is_group
          : activeTab === "demandes"
            ? conversation.is_request && !conversation.is_group
            : conversation.is_group;

      const searchableText = [
        conversation.groupName,
        conversation.username,
        previewText(conversation.last_message),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("fr");

      return matchesTab && (!search || searchableText.includes(search));
    })
    .sort((a, b) => {
      const timeA = Date.parse(a.last_message_time) || 0;
      const timeB = Date.parse(b.last_message_time) || 0;
      return timeB - timeA;
    });

  return (
    <main className="onvm-inbox">
      <div className="onvm-inbox-content">
        <header className="onvm-inbox-header">
          <h1>{circles ? "Cercles" : "Messages"}</h1>

          <button
            type="button"
            className="onvm-inbox-compose"
            onClick={() => navigate("/contacts")}
            aria-label="Écrire à un contact"
          >
            <FiEdit3 aria-hidden="true" />
          </button>
        </header>

        {needPhone && (
          <div className="onvm-inbox-phone">
            <button type="button" onClick={() => navigate("/contacts")}>
              <span>📱</span>
              <span>
                <b>Ajoute ton numéro</b>
                <small>Tes proches pourront te trouver et t’écrire, comme sur WhatsApp.</small>
              </span>
            </button>
            <button type="button" aria-label="Plus tard" onClick={() => { localStorage.setItem("onvm_phone_banner_off", "1"); setNeedPhone(false); }}>✕</button>
          </div>
        )}

        <div className="onvm-inbox-search">
          <FiSearch aria-hidden="true" />

          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher une conversation"
            aria-label="Rechercher une conversation"
          />

          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Effacer la recherche"
            >
              <FiX aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          className="onvm-inbox-filters"
          role="group"
          aria-label="Filtrer les conversations"
        >
          {(circles ? circleTabs : tabs).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={activeTab === tab.id ? "is-active" : ""}
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              {tabUnread(tab.id) > 0 && <span className="onvm-inbox-tabcount">{tabUnread(tab.id)}</span>}
            </button>
          ))}
        </div>

        {activeTab === "groupes" && userId && (
          <button
            type="button"
            className="onvm-inbox-create-group"
            onClick={() => navigate("/groups/create")}
          >
            <FiPlus aria-hidden="true" />
            {circles ? "Créer un cercle" : "Créer un groupe"}
          </button>
        )}

        {error && (
          <div className="onvm-inbox-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              Réessayer
            </button>
          </div>
        )}

        {!userId ? (
          <div className="onvm-inbox-empty">
            <h2>Retrouve tes conversations</h2>
            <p>Connecte-toi pour accéder à tes messages.</p>
            <button type="button" onClick={() => navigate("/auth")}>
              Se connecter
            </button>
          </div>
        ) : loading ? (
          <p className="onvm-inbox-status" role="status">
            Chargement des conversations…
          </p>
        ) : filteredConversations.length > 0 ? (
          <ul className="onvm-inbox-list">
            {filteredConversations.map((conversation) => {
              const name =
                conversation.groupName ||
                (conversation.username ? personName(conversation.username) : "Compte indisponible");

              return (
                <li
                  key={`${conversation.is_group ? "group" : "chat"}-${conversation.id}`}
                >
                  <button
                    type="button"
                    className={`onvm-inbox-row ${
                      conversation.is_unread ? "is-unread" : ""
                    }`}
                    onClick={() =>
                      navigate(
                        conversation.is_group
                          ? `/chat/group/${conversation.id}`
                          : `/chat/${conversation.id}`
                      )
                    }
                  >
                    <ConversationAvatar
                      name={name}
                      source={
                        conversation.profilePicture ||
                        conversation.groupPicture
                      }
                    />

                    <span className="onvm-inbox-message">
                      <span className="onvm-inbox-name">{name}</span>
                      <span className="onvm-inbox-preview">
                        <LastLine conversation={conversation} />
                      </span>
                    </span>

                    <span className="onvm-inbox-meta">
                      <span className="onvm-inbox-time">
                        {formatTime(conversation.last_message_time)}
                      </span>

                      {conversation.is_unread && (
                        <span className="onvm-inbox-unread">
                          {conversation.unread_count > 99 ? "99+" : conversation.unread_count || ""}
                          <span className="onvm-inbox-sr-only">
                            Messages non lus
                          </span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : !error ? (
          <div className="onvm-inbox-empty">
            <h2>
              {search
                ? "Aucun résultat"
                : activeTab === "groupes"
                  ? "Tes groupes apparaîtront ici"
                  : activeTab === "demandes"
                    ? "Aucune demande"
                    : "Une conversation commence par un message"}
            </h2>
            <p>
              {search
                ? "Essaie un autre nom ou un autre mot."
                : activeTab === "principal"
                  ? "Retrouve une personne et commence la discussion."
                  : "Tu retrouveras ici les nouvelles conversations."}
            </p>

            {!search && activeTab === "principal" && (
              <button type="button" onClick={() => navigate("/search")}>
                Rechercher une personne
              </button>
            )}
          </div>
        ) : null}
      </div>

      <BottomNav />
    </main>
  );
};

export default Conversations;