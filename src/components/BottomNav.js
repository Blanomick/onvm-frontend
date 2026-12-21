import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  FiClock,
  FiCompass,
  FiEdit3,
  FiPlayCircle,
  FiPlus,
  FiRadio,
  FiUser,
  FiUsers,
  FiZap,
} from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import "./BottomNav.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

const BottomNav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [notificationCount, setNotificationCount] = useState(0);
  const [messageCount, setMessageCount] = useState(0);

  let user = null;

try {
  user = JSON.parse(localStorage.getItem("user") || "null");
} catch {
  user = null;
}

  const userId = user?.id;

  useEffect(() => {
    setNotificationCount(0);

    if (!userId || !apiUrl) return;

    let active = true;
    let fetching = false;
    const controller = new AbortController();

    const refreshCount = async () => {
      if (fetching || document.hidden) return;
      fetching = true;

      try {
        const { data } = await axios.get(
          `${apiUrl}/api/notifications/${userId}`,
          {
            signal: controller.signal,
            timeout: 15000,
            headers: localStorage.getItem("token") ? { Authorization: `Bearer ${localStorage.getItem("token")}` } : {},
          }
        );

        if (!Array.isArray(data)) {
          throw new Error("Réponse de notifications invalide.");
        }

        const unreadCount = data.filter(
          (notification) => notification.is_read === false
        ).length;

        if (active) setNotificationCount(unreadCount);
      } catch (error) {
        if (active && !axios.isCancel(error)) {
          console.error("Actualisation du badge :", error);
        }
      } finally {
        fetching = false;
      }
    };

    // Messages non lus : pastille sur « Cercles »
    const refreshMessages = async () => {
      if (document.hidden) return;
      try {
        const { data } = await axios.get(`${apiUrl}/api/conversations/unread/${userId}`, {
          signal: controller.signal,
          timeout: 15000,
        });
        if (active) {
          setMessageCount(Number(data?.unreadCount) || 0);
          window.dispatchEvent(new CustomEvent("onvm:unread", { detail: data }));
        }
      } catch {
        // pas grave
      }
    };
    refreshMessages();
    const messagesInterval = window.setInterval(refreshMessages, 12000);
    window.addEventListener("onvm:read", refreshMessages);
    window.addEventListener("focus", refreshMessages);

    refreshCount();

    const interval = window.setInterval(refreshCount, 15000);

    window.addEventListener("focus", refreshCount);
    document.addEventListener("visibilitychange", refreshCount);

    return () => {
      window.clearInterval(messagesInterval);
      window.removeEventListener("onvm:read", refreshMessages);
      window.removeEventListener("focus", refreshMessages);

      active = false;
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshCount);
      document.removeEventListener("visibilitychange", refreshCount);
    };
  }, [userId, pathname]);

  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  const aroundActive =
    pathname === "/autour" ||
    pathname === "/publication" ||
    pathname === "/notifications" ||
    pathname === "/pres-de-moi" ||
    pathname === "/tendances";
  const videosActive = pathname === "/videos" || pathname.startsWith("/lives");
  const circlesActive =
    pathname === "/cercles" ||
    pathname === "/conversations" ||
    pathname.startsWith("/chat/") ||
    pathname.startsWith("/groups");
  const profileActive =
    pathname === "/profile" ||
    (userId && pathname === `/profile/${userId}`) ||
    pathname === "/settings";

  const tab = (active, label, onClick, icon, extra) => (
    <button
      type="button"
      className={`onvm-nav-button ${active ? "is-active" : ""}`}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
    >
      <span className="onvm-nav-icon">
        {icon}
        {extra}
      </span>
      <span className="onvm-nav-label">{label}</span>
    </button>
  );

  const createItems = [
    { label: "Moment du jour", hint: "Le défi d’aujourd’hui", icon: <FiZap />, to: "/moment", main: true },
    { label: "Publication", hint: "Photo, vidéo ou texte", icon: <FiEdit3 />, to: "/create-publication" },
    { label: "Story", hint: "Visible 24 h", icon: <FiClock />, to: "/create-story" },
    { label: "Live", hint: "Passe en direct", icon: <FiRadio />, to: "/lives/new" },
  ];

  return (
    <>
      {menuOpen && (
        <div
          className="onvm-create-sheet__backdrop"
          onClick={(event) => event.target === event.currentTarget && setMenuOpen(false)}
        >
          <div className="onvm-create-sheet" role="dialog" aria-label="Créer">
            <div className="onvm-create-sheet__handle" />
            {createItems.map((item) => (
              <button
                key={item.to}
                type="button"
                className={`onvm-create-sheet__item ${item.main ? "is-main" : ""}`}
                onClick={() => navigate(item.to)}
              >
                <span className="onvm-create-sheet__icon" aria-hidden="true">{item.icon}</span>
                <span className="onvm-create-sheet__text">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <nav className="onvm-bottom-nav" aria-label="Navigation principale">
        <div className="onvm-bottom-nav__inner">
          {tab(
            aroundActive,
            "Autour",
            () => navigate("/autour"),
            <FiCompass aria-hidden="true" />,
            notificationCount > 0 ? <span className="onvm-nav-dot" aria-hidden="true" /> : null
          )}
          {tab(videosActive, "Vidéos", () => navigate("/videos"), <FiPlayCircle aria-hidden="true" />)}

          <button
            type="button"
            className={`onvm-nav-button onvm-nav-create ${menuOpen ? "is-open" : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Créer"
            aria-expanded={menuOpen}
          >
            <span className="onvm-nav-create__background">
              <FiPlus aria-hidden="true" />
            </span>
          </button>

          {tab(
            circlesActive,
            "Cercles",
            () => navigate("/cercles"),
            <FiUsers aria-hidden="true" />,
            messageCount > 0 ? (
              <span className="onvm-nav-count" aria-label={`${messageCount} nouveaux messages`}>
                {messageCount > 99 ? "99+" : messageCount}
              </span>
            ) : null
          )}
          {tab(
            profileActive,
            "Moi",
            () => navigate(userId ? `/profile/${userId}` : "/auth"),
            <FiUser aria-hidden="true" />
          )}
        </div>
      </nav>
    </>
  );
};

export default BottomNav;