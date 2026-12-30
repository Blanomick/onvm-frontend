import { useBackClose } from "../utils/backButton";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import axios from "axios";
import {
  FiClock,
  FiCompass,
  FiEdit3,
  FiMessageCircle,
  FiPlayCircle,
  FiPlus,
  FiRadio,
  FiUser,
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

    // Messages non lus : pastille sur « Messages »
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
  useBackClose(() => setMenuOpen(false), menuOpen);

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
    pathname === "/demandes" ||
    pathname.startsWith("/chat/") ||
    pathname.startsWith("/groups");
  const profileActive =
    pathname === "/profile" ||
    (userId && pathname === `/profile/${userId}`) ||
    pathname === "/settings";

  // 💧 Bulle « Liquid Glass » qui glisse vers l'onglet actif
  const innerRef = useRef(null);
  const tabRefs = useRef({});
  const lastRef = useRef(null);
  const [blob, setBlob] = useState({ x: 0, w: 0, on: false, moving: false });
  const activeKey = aroundActive ? "around" : videosActive ? "videos" : circlesActive ? "circles" : profileActive ? "me" : null;

  useLayoutEffect(() => {
    const el = activeKey && tabRefs.current[activeKey];
    const inner = innerRef.current;
    if (!el || !inner) { setBlob((b) => ({ ...b, on: false })); return undefined; }
    const pad = 4;
    const target = { x: el.offsetLeft + pad, w: el.offsetWidth - pad * 2 };
    const prev = lastRef.current;
    lastRef.current = target;
    if (!prev) { setBlob({ ...target, on: true, moving: false }); return undefined; }
    // 1) la goutte s'étire entre l'ancien et le nouvel onglet, 2) elle se pose avec un rebond
    const left = Math.min(prev.x, target.x);
    const right = Math.max(prev.x + prev.w, target.x + target.w);
    setBlob({ x: left, w: right - left, on: true, moving: true, stretch: true });
    const t = window.setTimeout(() => setBlob({ ...target, on: true, moving: true, stretch: false }), 140);
    const t2 = window.setTimeout(() => setBlob((b) => ({ ...b, moving: false })), 640);
    return () => { window.clearTimeout(t); window.clearTimeout(t2); };
  }, [activeKey]);

  useEffect(() => {
    const onResize = () => {
      const el = activeKey && tabRefs.current[activeKey];
      if (!el) return;
      const target = { x: el.offsetLeft + 4, w: el.offsetWidth - 8 };
      lastRef.current = target;
      setBlob({ ...target, on: true, moving: false });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeKey]);

  const tab = (key, active, label, onClick, icon, extra) => (
    <button
      type="button"
      ref={(node) => { tabRefs.current[key] = node; }}
      className={`onvm-nav-button is-${key} ${active ? "is-active" : ""}`}
      onClick={() => { try { navigator.vibrate?.(8); } catch { /* ignore */ } onClick(); }}
      aria-label={label}
      aria-current={active ? "page" : undefined}
    >
      <span className="onvm-nav-icon" key={active ? "on" : "off"}>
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

      <nav className="onvm-bottom-nav onvm-glass" aria-label="Navigation principale">
        <div className="onvm-bottom-nav__inner" ref={innerRef}>
          <span
            className={`onvm-nav-blob ${blob.on ? "is-on" : ""} ${blob.moving ? "is-moving" : ""} ${blob.stretch ? "is-stretch" : ""}`}
            style={{ transform: `translateX(${blob.x}px)`, width: blob.w }}
            aria-hidden="true"
          />
          {tab(
            "around",
            aroundActive,
            "Autour",
            () => navigate("/autour"),
            <FiCompass aria-hidden="true" />,
            notificationCount > 0 ? <span className="onvm-nav-dot" aria-hidden="true" /> : null
          )}
          {tab("videos", videosActive, "Vidéos", () => navigate("/videos"), <FiPlayCircle aria-hidden="true" />)}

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
            "circles",
            circlesActive,
            "Messages",
            () => navigate("/conversations"),
            <FiMessageCircle aria-hidden="true" />,
            messageCount > 0 ? (
              <span className="onvm-nav-count" aria-label={`${messageCount} nouveaux messages`}>
                {messageCount > 99 ? "99+" : messageCount}
              </span>
            ) : null
          )}
          {tab(
            "me",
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