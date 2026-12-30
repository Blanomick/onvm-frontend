import { HideButton, HidePreview } from "./Spoiler";
import { encodeSpoilers, decodeSpoilers } from "../utils/spoiler";
import { useBackClose } from "../utils/backButton";
import React, { useEffect, useState, useRef, useCallback, useLayoutEffect } from 'react';
import io from 'socket.io-client';
import {
  FiArrowLeft as FaArrowLeft,
 
  FiSend as FaPaperPlane,
  FiPhone as FaPhone,
  FiVideo as FaVideo,
  FiSearch,
  FiChevronUp,
  FiChevronDown,
  FiX as FaTimes,
  FiPlus,
  FiCamera,
  FiChevronDown as FiJump,
  FiFileText,
  FiMusic,
  FiUserPlus,
} from "react-icons/fi";
import {
  useMessageStatus,
  MessageReceipt,
} from "./MessagingProvider";
import ProfileAvatar from "./ProfileAvatar";
import { usePresence, lastSeenLabel } from "../utils/presence";
import { useNavigate, useParams } from 'react-router-dom';
import { InboxAvatar, Dots, answerRequest, fetchRequests, mutualLabel } from './Conversations';
import { kept, chatKeyOf, knownPeer, keepMessages, keptMessages, draftOf, saveDraft, setFlight, takeFlight, fly, calmMotion } from '../utils/inbox';

import VoiceMessageBubble from './VoiceMessageBubble';
import MessageContent from './MessageContent';
import { VoiceNoteButton, useCalls } from "./calls";
import './Chat.css';
import MessageActions from './chat/MessageActions';
import ForwardSheet from './chat/ForwardSheet';
import './chat/ChatExtras.css';
import { showToast } from '../utils/toast';
import AttachSheet from './chat/AttachSheet';
import PollSheet from './chat/PollSheet';
import ChatInfo from './chat/ChatInfo';
import CircleInvite from './chat/CircleInvite';
import MessageBody, { absUrl, guessKind } from './chat/MessageBody';
import MediaAlbum from './chat/MediaAlbum';
import MediaComposer from './chat/MediaComposer';
import MediaGallery from './chat/MediaGallery';
import { storyMeta, StoryReactionCard, StoryQuote } from './chat/StoryCard';
import './chat/ChatPlus.css';
import { uploadChatFile, kindOf, checkFile, formatSize } from '../utils/chatUpload';
import Translatable from './Translatable';
import VerifiedBadge from './VerifiedBadge';
import { applyPick, pruneMentions, encodeMentions, decodeMentions, MentionMirror, personName } from "../utils/mentions";
import { ScheduleSheet, scheduleSend, listScheduled, whenLabel } from "../utils/schedule";
import MediaEditor, { applyVideoEdits } from "./MediaEditor";
import ExpressionTray from "./ExpressionTray";
import { bigEmoji } from "../utils/stickers";
import { Animoji, burstEmoji } from "../utils/animoji";
import { autoGrow } from "../utils/autoGrow";

const apiUrl = process.env.REACT_APP_API_URL;
const socketUrl = process.env.REACT_APP_WEBSOCKET_URL || apiUrl;

if (!apiUrl) {
  console.error("❌ REACT_APP_API_URL manquant !");
}

const socket = io(socketUrl, {
  transports: ["websocket", "polling"],
      tryAllTransports: true, // WebSocket bloqué par l’opérateur : on passe par « polling »
  withCredentials: true,
});
// Photos envoyées ensemble : messages qui se suivent avec le même album
const albumKey = (msg) => (!msg?.deleted && msg?.metadata?.album?.id && ["image", "video"].includes(guessKind(msg)) ? `${msg.sender_id}|${msg.metadata.album.id}` : null);
const MAX_FILES = 30;

const toAbs = (url) => {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return `${apiUrl}${url.startsWith('/') ? '' : '/'}${url}`;
};

function normalizeMessage(m) {
  const msg = { ...m };

  if (msg.type === 'audio' && msg.url && !msg.voice_url) {
    msg.type = 'voice';
    msg.voice_url = msg.url;
    delete msg.url;
  }

  if (msg.media) msg.media = toAbs(msg.media);
  if (msg.voice_url) msg.voice_url = toAbs(msg.voice_url);

  return msg;
}

function dayLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Aujourd’hui";
  if (date.toDateString() === yesterday.toDateString()) return "Hier";
  return date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
}

function timeLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

// Les messages du serveur remplacent la liste, sans perdre ceux qui partent encore
function mergeServer(previous, items) {
  const before = new Map(previous.map((m) => [String(m.id), m]));
  const waiting = previous.filter((m) => m._temp);
  const next = items.map((m) => {
    const old = before.get(String(m.id));
    if (old) return old._k || old._in ? { ...m, _k: old._k, _in: old._in } : m;
    // un message en route vient d'arriver au serveur
    const i = waiting.findIndex((w) => !w._failed && Number(w.sender_id) === Number(m.sender_id) && w.content === m.content);
    if (i < 0) return m;
    const [w] = waiting.splice(i, 1);
    return { ...m, _k: w._k };
  });
  return [...next, ...waiting];
}

const ChatScreen = ({ currentUser }) => {
  const navigate = useNavigate();
  const calls = useCalls();
const messagesEndRef = useRef(null);
const messagesViewportRef = useRef(null);
const sendLockRef = useRef(false);

  const { id, groupId } = useParams();

  const isGroup = Boolean(groupId);
  const conversationId = isGroup ? null : id;
  const currentGroupId = isGroup ? groupId : null;
 const activeChatId = isGroup
  ? `group_${currentGroupId}`
  : conversationId;

const activeChatRef = useRef(activeChatId);
activeChatRef.current = activeChatId;

  const chatKey = isGroup ? `g${currentGroupId}` : `c${conversationId}`;
  const [messages, setMessages] = useState(() => (currentUser?.id && keptMessages(currentUser.id, chatKey)) || []);
  const [loaded, setLoaded] = useState(() => messages.length > 0);
  const [slow, setSlow] = useState(false);
  const [content, setContent] = useState(() => (currentUser?.id ? draftOf(currentUser.id, chatKey) : ''));
  const [request, setRequest] = useState(() => (kept.list?.some((c) => c.is_request && chatKeyOf(c) === chatKey) ? { state: "pending" } : null));
  const [typingUsers, setTypingUsers] = useState({});
  const typingSentRef = useRef(0);
  const typingStopRef = useRef(null);

  // Prévient l'autre personne qu'on écrit (au plus toutes les 2,5 s)
  const signalTyping = (typing) => {
    if (!currentUser?.id || !activeChatId) return;
    const now = Date.now();
    if (typing && now - typingSentRef.current < 2500) {
      clearTimeout(typingStopRef.current);
      typingStopRef.current = setTimeout(() => signalTyping(false), 4000);
      return;
    }
    typingSentRef.current = typing ? now : 0;
    clearTimeout(typingStopRef.current);
    if (typing) typingStopRef.current = setTimeout(() => signalTyping(false), 4000);
    socket.emit("chat:typing", {
      chatId: activeChatId,
      userId: currentUser.id,
      username: currentUser.username,
      typing,
    });
  };
  const [pending, setPending] = useState([]);
  const [uploadState, setUploadState] = useState(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [showJump, setShowJump] = useState(false);
  const galleryRef = useRef(null);
  const cameraRef = useRef(null);
  const docRef = useRef(null);
  const audioRef = useRef(null);
  const [chatUser, setChatUser] = useState(() => knownPeer(chatKey));
  const [groupMembers, setGroupMembers] = useState([]);
 
 const [sending, setSending] = useState(false);
const [sendError, setSendError] = useState("");

  // Messagerie avancée
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [actionFor, setActionFor] = useState(null);
  const [forwardFor, setForwardFor] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const [highlightId, setHighlightId] = useState(null);
  const [pinIndex, setPinIndex] = useState(0);
  const pressRef = useRef(null);
  const textInputRef = useRef(null);
const presence = usePresence(isGroup ? null : chatUser?.id);
const messageStatus = useMessageStatus({
  isGroup,
  chatId: isGroup ? currentGroupId : conversationId,
  currentUserId: currentUser?.id,
  messages,
  viewportRef: messagesViewportRef,
});

  /* ---------- Entrée et sortie : la photo vole, la page glisse ---------- */
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;
    const spot = () => el.querySelector(".chat-avatar-stack .onvm-profile-avatar");
    const f = takeFlight("open", chatKey);
    if (f) {
      // les vraies positions, avant de faire glisser la page
      const root = document.documentElement;
      root.classList.add("onvm-chat-lock");
      fly(f, spot());
      if (!calmMotion()) el.animate([{ transform: "translateX(100%)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.22,.9,.24,1)" });
    }
    if (kept.list) kept.list = kept.list.map((c) => (chatKeyOf(c) === chatKey ? { ...c, unread_count: 0, is_unread: false } : c));
    return () => setFlight("back", chatKey, spot());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (currentUser?.id && messages.length) keepMessages(currentUser.id, chatKey, messages); }, [messages, currentUser?.id, chatKey]);
  useEffect(() => { if (currentUser?.id && !editing && !pending.length) saveDraft(currentUser.id, chatKey, content); }, [content, editing, pending.length, currentUser?.id, chatKey]);

  useEffect(() => {
    document.body.classList.add('hide-logo-bar');

    return () => {
      document.body.classList.remove('hide-logo-bar');
    };
  }, []);

  useEffect(() => {
  if (!currentUser?.id || !activeChatId) return;

  const joinChat = () => {
    socket.emit("chat:join", {
      chatId: activeChatId,
      userId: currentUser.id,
      token: localStorage.getItem("token") || undefined,
    });
  };

  const handleIncomingMessage = (message) => {
    const belongsToChat = isGroup
      ? String(message.group_id) === String(currentGroupId)
      : message.group_id == null &&
        String(message.conversation_id) === String(conversationId);

    if (!belongsToChat) return;

    const msg = normalizeMessage({
      ...message,
      sender_id: message.sender_id ?? message.user_id,
    });

    if (msg.id == null) return;

    setMessages((previous) => {
      const exists = previous.some(
        (item) => String(item.id) === String(msg.id)
      );
      if (exists) return previous;
      if (Number(msg.sender_id) === Number(currentUser.id)) {
        // l'écho de mon propre message : il prend la place de la bulle en route
        const i = previous.findIndex((m) => m._temp && !m._failed && m.content === msg.content);
        if (i >= 0) return previous.map((m, n) => (n === i ? { ...msg, _k: m._k } : m));
        return [...previous, msg];
      }
      return [...previous, { ...msg, _in: true }];
    });
    setTypingUsers((current) => {
      if (!current[String(msg.sender_id)]) return current;
      const next = { ...current };
      delete next[String(msg.sender_id)];
      return next;
    });
  };

  // « … est en train d'écrire »
  const typingTimers = {};
  const handleTyping = (event) => {
    if (String(event.chatId) !== String(activeChatId)) return;
    if (Number(event.userId) === Number(currentUser.id)) return;
    const id = String(event.userId);
    clearTimeout(typingTimers[id]);
    if (event.typing) {
      setTypingUsers((current) => ({ ...current, [id]: event.username || "Quelqu’un" }));
      typingTimers[id] = setTimeout(() => {
        setTypingUsers((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
      }, 6000);
    } else {
      setTypingUsers((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  };

  socket.on("connect", joinChat);
  socket.on("chat:message", handleIncomingMessage);
  socket.on("chat:typing", handleTyping);

  // Message modifié, supprimé, épinglé ou nouvelle réaction
  const handleUpdate = (message) => {
    if (message?.id == null) return;
    setMessages((previous) =>
      previous.map((item) =>
        String(item.id) === String(message.id)
          ? normalizeMessage({ ...item, ...message, sender_id: message.sender_id ?? item.sender_id })
          : item
      )
    );
  };
  socket.on("chat:update", handleUpdate);

  const handleGone = ({ groupId } = {}) => {
    if (isGroup && String(groupId) === String(currentGroupId)) {
      navigate("/conversations", { replace: true });
    }
  };
  socket.on("group:gone", handleGone);

  if (socket.connected) {
    joinChat();
  }

  return () => {
    socket.off("connect", joinChat);
    socket.off("chat:message", handleIncomingMessage);
    socket.off("chat:typing", handleTyping);
    socket.off("chat:update", handleUpdate);
    socket.off("group:gone", handleGone);
    Object.values(typingTimers).forEach(clearTimeout);
    setTypingUsers({});

    socket.emit("chat:leave", {
      chatId: activeChatId,
      userId: currentUser.id,
    });
  };
}, [
  activeChatId,
  currentUser?.id,
  isGroup,
  currentGroupId,
  conversationId,
]);
 
useEffect(() => {
  if (!currentUser?.id || (!conversationId && !currentGroupId)) {
    return;
  }

  let active = true;
  let fetching = false;
  const controller = new AbortController();

  const fetchMessages = async () => {
    if (fetching || document.hidden) return;
    fetching = true;

    try {
      const url = isGroup
        ? `${apiUrl}/api/messages/group/${currentGroupId}`
        : `${apiUrl}/api/messages/${conversationId}?withUser=1&viewerId=${currentUser.id}`;

      const authToken = localStorage.getItem("token");
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });

      // Retiré du cercle : il disparaît, comme s'il n'avait jamais existé
      if (isGroup && (response.status === 404 || response.status === 403)) {
        if (active) navigate("/conversations", { replace: true });
        return;
      }

      if (!response.ok) {
        throw new Error(`Chargement impossible : ${response.status}`);
      }

      const data = await response.json();
      const items = Array.isArray(data) ? data : data.messages;

      if (!Array.isArray(items)) {
        throw new Error("Réponse de messagerie invalide.");
      }

      if (!active) return;

      const fresh = items.map((message) =>
        normalizeMessage({
          ...message,
          sender_id: message.sender_id ?? message.user_id,
        })
      );
      setMessages((previous) => mergeServer(previous, fresh));
      setLoaded(true);
      setSlow(false);
      if (!isGroup) setRequest(data.request || null);

      if (data.user) {
        setChatUser(data.user);
      }

      if (data.group) {
        setChatUser({
          id: data.group.id,
          username: data.group.name,
          profilePicture: data.group.profile_photo,
        });
      }
    } catch (error) {
      if (active && error.name !== "AbortError") {
        console.error("[MESSAGES] Actualisation :", error);
        setSlow(true);
      }

      // Conserver les messages déjà affichés en cas de problème réseau.
    } finally {
      fetching = false;
    }
  };

  fetchMessages();

  const interval = window.setInterval(fetchMessages, 3000);

  window.addEventListener("focus", fetchMessages);
  document.addEventListener("visibilitychange", fetchMessages);

  return () => {
    active = false;
    controller.abort();
    window.clearInterval(interval);
    window.removeEventListener("focus", fetchMessages);
    document.removeEventListener("visibilitychange", fetchMessages);
  };
}, [conversationId, currentGroupId, currentUser?.id, isGroup]);


useEffect(() => {
  setGroupMembers([]);

  if (!isGroup || !currentGroupId || !currentUser?.id) {
    return;
  }

  const controller = new AbortController();
  const token = localStorage.getItem("token");

  async function loadMembers() {
    try {
      const response = await fetch(
        `${apiUrl}/api/groups/${currentGroupId}/members`,
        {
          signal: controller.signal,
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {},
        }
      );

      if (!response.ok) {
        throw new Error("Chargement des membres impossible.");
      }

      const data = await response.json();

      if (
        !controller.signal.aborted &&
        Array.isArray(data)
      ) {
        setGroupMembers(data);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("[GROUPE] Chargement des membres :", error);
      }
    }
  }

  loadMembers();

  return () => controller.abort();
}, [isGroup, currentGroupId, currentUser?.id]);


  const scrollToBottom = () => {
    stickBottomRef.current = true;
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  // La zone de texte reprend sa taille quand le message est envoyé ou modifié
  useLayoutEffect(() => {
    autoGrow(textInputRef.current, { max: 140 });
  }, [content]);

  // Clavier ouvert : la page de discussion épouse exactement la zone visible
  // (au-dessus du clavier) et la page elle-même ne défile jamais. Sinon le
  // navigateur la décale à chaque ligne tapée et les messages « sautent ».
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.classList.add("onvm-chat-lock");
    let raf = 0;
    const apply = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = vv ? vv.height : window.innerHeight;
        root.style.setProperty("--chat-vh", `${Math.round(h)}px`);
        root.style.setProperty("--chat-top", `${Math.max(0, Math.round(vv ? vv.offsetTop : 0))}px`);
        if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0);
      });
    };
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("scroll", apply, { passive: true });
    window.addEventListener("resize", apply);
    return () => {
      cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      document.body.style.overflow = prevBody;
      root.classList.remove("onvm-chat-lock");
      root.style.removeProperty("--chat-vh");
      root.style.removeProperty("--chat-top");
    };
  }, []);

  // En ouvrant une discussion, on arrive directement sur les derniers messages,
  // et on y reste pendant que les photos, vocaux et sondages se chargent.
  const stickBottomRef = useRef(true);
  const touchedAt = useRef(0); // seul un geste du doigt permet de quitter le bas
  const toBottomNow = useCallback(() => {
    const el = messagesViewportRef.current;
    if (el && stickBottomRef.current) el.scrollTop = el.scrollHeight;
  }, []);
  useEffect(() => {
    stickBottomRef.current = true;
  }, [activeChatId]);
  const listSig = `${messages.length}:${messages[messages.length - 1]?.id ?? ""}`;
  useLayoutEffect(() => {
    toBottomNow();
    const t1 = setTimeout(toBottomNow, 120);
    const t2 = setTimeout(toBottomNow, 600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [listSig, activeChatId, toBottomNow]);
  useEffect(() => {
    const el = messagesViewportRef.current;
    if (!el) return undefined;
    const onLoad = () => toBottomNow();
    el.addEventListener("load", onLoad, true);
    el.addEventListener("loadedmetadata", onLoad, true);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onLoad) : null;
    Array.from(el.children).forEach((child) => ro?.observe(child));
    // La zone des messages rétrécit (zone de texte qui grandit, clavier) :
    // on garde le même écart avec le bas, sans à-coups
    let lastH = el.clientHeight;
    let gapFromBottom = 0;
    const remember = () => { gapFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight; };
    el.addEventListener("scroll", remember, { passive: true });
    const roView = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      if (el.clientHeight === lastH) return;
      lastH = el.clientHeight;
      if (stickBottomRef.current) el.scrollTop = el.scrollHeight;
      else el.scrollTop = el.scrollHeight - el.clientHeight - gapFromBottom;
    }) : null;
    roView?.observe(el);
    const mo = new MutationObserver(() => {
      Array.from(el.children).forEach((child) => ro?.observe(child));
      onLoad();
    });
    mo.observe(el, { childList: true });
    return () => {
      el.removeEventListener("load", onLoad, true);
      el.removeEventListener("loadedmetadata", onLoad, true);
      ro?.disconnect();
      roView?.disconnect();
      el.removeEventListener("scroll", remember);
      mo.disconnect();
    };
  }, [activeChatId, toBottomNow]);

  // Envoie un message (texte, pièce jointe, sondage, position) au serveur
  const postMessage = async (fields, temp = null) => {
    const formData = new FormData();
    if (isGroup) formData.append("group_id", currentGroupId);
    else formData.append("conversation_id", conversationId);
    formData.append("sender_id", currentUser.id);
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
      }
    });

    const token = localStorage.getItem("token");
    const response = await fetch(`${apiUrl}/api/messages/send`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (data?.muted_until || data?.announce || data?.needs_rules) loadGroupMeta();
      throw new Error(data?.error || "Le message n’a pas pu être envoyé.");
    }
    if (data?.id == null) throw new Error("Le serveur n’a pas confirmé le message.");

    const savedMessage = normalizeMessage({ ...data, sender_id: data.sender_id ?? data.user_id });
    setMessages((previous) => {
      const there = previous.some((message) => String(message.id) === String(savedMessage.id));
      if (temp) {
        return there
          ? previous.filter((message) => message.id !== temp.id)
          : previous.map((message) => (message.id === temp.id ? { ...savedMessage, _k: temp._k } : message));
      }
      return there ? previous : [...previous, savedMessage];
    });
    if (!temp) scrollToBottom();
    return savedMessage;
  };

  // ⏰ Envoi programmé : même contenu, mais le serveur l'enverra à l'heure choisie
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduledCount, setScheduledCount] = useState(0);
  const [scheduleNote, setScheduleNote] = useState("");
  const holdTimerRef = useRef(null);
  const heldRef = useRef(false);
  useEffect(() => {
    let alive = true;
    const refresh = () => listScheduled({ target: chatKey }).then((list) => {
      if (alive) setScheduledCount(list.filter((x) => x.status === "pending").length);
    });
    refresh();
    window.addEventListener("onvm:scheduled", refresh);
    return () => { alive = false; window.removeEventListener("onvm:scheduled", refresh); };
  }, [chatKey]);
  const scheduleMessage = (sendAt) => async (fields) => {
    const body = {
      ...(isGroup ? { group_id: currentGroupId } : { conversation_id: conversationId }),
      sender_id: currentUser.id,
    };
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) body[key] = typeof value === "object" ? JSON.stringify(value) : String(value);
    });
    await scheduleSend({
      kind: "message",
      body,
      sendAt,
      preview: {
        text: fields.content || (fields.type ? `📎 ${fields.file_name || fields.type}` : ""),
        media: fields.media || fields.media_url || null,
        mediaType: fields.type || null,
        target: chatUser?.username || null,
      },
    });
  };

  /* ---------- Envoi immédiat : la bulle part tout de suite, le serveur suit ---------- */
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const sendQueue = useRef(Promise.resolve());
  const deliverBubble = (temp) => {
    sendQueue.current = sendQueue.current.then(async () => {
      try {
        await postMessage({ content: temp.content, reply_to_id: temp.reply_to?.id || undefined }, temp);
      } catch (error) {
        if (!aliveRef.current) {
          if (!draftOf(currentUser.id, chatKey)) saveDraft(currentUser.id, chatKey, decodeSpoilers(temp.content));
          return;
        }
        setMessages((list) => list.map((m) => (m.id === temp.id ? { ...m, _failed: true } : m)));
        showToast(error.message === "Failed to fetch" ? "Pas de connexion. Touche le message pour réessayer." : error.message || "Envoi impossible.", "error");
      }
    });
  };
  const sendBubble = () => {
    const text = encodeSpoilers(encodeMentions(content, composeMentions)).trim();
    if (!text) return;
    const id = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const temp = {
      id, _k: id, _temp: true, type: "text", content: text, sender_id: currentUser.id, created_at: new Date().toISOString(), reactions: [],
      reply_to: replyTo?.id ? { id: replyTo.id, sender_id: replyTo.sender_id, username: authorName(replyTo), text: plainText(replyTo).slice(0, 140) } : null,
    };
    stickBottomRef.current = true;
    setMessages((list) => [...list, temp]);
    setContent("");
    setComposeMentions([]);
    setReplyTo(null);
    setSendError("");
    try { navigator.vibrate?.(6); } catch { /* pas de vibreur */ }
    deliverBubble(temp);
  };
  const retryBubble = (msg) => {
    const again = { ...msg, _failed: false };
    setMessages((list) => list.map((m) => (m.id === msg.id ? again : m)));
    deliverBubble(again);
  };

  const handleSend = async (scheduleAt) => {
    const when = scheduleAt instanceof Date ? scheduleAt : null;
    const deliver = when ? scheduleMessage(when) : postMessage;
    if (editing) {
      saveEdit();
      return;
    }
    if (!when && !pending.length && currentUser?.id) { sendBubble(); return; }
    if (sendLockRef.current || !currentUser?.id || (!content.trim() && !pending.length)) return;

    sendLockRef.current = true;
    setSending(true);
    setSendError("");

    const typedContent = content;
    const originalContent = encodeSpoilers(encodeMentions(content, composeMentions));
    const destination = activeChatId;
    const replying = replyTo;
    const files = pending;

    try {
      if (files.length) {
        // Chaque fichier devient un message. Plusieurs photos ou vidéos forment
        // un album ; la légende va avec la première (sinon avec le dernier fichier).
        const isVisual = (f) => ["image", "video"].includes(f.kind);
        const visuals = files.filter(isVisual);
        const albumId = visuals.length > 1 ? `${currentUser.id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` : null;
        const captionAt = files.findIndex(isVisual) >= 0 ? files.findIndex(isVisual) : files.length - 1;
        const done = files.map(() => 0);
        let sent = 0;
        const report = () => setUploadState({
          index: Math.min(sent, files.length - 1), total: files.length,
          percent: Math.round((done.reduce((x, y) => x + y, 0) / files.length) * 100),
        });
        report();
        // 3 envois à la fois : beaucoup plus rapide qu'un par un
        let next = 0;
        const waiting = files.map(() => { let ok; let no; const promise = new Promise((x, y) => { ok = x; no = y; }); promise.catch(() => undefined); return { promise, ok, no }; });
        const worker = async () => {
          while (next < files.length) {
            const i = next;
            next += 1;
            try {
              const file = files[i];
              if (!file.uploaded) {
                file.uploaded = await uploadChatFile(file.file, (loaded, total) => { done[i] = loaded / (total || 1); report(); });
              }
              done[i] = 1;
              waiting[i].ok(file.uploaded);
            } catch (error) {
              next = files.length; // on n'en commence pas d'autres
              waiting.forEach((w) => w.no(error));
            }
          }
        };
        for (let w = 0; w < Math.min(3, files.length); w += 1) worker();
        let place = 0;
        for (let i = 0; i < files.length; i += 1) {
          const uploaded = { ...(await waiting[i].promise) };
          if (activeChatRef.current !== destination) return;
          if (files[i].edits) uploaded.media_url = applyVideoEdits(uploaded.media_url, files[i].edits);
          await deliver({
            ...uploaded,
            content: i === captionAt ? originalContent.trim() : "",
            reply_to_id: i === 0 && replying?.id ? replying.id : undefined,
            metadata: albumId && isVisual(files[i]) ? { album: { id: albumId, i: place, n: visuals.length } } : undefined,
          });
          if (isVisual(files[i])) place += 1;
          sent = i + 1;
          report();
          if (i === captionAt) { setContent((value) => (value === typedContent ? "" : value)); setReplyTo((value) => (value === replying ? null : value)); }
          setPending((list) => list.filter((item) => item !== files[i]));
          URL.revokeObjectURL(files[i].preview);
        }
      } else {
        await deliver({
          content: originalContent.trim(),
          reply_to_id: replying?.id || undefined,
        });
      }
      if (activeChatRef.current !== destination) return;
      setContent((value) => (value === typedContent ? "" : value));
      setComposeMentions([]);
      setReplyTo((value) => (value === replying ? null : value));
      if (when) {
        setScheduleNote(`⏰ Programmé pour ${whenLabel(when)}`);
        setTimeout(() => setScheduleNote(""), 3500);
      }
    } catch (error) {
      if (activeChatRef.current === destination) setSendError(error.message || "Envoi impossible. Réessaie.");
    } finally {
      sendLockRef.current = false;
      setSending(false);
      setUploadState(null);
    }
  };

  const [reviewOpen, setReviewOpen] = useState(false);
  const visualPending = pending.filter((x) => ["image", "video"].includes(x.kind));
  const removePending = (gone) => {
    gone.forEach((x) => URL.revokeObjectURL(x.preview));
    setPending((list) => list.filter((x) => !gone.includes(x)));
  };
  const addFiles = (fileList) => {
    const all = Array.from(fileList || []);
    if (!all.length) return;
    const room = Math.max(0, MAX_FILES - pending.length);
    const files = all.slice(0, room);
    const problems = files.map(checkFile).filter(Boolean);
    if (problems.length) showToast(problems[0], "error");
    else if (all.length > room) showToast(`${MAX_FILES} photos au maximum par envoi.`, "error");
    const ok = files.filter((file) => !checkFile(file));
    const added = ok.map((file) => ({ file, kind: kindOf(file), preview: URL.createObjectURL(file) }));
    setPending((list) => [...list, ...added]);
    // Photos et vidéos : grand aperçu avec légende et bouton + (comme WhatsApp)
    if (added.some((x) => ["image", "video"].includes(x.kind))) setReviewOpen(true);
    else setTimeout(() => textInputRef.current?.focus(), 50);
  };

  // ✏️ Retoucher une photo ou une vidéo avant l'envoi
  const [editItem, setEditItem] = useState(null);
  const finishEdit = (result) => {
    const item = editItem;
    setEditItem(null);
    if (!item || !result) return;
    setPending((list) => list.map((entry) => {
      if (entry !== item) return entry;
      if (result.edits) return { ...entry, edits: result.edits };
      // la photo a changé : l'ancien envoi ne compte plus
      URL.revokeObjectURL(entry.preview);
      return { ...entry, uploaded: null, file: result.file, preview: URL.createObjectURL(result.file) };
    }));
  };

  // 😊 Emojis, GIF et stickers
  const [trayOpen, setTrayOpen] = useState(false);
  useBackClose(() => { setSearchOpen(false); setSearchQuery(""); }, searchOpen);
  useBackClose(() => setInviteOpen(false), Boolean(inviteOpen));
  const sendExpression = async (fields) => {
    try {
      await postMessage(fields);
    } catch (error) {
      showToast(error.message || "Envoi impossible.", "error");
    }
  };

  const pickAttachment = (id) => {
    setAttachOpen(false);
    if (id === "gallery") galleryRef.current?.click();
    else if (id === "camera") cameraRef.current?.click();
    else if (id === "document") docRef.current?.click();
    else if (id === "audio") audioRef.current?.click();
    else if (id === "poll") setPollOpen(true);
    else if (id === "location") shareLocation();
  };

  const sendPoll = async ({ question, options, multiple }) => {
    try {
      await postMessage({ type: "poll", content: question, metadata: { options, multiple } });
      return true;
    } catch (error) {
      showToast(error.message, "error");
      return false;
    }
  };

  const shareLocation = () => {
    if (!navigator.geolocation) {
      showToast("La localisation n’est pas disponible sur cet appareil.", "error");
      return;
    }
    showToast("Recherche de ta position…");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await postMessage({
            type: "location",
            content: "Position partagée",
            metadata: {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracy: position.coords.accuracy,
            },
          });
        } catch (error) {
          showToast(error.message, "error");
        }
      },
      () => showToast("Autorise la localisation pour ONVM dans les réglages du téléphone.", "error"),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const vote = async (msg, option) => {
    try {
      applyUpdate(await msgApi(`/${msg.id}/vote`, "POST", { option }));
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  /* ---------- Messagerie avancée ---------- */
  const msgApi = async (path, method, body = {}) => {
    const token = localStorage.getItem("token");
    const response = await fetch(
      `${apiUrl}/api/messages${path}?userId=${encodeURIComponent(currentUser.id)}`,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...body, userId: currentUser.id }),
      }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || "Action impossible.");
    return data;
  };

  const applyUpdate = (message) => {
    if (message?.id == null) return;
    setMessages((previous) =>
      previous.map((item) =>
        String(item.id) === String(message.id)
          ? normalizeMessage({ ...item, ...message, sender_id: message.sender_id ?? item.sender_id })
          : item
      )
    );
  };

  // Discussion ouverte : tout est lu (pastilles « 2 » remises à zéro)
  useEffect(() => {
    if (!currentUser?.id || !activeChatId) return undefined;
    const key = `${isGroup ? "g" : "c"}${isGroup ? currentGroupId : conversationId}`;
    let timer = null;
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        fetch(`${apiUrl}/api/conversations/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: currentUser.id, key }),
        })
          .then(() => window.dispatchEvent(new Event("onvm:read")))
          .catch(() => undefined);
      }, 600);
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", markRead);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId, messages.length, currentUser?.id]);

  // Coches bleues sans connexion directe : qui a ouvert la discussion et quand
  const [seenBy, setSeenBy] = useState([]);
  useEffect(() => {
    if (!currentUser?.id || !activeChatId) return undefined;
    const key = `${isGroup ? "g" : "c"}${isGroup ? currentGroupId : conversationId}`;
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetch(`${apiUrl}/api/conversations/seen/${key}?userId=${currentUser.id}`)
        .then((r) => (r.ok ? r.json() : []))
        .then((rows) => alive && Array.isArray(rows) && setSeenBy(rows))
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId, currentUser?.id]);

  const readersOf = (msg) => {
    const fromSocket = messageStatus.readers?.[String(msg.id)] || [];
    const at = new Date(msg.created_at || msg.timestamp || 0).getTime();
    if (!at) return fromSocket;
    const known = new Set(fromSocket.map((p) => String(p.user_id || p.id)));
    const extra = seenBy
      .filter((r) => !known.has(String(r.user_id)) && new Date(r.read_at).getTime() >= at - 2000)
      .map((r) => ({ user_id: r.user_id, username: r.username }));
    return extra.length ? [...fromSocket, ...extra] : fromSocket;
  };

  // Réactions à une même story qui se suivent : une seule carte « ×2 »
  const storyGroups = React.useMemo(() => {
    const heads = new Map();
    let head = null;
    messages.forEach((m) => {
      const meta = storyMeta(m);
      if (!meta || meta.action !== "reaction" || m.deleted) {
        head = null;
        return;
      }
      const items = Array.isArray(meta.points) && meta.points.length
        ? meta.points.map((p) => ({ emoji: meta.emoji || "❤️", x: p.x, y: p.y }))
        : [{ emoji: meta.emoji || "❤️", x: meta.x, y: meta.y }];
      if (head && head.storyId === meta.storyId && String(head.sender) === String(m.sender_id)) {
        heads.get(head.id).push(...items);
        return;
      }
      head = { id: String(m.id), storyId: meta.storyId, sender: m.sender_id };
      heads.set(head.id, items);
    });
    return heads;
  }, [messages]);

  // @mention : suggestions pendant la saisie (groupes)
  const [mentionQuery, setMentionQuery] = useState(null);
  const updateMention = (value, caret) => {
    if (!isGroup) return setMentionQuery(null);
    const before = value.slice(0, caret ?? value.length);
    const match = before.match(/(^|\s)@([\p{L}\p{N}_.-]*)$/u);
    setMentionQuery(match ? match[2].toLowerCase() : null);
  };
  const mentionOptions =
    mentionQuery === null
      ? []
      : groupMembers
          .filter((m) => String(m.id) !== String(currentUser.id) && m.username)
          .filter((m) => m.username.toLowerCase().includes(mentionQuery))
          .slice(0, 6);
  // Les noms choisis restent « Koffi » en gras dans la zone d'écriture,
  // et deviennent « @koffi » au moment de l'envoi.
  const [composeMentions, setComposeMentions] = useState([]);
  const pickMention = (name) => {
    const el = textInputRef.current;
    const picked = applyPick(content, el?.selectionStart ?? content.length, name);
    setContent(picked.text);
    setComposeMentions((list) => [...list, picked.mention]);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(picked.caret, picked.caret);
    });
  };
  const liveMentions = pruneMentions(content, composeMentions);

  // Partager un média du groupe en story : « publié par le groupe & moi »
  // 🔒 Cercle privé : rien ne sort du cercle (pas de partage en story)
  // 👑 Infos du cercle : privé, mode annonce, sourdine, règles à accepter
  const [groupMeta, setGroupMeta] = useState(null);
  const loadGroupMeta = useCallback(() => {
    if (!isGroup || !currentGroupId) { setGroupMeta(null); return; }
    const token = localStorage.getItem("token");
    fetch(`${apiUrl}/api/groups/${currentGroupId}/info`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setGroupMeta(g))
      .catch(() => {});
  }, [isGroup, currentGroupId]);
  useEffect(() => { setGroupMeta(null); loadGroupMeta(); }, [loadGroupMeta]);
  useEffect(() => {
    if (!isGroup) return undefined;
    const onSettings = ({ groupId } = {}) => { if (String(groupId) === String(currentGroupId)) loadGroupMeta(); };
    socket.on("group:settings", onSettings);
    return () => socket.off("group:settings", onSettings);
  }, [isGroup, currentGroupId, loadGroupMeta]);
  // la sourdine se termine toute seule
  const mutedUntil = groupMeta?.me?.mutedUntil ? new Date(groupMeta.me.mutedUntil) : null;
  useEffect(() => {
    if (!mutedUntil) return undefined;
    const left = mutedUntil.getTime() - Date.now();
    if (left <= 0) { loadGroupMeta(); return undefined; }
    const t = window.setTimeout(loadGroupMeta, Math.min(left + 1000, 2147483647));
    return () => window.clearTimeout(t);
  }, [groupMeta?.me?.mutedUntil, loadGroupMeta]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupPrivate = Boolean(groupMeta?.is_private);
  const myGroupRole = groupMeta?.me?.role || null;
  const isStaffHere = isGroup && (myGroupRole === "admin" || myGroupRole === "mod");
  const acceptRules = async () => {
    const token = localStorage.getItem("token");
    await fetch(`${apiUrl}/api/group-admin/${currentGroupId}/accept-rules`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => null);
    loadGroupMeta();
  };

  const canShareToStory = (msg) => !groupPrivate &&
    isGroup && !msg?.deleted && (msg?.media || (msg?.type === "voice" && msg?.voice_url) || ["text", "poll"].includes(msg?.type || "text"));
  const shareToStory = async (msg) => {
    setActionFor(null);
    const token = localStorage.getItem("token");
    const form = new FormData();
    form.append("userId", currentUser.id);
    form.append("sourceGroupId", currentGroupId);
    const kind = msg.type === "voice" ? "audio" : msg.type === "poll" ? "poll" : msg.media_type || (msg.media ? "image" : "text");
    if (kind === "poll") {
      // Le sondage du groupe devient un sondage interactif dans la story
      let meta = msg.metadata;
      if (typeof meta === "string") {
        try {
          meta = JSON.parse(meta);
        } catch {
          meta = null;
        }
      }
      const options = (meta?.options || []).slice(0, 4);
      if (options.length < 2) return showToast("Ce sondage ne peut pas aller en story.", "error");
      form.append("type", "text");
      form.append("background", "violet");
      form.append(
        "overlays",
        JSON.stringify([
          { id: `ov${Date.now()}`, kind: "poll", text: String(msg.content || "Sondage").slice(0, 120), options, x: 50, y: 50, rotate: 0 },
        ])
      );
    } else if (kind === "image" || kind === "video") {
      form.append("type", kind);
      form.append("mediaUrl", msg.media);
      if (msg.content) form.append("text", String(msg.content).replace(/<[^>]*>/g, " ").slice(0, 300));
    } else if (kind === "audio" || kind === "voice") {
      const url = msg.voice_url || msg.media;
      form.append("type", "text");
      form.append("background", "nuit");
      form.append("text", `🎵 ${chatUser?.username || "Le groupe"}`);
      form.append(
        "music",
        JSON.stringify({
          source: "onvm",
          id: `msg-${msg.id}`,
          title: msg.type === "voice" ? "Vocal du groupe" : msg.file_name || "Son du groupe",
          artist: authorName(msg),
          preview: url,
          start: 0,
          duration: Math.min(30, Number(msg.duration) || 30),
        })
      );
    } else if (msg.content) {
      form.append("type", "text");
      form.append("background", "violet");
      form.append("text", String(msg.content).replace(/<[^>]*>/g, " ").slice(0, 600));
    } else {
      return showToast("Ce message ne peut pas aller en story.", "error");
    }
    try {
      const r = await fetch(`${apiUrl}/api/stories`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Partage impossible.");
      showToast(`Partagé en story · ${chatUser?.username || "le groupe"} & toi`, "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const authorName = (msg) => {
    if (!msg) return "";
    if (Number(msg.sender_id) === Number(currentUser.id)) return "Toi";
    if (isGroup) {
      return (
        personName(
          groupMembers.find((member) => String(member.id) === String(msg.sender_id))?.username ||
            msg.username
        )
      );
    }
    return personName(chatUser?.username, "Contact");
  };

  const plainText = (msg) =>
    msg?.deleted
      ? "Message supprimé"
      : msg?.type === "voice"
      ? "Message vocal"
      : String(msg?.content || "").replace(/<[^>]*>/g, " ").trim() || (msg?.media ? "Photo ou vidéo" : "");

  const scrollToMessage = (messageId) => {
    const element = messagesViewportRef.current?.querySelector(`[data-receipt-id="${messageId}"]`);
    if (!element) {
      showToast("Ce message n’est plus chargé.");
      return;
    }
    stickBottomRef.current = false;
    element.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlightId(messageId);
    setTimeout(() => setHighlightId((value) => (value === messageId ? null : value)), 1500);
  };

  const startReply = (msg) => {
    setEditing(null);
    setReplyTo(msg);
    setActionFor(null);
    setTimeout(() => textInputRef.current?.focus(), 50);
  };

  const react = async (msg, emoji) => {
    setActionFor(null);
    const already = (msg.reactions || []).some((r) => r.emoji === emoji && Number(r.userId) === Number(currentUser.id));
    if (!already) burstEmoji(emoji);
    try {
      applyUpdate(await msgApi(`/${msg.id}/react`, "POST", { emoji }));
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const togglePin = async (msg) => {
    setActionFor(null);
    try {
      const updated = await msgApi(`/${msg.id}/pin`, "POST");
      applyUpdate(updated);
      showToast(updated.pinned ? "Message épinglé" : "Message désépinglé", "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const removeMessage = async (msg) => {
    setActionFor(null);
    try {
      applyUpdate(await msgApi(`/${msg.id}`, "DELETE"));
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const startEdit = (msg) => {
    setActionFor(null);
    setReplyTo(null);
    setEditing(msg);
    const decoded = decodeMentions(decodeSpoilers(plainText(msg)));
    setContent(decoded.text);
    setComposeMentions(decoded.mentions);
    setTimeout(() => textInputRef.current?.focus(), 50);
  };

  const saveEdit = async () => {
    const text = encodeSpoilers(encodeMentions(content, composeMentions).trim());
    if (!editing || !text) return;
    try {
      applyUpdate(await msgApi(`/${editing.id}`, "PUT", { content: text }));
      setEditing(null);
      setContent("");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const copyMessage = async (msg) => {
    setActionFor(null);
    try {
      await navigator.clipboard.writeText(plainText(msg));
      showToast("Message copié", "success");
    } catch {
      showToast("Copie impossible", "error");
    }
  };

  const forwardTo = async (target) => {
    try {
      await msgApi(`/${forwardFor.id}/forward`, "POST", target);
      return true;
    } catch (error) {
      showToast(error.message, "error");
      return false;
    }
  };

  // Appui long = actions ; glisser vers la droite = répondre
  const gestures = (msg) => ({
    onPointerDown: (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      const press = { id: msg.id, x: event.clientX, y: event.clientY, dx: 0, moved: false };
      press.timer = setTimeout(() => {
        if (pressRef.current === press && !press.moved) {
          press.opened = true;
          navigator.vibrate?.(12);
          setActionFor(msg);
        }
      }, 450);
      pressRef.current = press;
    },
    onPointerMove: (event) => {
      const press = pressRef.current;
      if (!press || press.id !== msg.id) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        press.moved = true;
        clearTimeout(press.timer);
      }
      if (dx > 0 && Math.abs(dy) < 30 && !msg.deleted) {
        press.dx = dx;
        event.currentTarget.style.transform = `translateX(${Math.min(dx, 80)}px)`;
      }
    },
    onPointerUp: (event) => {
      const press = pressRef.current;
      pressRef.current = null;
      if (!press) return;
      clearTimeout(press.timer);
      event.currentTarget.style.transform = "";
      if (press.dx > 60 && !msg.deleted) startReply(msg);
    },
    onPointerCancel: (event) => {
      const press = pressRef.current;
      pressRef.current = null;
      if (press) clearTimeout(press.timer);
      event.currentTarget.style.transform = "";
    },
    onContextMenu: (event) => {
      event.preventDefault();
      setActionFor(msg);
    },
  });

  const handleVoiceSent = (payload) => {
  if (!payload?.id) return;

  const audioMsg = normalizeMessage({
    ...payload,
    type: "voice",
    voice_url: payload.voice_url || payload.playUrl || payload.url,
    sender_id: payload.sender_id ?? payload.user_id ?? currentUser.id,
    conversation_id: payload.conversation_id ?? conversationId,
    group_id: currentGroupId,
    content: "",
    media: null,
  });

  setMessages((previous) => {
    const exists = previous.some(
      (message) => String(message.id) === String(audioMsg.id)
    );

    return exists ? previous : [...previous, audioMsg];
  });

  scrollToBottom();
};
  const groupReactions = (msg) => {
    const groups = new Map();
    (msg.reactions || []).forEach((reaction) => {
      const current = groups.get(reaction.emoji) || { emoji: reaction.emoji, count: 0, mine: false };
      current.count += 1;
      if (Number(reaction.userId) === Number(currentUser?.id)) current.mine = true;
      groups.set(reaction.emoji, current);
    });
    return [...groups.values()];
  };


  // Toutes les photos et vidéos de la discussion, dans l'ordre, pour la visionneuse
  const galleryFor = (open) => {
    const when = (date) => (date ? `${dayLabel(date)}, ${timeLabel(date)}` : "");
    let items = open.items;
    if (!items) {
      items = messages
        .filter((m) => !m.deleted && m.media && !["sticker", "gif"].includes(m.metadata?.kind) && ["image", "video"].includes(guessKind(m)))
        .map((m) => ({
          id: m.id, url: absUrl(m.media), kind: guessKind(m), msg: m, when: when(m.created_at),
          author: Number(m.sender_id) === Number(currentUser?.id) ? "Toi" : personName(authorName(m) || chatUser?.username || ""),
        }));
    }
    let start = items.findIndex((x) => (open.id ? String(x.id) === String(open.id) : x.url === open.url));
    if (start < 0) { items = [{ url: open.url, kind: open.kind || "image" }]; start = 0; }
    return { items, start };
  };

  // Dans un album, l'appui long vise la photo sous le doigt
  const albumTarget = useRef(null);
  const albumGestures = useCallback((list) => {
    const pick = (e) => {
      const id = e.target.closest?.("[data-album-id]")?.dataset.albumId;
      return list.find((m) => String(m.id) === id) || list[0];
    };
    const run = (name) => (e) => live.current.gestures(albumTarget.current || list[0])[name](e);
    return {
      onPointerDown: (e) => { albumTarget.current = pick(e); run("onPointerDown")(e); },
      onPointerMove: run("onPointerMove"),
      onPointerUp: run("onPointerUp"),
      onPointerCancel: run("onPointerCancel"),
      onContextMenu: (e) => { albumTarget.current = pick(e); run("onContextMenu")(e); },
    };
  }, []);

  // ⚡ La liste des messages n'est redessinée que si les messages changent,
  // pas à chaque lettre tapée (c'est ce qui rendait l'écriture lente).
  const live = useRef({});
  live.current = { gestures, scrollToMessage, vote, calls, retryBubble };
  const stableGestures = useCallback((msg) => ({
    onPointerDown: (e) => live.current.gestures(msg).onPointerDown(e),
    onPointerMove: (e) => live.current.gestures(msg).onPointerMove(e),
    onPointerUp: (e) => live.current.gestures(msg).onPointerUp(e),
    onPointerCancel: (e) => live.current.gestures(msg).onPointerCancel(e),
    onContextMenu: (e) => live.current.gestures(msg).onContextMenu(e),
  }), []);
  const messageList = React.useMemo(() => !currentUser?.id ? null : messages.map((msg, index) => {
          const sMeta = storyMeta(msg);
          const sGroup = storyGroups.get(String(msg.id));
          if (sMeta && sMeta.action === "reaction" && !sGroup) return null; // fusionnée dans la carte précédente
          const isOwn = Number(msg.sender_id) === Number(currentUser.id);

          // Album : la première photo dessine tout le groupe, les suivantes sont déjà dedans
          const key = albumKey(msg);
          let album = null;
          if (key) {
            if (albumKey(messages[index - 1]) === key) return null;
            let end = index + 1;
            while (end < messages.length && albumKey(messages[end]) === key) end += 1;
            if (end - index > 1) album = messages.slice(index, end);
          }
          const tail = album ? album[album.length - 1] : msg;
          const caption = album ? album.find((m) => m.content) : null;
          const reacted = album ? { ...msg, reactions: album.flatMap((m) => m.reactions || []) } : msg;

          // Message du cercle (bienvenue, sourdine, mode annonce) : au centre, pas dans une bulle
          if (msg.metadata?.kind === "system" && !msg.deleted) {
            const day = dayLabel(msg.created_at);
            const showDay = day && day !== dayLabel(messages[index - 1]?.created_at);
            return (
              <React.Fragment key={msg.id}>
                {showDay && <div className="onvm-day-sep"><span>{day}</span></div>}
                <div className={`onvm-sysmsg ${msg.metadata.welcome ? "is-welcome" : ""}`}>
                  <span>
                    {msg.content}
                    {msg.metadata.welcome && <small>Toi seul(e) vois ce message</small>}
                  </span>
                </div>
              </React.Fragment>
            );
          }

          // Appel : petite ligne centrée (manqué en rouge) + bouton Rappeler
          if (msg.type === "call") {
            let cm = msg.metadata;
            if (typeof cm === "string") {
              try {
                cm = JSON.parse(cm);
              } catch {
                cm = null;
              }
            }
            const video = cm?.callType === "video";
            const kind = video ? "vidéo" : "vocal";
            const status = cm?.status || "missed";
            const missed = !isOwn && status !== "completed";
            const label =
              status === "completed"
                ? msg.content || `Appel ${kind}`
                : isOwn
                  ? status === "declined"
                    ? `Appel ${kind} refusé`
                    : `Appel ${kind} sans réponse`
                  : `Appel ${kind} manqué`;
            const day = dayLabel(msg.created_at);
            const showDay = day && day !== dayLabel(messages[index - 1]?.created_at);
            return (
              <React.Fragment key={msg.id}>
                {showDay && <div className="onvm-day-sep"><span>{day}</span></div>}
                <div className={`onvm-call-log ${missed ? "is-missed" : ""}`}>
                  <span className="onvm-call-log__icon">{video ? "🎥" : "📞"}</span>
                  <span>
                    <b>{label}</b>
                    <small>{timeLabel(msg.created_at)}</small>
                  </span>
                  {!isGroup && calls?.startCall && (
                    <button type="button" onClick={() => live.current.calls.startCall(conversationId, video ? "video" : "audio")}>
                      Rappeler
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          }
          const day = dayLabel(msg.created_at);
          const showDay = day && day !== dayLabel(messages[index - 1]?.created_at);
          const sameAuthorAsPrevious =
            index > 0 &&
            !showDay &&
            messages[index - 1].metadata?.kind !== "system" &&
            String(messages[index - 1].sender_id) === String(msg.sender_id);
          const hasHtmlMedia =
            msg.content?.includes('<img') ||
            msg.content?.includes('<video') ||
            msg.content?.includes('<audio');

          return (
           <React.Fragment key={msg._k || msg.id}>
           {showDay && (
             <div className="onvm-day-sep">
               <span>{day}</span>
             </div>
           )}
           <div
  className={`mobile-message-row ${isOwn ? "sent" : "received"} ${
    String(highlightId) === String(msg.id) ? "is-highlight" : ""
  } ${sameAuthorAsPrevious ? "is-follow" : ""} ${
    msg.media || msg.type === "poll" || msg.type === "location" ? "has-rich" : ""
  } ${sGroup ? "is-story-card" : ""} ${
    ["sticker", "gif"].includes(msg.metadata?.kind) && !msg.deleted ? "is-sticker" : ""
  } ${!msg.media && !msg.deleted && msg.type === "text" && bigEmoji(msg.content) ? "is-bigemoji" : ""} ${
    groupReactions(reacted).length > 0 ? "has-rx" : ""
  } ${msg._k ? "is-flying" : msg._in ? "is-landing" : ""} ${msg._failed ? "is-failed" : ""}`}
  data-receipt-id={msg.id}
  data-receipt-incoming={!isOwn ? "true" : "false"}
  {...(msg._temp ? { onClick: () => msg._failed && live.current.retryBubble(msg) } : album ? albumGestures(album) : stableGestures(msg))}
>
             <div className="mobile-message-bubble">
  {isGroup && !isOwn && !sameAuthorAsPrevious && (
    <strong className="group-message-author">
      {groupMembers.find(
        (member) => String(member.id) === String(msg.sender_id)
      )?.username || "Membre"}
    </strong>
  )}

  {msg.forwarded && !msg.deleted && <span className="onvm-msg-flag">Transféré</span>}

  {msg.reply_to && !msg.deleted && (
    <button
      type="button"
      className="onvm-msg-quote"
      onClick={(event) => {
        event.stopPropagation();
        live.current.scrollToMessage(msg.reply_to.id);
      }}
    >
      <strong>
        {Number(msg.reply_to.sender_id) === Number(currentUser.id)
          ? "Toi"
          : msg.reply_to.username || "Message"}
      </strong>
      <span>{msg.reply_to.text}</span>
    </button>
  )}

  {msg.deleted && <span className={`onvm-msg-deleted ${msg.deleted_by_admin ? "is-admin" : ""}`}>{msg.deleted_by_admin ? "🚫 Message supprimé par un admin" : "Message supprimé"}</span>}

  {sGroup && !msg.deleted && (
    <StoryReactionCard
      meta={sMeta}
      emojis={sGroup}
      ownStory={!isOwn}
      senderName={isOwn ? "Tu" : authorName(msg)}
      currentUser={currentUser}
    />
  )}

  {sMeta && sMeta.action !== "reaction" && !msg.deleted && (
    <StoryQuote meta={sMeta} ownStory={!isOwn} currentUser={currentUser} />
  )}

  {album && <MediaAlbum messages={album} own={isOwn} highlightId={highlightId} onOpen={setViewer} />}
  {caption && (
    <div className="message-html">
      <Translatable text={String(caption.content)} compact>
        <MessageContent content={caption.content} toAbs={toAbs} me={isGroup ? currentUser.username : null} />
      </Translatable>
    </div>
  )}

  {!album && msg.content && !sGroup && !msg.deleted && !["poll", "location"].includes(msg.type) && (
                  <div className="message-html">
                    <Translatable text={String(msg.content).replace(/<[^>]*>/g, " ")} compact>
                      <MessageContent content={msg.content} toAbs={toAbs} me={isGroup ? currentUser.username : null} />
                    </Translatable>
                    {msg.edited && <span className="onvm-msg-edited">modifié</span>}
                  </div>
                )}

                {msg.type === 'voice' && msg.voice_url && (
                  <VoiceMessageBubble src={msg.voice_url} isOwn={isOwn} />
                )}

                {!album && <MessageBody
                  msg={msg}
                  currentUserId={currentUser.id}
                  onVote={(m, o) => live.current.vote(m, o)}
                  onOpenMedia={setViewer}
                />}

                {hasHtmlMedia && (
  <span className="story-message-label">Story</span>
)}

<span className="onvm-msg-time">{msg._failed ? "Non envoyé · toucher pour réessayer" : timeLabel(tail.created_at)}</span>
{msg._temp && !msg._failed && <span className="onvm-message-receipt is-leaving" aria-label="Envoi en cours"><i /></span>}
{isOwn &&
  Number.isSafeInteger(Number(tail.id)) &&
  Number(tail.id) > 0 && (
    <MessageReceipt
      messageId={tail.id}
      readers={{ [String(tail.id)]: readersOf(tail) }}
      isGroup={isGroup}
    />
  )}
              {groupReactions(reacted).length > 0 && (
                <div className="onvm-msg-reactions">
                  {(() => {
                    const list = groupReactions(reacted);
                    const total = list.reduce((sum, r) => sum + r.count, 0);
                    const mine = list.some((r) => r.mine);
                    return (
                      <button
                        type="button"
                        className={mine ? "is-mine" : ""}
                        aria-label={`Réactions : ${list.map((r) => `${r.emoji} ${r.count}`).join(", ")}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          const first = list.find((r) => r.mine) || list[0];
                          burstEmoji(first.emoji);
                          setActionFor(album ? album.find((m) => m.reactions?.length) || msg : msg);
                        }}
                      >
                        {list.slice(0, 3).map((r) => <Animoji key={r.emoji} e={r.emoji} size={18} />)}
                        {total > 1 && <b>{total}</b>}
                      </button>
                    );
                  })()}
                </div>
              )}
              </div>
            </div>
           </React.Fragment>
          );
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, storyGroups, highlightId, groupMembers, isGroup, currentUser?.id, currentUser?.username, albumGestures, messageStatus, seenBy, chatUser, conversationId, Boolean(calls?.startCall)]
  );

  if (!currentUser?.id) {
    return (
      <div className="chat-page mobile-chat-page onvm-chat-refined">
        <div className="chat-empty-state">
          Vous devez être connecté pour accéder à la messagerie.
        </div>
      </div>
    );
  }

  const title = isGroup
    ? chatUser?.username || ""
    : chatUser?.username ? personName(chatUser.username) : "";

  const pinnedMessages = messages.filter((msg) => msg.pinned && !msg.deleted);
  const pinnedShown = pinnedMessages.length
    ? pinnedMessages[(pinnedMessages.length - 1 - (pinIndex % pinnedMessages.length) + pinnedMessages.length) % pinnedMessages.length]
    : null;

  const searchTerm = searchQuery.trim().toLowerCase();
  const searchMatches = searchTerm
    ? messages.filter((msg) => !msg.deleted && plainText(msg).toLowerCase().includes(searchTerm))
    : [];

  const goToMatch = (step) => {
    if (!searchMatches.length) return;
    const next = (searchIndex + step + searchMatches.length) % searchMatches.length;
    setSearchIndex(next);
    scrollToMessage(searchMatches[searchMatches.length - 1 - next].id);
  };

  return (
    <div className="chat-page mobile-chat-page onvm-chat-refined onvm-chat-v3" ref={pageRef}>
      <header className="mobile-chat-header">
        <button
          type="button"
          className="chat-header-icon"
          onClick={() => navigate(-1)}
          aria-label="Retour"
        >
          <FaArrowLeft />
        </button>

        <div
          className="chat-header-profile is-clickable"
          role="button"
          tabIndex={0}
          aria-label="Voir les infos de la discussion"
          onClick={() => setInfoOpen(true)}
          onKeyDown={(event) => event.key === "Enter" && setInfoOpen(true)}
        >

          <div className="chat-avatar-stack">
  {isGroup && chatUser?.profilePicture ? (
    <ProfileAvatar src={chatUser.profilePicture} name={title} size={40} />
  ) : isGroup && groupMembers.length > 0 ? (
    groupMembers.slice(0, 3).map((member) => (
      <ProfileAvatar
        key={member.id}
        src={member.profilePicture}
        name={personName(member.username)}
        size={30}
        className="onvm-chat-member-avatar"
      />
    ))
  ) : (
    <span className="onvm-avatar-presence">
      <ProfileAvatar
        src={chatUser?.profilePicture}
        name={title}
        size={38}
      />
      {(presence.online ||
        (messageStatus.available &&
          messageStatus.onlineUserIds.some(
            (uid) => Number(uid) !== Number(currentUser.id)
          ))) && <i className="onvm-online-dot" aria-label="En ligne" />}
    </span>
  )}
</div>
         <div className="chat-header-text">
  <strong>{title || <span className="onvm-name-wait" aria-label="Chargement" />}{!isGroup && chatUser?.id && <VerifiedBadge userId={chatUser.id} />}</strong>
<small
  className={`onvm-presence ${
    Object.keys(typingUsers).length > 0 ||
    (!isGroup && presence.online) ||
    (messageStatus.available &&
    messageStatus.onlineUserIds.some(
      (id) => Number(id) !== Number(currentUser.id)
    ))
      ? "is-online"
      : ""
  }`}
  role="status"
>
  {Object.keys(typingUsers).length > 0
    ? isGroup
      ? `${Object.values(typingUsers).join(", ")} écrit…`
      : "en train d’écrire…"
    : !isGroup
    ? presence.online ||
      (messageStatus.available &&
        messageStatus.onlineUserIds.some(
          (id) => Number(id) !== Number(currentUser.id)
        ))
      ? "En ligne"
      : presence.known
        ? lastSeenLabel(presence.lastSeen)
        : ""
    : !messageStatus.available
    ? "Discussion de groupe"
    : isGroup
      ? `${
          messageStatus.onlineUserIds.filter(
            (id) => Number(id) !== Number(currentUser.id)
          ).length
        } autre(s) membre(s) en ligne`
      : messageStatus.onlineUserIds.some(
          (id) => Number(id) !== Number(currentUser.id)
        )
        ? "En ligne"
        : "Hors ligne"}
</small>
  {isGroup && groupMembers.length > 0 && (
    <span>{`${groupMembers.length} membre${groupMembers.length > 1 ? "s" : ""}`}</span>
  )}


</div>
        </div>

        <div className="chat-header-actions">
        {isGroup && (
          <button
            type="button"
            className="chat-header-icon"
            onClick={() => setInviteOpen(true)}
            aria-label="Inviter des amis dans le cercle"
            title="Inviter des amis"
          >
            <FiUserPlus />
          </button>
        )}
        {!isGroup && (<>
        <button
  type="button"
  className="chat-header-icon"
  disabled={isGroup}
  onClick={() => calls.startCall(conversationId, "audio")}
  aria-label="Appeler en vocal"
  title={isGroup ? "Appels de groupe non disponibles" : "Appel vocal"}
>
  <FaPhone />
</button>

<button
  type="button"
  className="chat-header-icon"
  disabled={isGroup}
  onClick={() => calls.startCall(conversationId, "video")}
  aria-label="Appeler en vidéo"
  title={isGroup ? "Appels de groupe non disponibles" : "Appel vidéo"}
>
  <FaVideo />
</button>
        </>)}

          <button
            type="button"
            className="chat-header-icon"
            aria-label="Rechercher dans la discussion"
            aria-pressed={searchOpen}
            onClick={() => {
              setSearchOpen((open) => !open);
              setSearchQuery("");
              setSearchIndex(0);
            }}
          >
            <FiSearch />
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="onvm-chat-search">
          <input
            autoFocus
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setSearchIndex(0);
            }}
            onKeyDown={(event) => event.key === "Enter" && goToMatch(event.shiftKey ? -1 : 1)}
            placeholder="Rechercher dans la discussion"
            aria-label="Rechercher dans la discussion"
          />
          {searchTerm && (
            <small>
              {searchMatches.length ? `${searchIndex + 1}/${searchMatches.length}` : "0 résultat"}
            </small>
          )}
          <button type="button" aria-label="Résultat précédent" onClick={() => goToMatch(1)}>
            <FiChevronUp />
          </button>
          <button type="button" aria-label="Résultat suivant" onClick={() => goToMatch(-1)}>
            <FiChevronDown />
          </button>
        </div>
      )}

      {pinnedShown && !searchOpen && (
        <button
          type="button"
          className="onvm-chat-pinned"
          onClick={() => {
            scrollToMessage(pinnedShown.id);
            setPinIndex((value) => value + 1);
          }}
        >
          <strong>
            Épinglé{pinnedMessages.length > 1 ? ` (${pinnedMessages.length})` : ""}
          </strong>
          <span>{plainText(pinnedShown)}</span>
        </button>
      )}

      

     <main
  className="mobile-chat-messages"
  ref={messagesViewportRef}
  onScroll={(event) => {
    const el = event.currentTarget;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJump(gap > 400);
    // on remonte pour lire : on ne force plus le bas ; revenu en bas : on suit à nouveau.
    // Une photo qui se charge agrandit la page : ça ne compte pas comme « remonter ».
    if (gap < 80) stickBottomRef.current = true;
    else if (Date.now() - touchedAt.current < 1200) stickBottomRef.current = false;
  }}
  onTouchMove={() => { touchedAt.current = Date.now(); }}
  onWheel={() => { touchedAt.current = Date.now(); }}
  onPointerDown={() => { touchedAt.current = Date.now(); }}
>
        {!loaded && messages.length === 0 && (
          <div className="onvm-chat-skel" role="status" aria-label="Chargement des messages">
            {slow && <small>Connexion lente, on réessaie…</small>}
            <i style={{ width: "58%", height: 58 }} /><i className="is-me" style={{ width: "44%" }} /><i style={{ width: "34%" }} />
            <i className="is-me" style={{ width: "62%", height: 58 }} /><i style={{ width: "48%" }} />
          </div>
        )}
        {request?.state === "pending" && <RequestIntro user={chatUser} conversationId={conversationId} onProfile={(uid) => navigate(`/profile/${uid}`)} />}
        {loaded && messages.length === 0 && isGroup && groupMembers.length <= 1 && (
          <CircleInvite compact groupId={currentGroupId} groupName={chatUser?.username} currentUser={currentUser} />
        )}

        {loaded && messages.length === 0 && !(isGroup && groupMembers.length <= 1) && (
          <div className="chat-empty-state">
            Aucun message pour le moment.
            <span>Commence la discussion.</span>
          </div>
        )}

        {messageList}
        {Object.keys(typingUsers).length > 0 && (
          <div className="mobile-message-row received is-landing"><div className="mobile-message-bubble onvm-typing-bubble" aria-label="En train d’écrire"><Dots /></div></div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {showJump && (
        <button type="button" className="onvm-jump" aria-label="Aller aux derniers messages" onClick={scrollToBottom}>
          <FiJump />
        </button>
      )}

      {editItem && (
        <MediaEditor
          file={editItem.file}
          edits={editItem.edits}
          onCancel={() => setEditItem(null)}
          onDone={finishEdit}
        />
      )}
      {reviewOpen && !sending && visualPending.length > 0 && (
        <MediaComposer
          items={visualPending}
          caption={content}
          setCaption={setContent}
          to={chatUser?.username}
          onAdd={() => galleryRef.current?.click()}
          onEdit={setEditItem}
          onRemove={(item) => removePending([item])}
          onSend={() => { setReviewOpen(false); handleSend(); }}
          onSchedule={() => { setReviewOpen(false); setScheduleOpen(true); }}
          onClose={() => { setReviewOpen(false); removePending(visualPending); }}
        />
      )}
      {trayOpen && (
        <ExpressionTray
          initialTab="stickers"
          onClose={() => setTrayOpen(false)}
          onEmoji={(e) => setContent((c) => c + e)}
          onGif={(g) => { setTrayOpen(false); sendExpression({ content: "", media_url: g.url, media_type: "image", metadata: JSON.stringify({ kind: "gif" }) }); }}
          onSticker={(st) => {
            if (st.emoji) sendExpression({ content: st.emoji });
            else sendExpression({ content: "", media_url: st.url, media_type: "image", metadata: JSON.stringify({ kind: "sticker" }) });
          }}
        />
      )}
      {pending.length > 0 && (
        <div className="onvm-pending">
          {pending.map((item) => (
            <div key={item.preview} className={`onvm-pending__item is-${item.kind}`}>
              {item.kind === "image" ? (
                <img src={item.preview} alt="" onClick={() => !sending && setReviewOpen(true)} />
              ) : item.kind === "video" ? (
                <video src={item.preview} muted preload="metadata" />
              ) : (
                <span className="onvm-pending__file">
                  {item.kind === "audio" ? <FiMusic /> : <FiFileText />}
                  <small>{item.file.name}</small>
                  <small>{formatSize(item.file.size)}</small>
                </span>
              )}
              {!sending && ["image", "video"].includes(item.kind) && (
                <button type="button" className="onvm-pending__edit" aria-label="Retoucher" onClick={() => setEditItem(item)}>
                  ✏️
                </button>
              )}
              {item.edits && <span className="onvm-pending__badge">✂️ {Math.round(item.edits.end - item.edits.start)} s</span>}
              {!sending && (
                <button
                  type="button"
                  aria-label="Retirer"
                  onClick={() => {
                    URL.revokeObjectURL(item.preview);
                    setPending((list) => list.filter((entry) => entry !== item));
                  }}
                >
                  <FaTimes />
                </button>
              )}
            </div>
          ))}
          {uploadState && (
            <div className="onvm-pending__progress" role="status">
              <span style={{ width: `${uploadState.percent}%` }} />
              <small>
                Envoi {uploadState.total > 1 ? `${uploadState.index + 1} sur ${uploadState.total}, ` : ""}{uploadState.percent} %
              </small>
            </div>
          )}
        </div>
      )}

      {scheduledCount > 0 && (
        <button type="button" className="sch-bar" onClick={() => navigate(`/programmes?target=${chatKey}`)}>
          ⏰ {scheduledCount} message{scheduledCount > 1 ? "s" : ""} programmé{scheduledCount > 1 ? "s" : ""}
          <span>Voir ›</span>
        </button>
      )}
      {scheduleNote && <p className="sch-bar" role="status" style={{ cursor: "default" }}>{scheduleNote}</p>}
      {scheduleOpen && (
        <ScheduleSheet
          what="ce message"
          onClose={() => setScheduleOpen(false)}
          onConfirm={async (date) => {
            setScheduleOpen(false);
            signalTyping(false);
            await handleSend(date);
          }}
        />
      )}
      {sendError && (
  <p className="chat-send-error" role="alert">
    {sendError}
  </p>
)}

{(replyTo || editing) && (
  <div className="onvm-compose-context">
    <div>
      <strong>{editing ? "Modifier le message" : `Réponse à ${authorName(replyTo)}`}</strong>
      <span>{plainText(editing || replyTo)}</span>
    </div>
    <button
      type="button"
      aria-label="Annuler"
      onClick={() => {
        if (editing) setContent("");
        setEditing(null);
        setReplyTo(null);
      }}
    >
      <FaTimes />
    </button>
  </div>
)}

{actionFor && (
  <MessageActions
    message={{
      ...actionFor,
      reactions: (actionFor.reactions || []).map((reaction) => ({
        ...reaction,
        mine: Number(reaction.userId) === Number(currentUser.id),
      })),
    }}
    isOwn={Number(actionFor.sender_id) === Number(currentUser.id)}
    canModerate={isStaffHere && Number(actionFor.sender_id) !== Number(currentUser.id)}
    canPin={!isGroup || isStaffHere}
    onClose={() => setActionFor(null)}
    onReact={(emoji) => react(actionFor, emoji)}
    onReply={() => startReply(actionFor)}
    onForward={() => {
      setForwardFor(actionFor);
      setActionFor(null);
    }}
    onCopy={() => copyMessage(actionFor)}
    onPin={() => togglePin(actionFor)}
    onEdit={() => startEdit(actionFor)}
    onDelete={() => removeMessage(actionFor)}
    onShareStory={canShareToStory(actionFor) ? () => shareToStory(actionFor) : null}
  />
)}

{forwardFor && (
  <ForwardSheet
    userId={currentUser.id}
    onPick={forwardTo}
    onClose={() => setForwardFor(null)}
  />
)}

<input ref={galleryRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
<input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
<input ref={docRef} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
<input ref={audioRef} type="file" accept="audio/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />

{request ? (
  <RequestPanel
    state={request.state}
    name={chatUser?.username ? personName(chatUser.username) : "Cette personne"}
    onAnswer={async (action) => {
      try {
        await answerRequest(conversationId, action);
      } catch (error) {
        showToast(error.message, "error");
        return;
      }
      if (action === "accept") { setRequest(null); burstEmoji("💜"); showToast("Vous pouvez discuter", "success"); }
      else if (action === "unblock") { setRequest(null); showToast("Personne débloquée", "success"); }
      else { showToast(action === "block" ? "Personne bloquée" : "Demande refusée", "success"); navigate(-1); }
    }}
  />
) : isGroup && groupMeta && groupMeta.me && !groupMeta.me.canPost && !groupMeta.me.needsRules ? (
  <footer className="onvm-chat-locked">
    {groupMeta.me.mutedUntil ? (
      <>
        <MuteRing until={groupMeta.me.mutedUntil} />
        <span><b>Tu es en sourdine</b> jusqu’à {new Date(groupMeta.me.mutedUntil).toLocaleString("fr-FR", { weekday: new Date(groupMeta.me.mutedUntil) - Date.now() > 86400000 ? "short" : undefined, hour: "2-digit", minute: "2-digit" })}. Tu peux lire et réagir, pas écrire.</span>
      </>
    ) : (
      <>
        <span className="onvm-chat-locked__ic">📣</span>
        <span><b>Seuls les admins peuvent écrire.</b> Tu peux réagir aux messages ❤️</span>
      </>
    )}
  </footer>
) : (
<>
<HidePreview value={content} />
<footer className="mobile-chat-input-bar onvm-composer">
        {mentionQuery !== null && (mentionOptions.length > 0 || "tous".startsWith(mentionQuery)) && (
          <div className="onvm-mention-list" role="listbox" aria-label="Mentionner">
            {"tous".startsWith(mentionQuery) && (
              <button type="button" className="is-all" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention("tous")}>
                <span>@</span>
                <span>
                  <b>@tous</b>
                  <small>Mentionner tout le groupe</small>
                </span>
              </button>
            )}
            {mentionOptions.map((m) => (
              <button key={m.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention(m.username)}>
                <ProfileAvatar src={m.profilePicture} name={m.username} size={34} />
                <span>
                  <b>{m.username}</b>
                  <small>@{m.username}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={`onvm-composer__plus ${attachOpen ? "is-open" : ""}`}
          onClick={() => setAttachOpen((open) => !open)}
          aria-label="Joindre un fichier, un sondage ou une position"
          disabled={Boolean(editing)}
        >
          <FiPlus />
        </button>

        <div className="onvm-composer__field onvm-mention-field">
          {liveMentions.length > 0 && <MentionMirror text={content} mentions={liveMentions} inputRef={textInputRef} />}
          <textarea
            ref={textInputRef}
            className={`mobile-chat-text-input ${liveMentions.length ? "has-mentions" : ""}`}
            rows={1}
            placeholder={editing ? "Modifier le message…" : pending.length ? "Ajouter une légende…" : "Message"}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              updateMention(e.target.value, e.target.selectionStart);
              autoGrow(e.target, { max: 140 });
              signalTyping(Boolean(e.target.value.trim()));
            }}
            onBlur={() => signalTyping(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                signalTyping(false);
                handleSend();
              }
            }}
          />
          {content.trim() && (
            <HideButton className="onvm-composer__smile" value={content} getInput={() => textInputRef.current} onChange={setContent} />
          )}
          {!editing && (
            <button
              type="button"
              className={`onvm-composer__smile ${trayOpen ? "is-on" : ""}`}
              aria-label="Emojis, GIF et stickers"
              onClick={() => setTrayOpen((v) => !v)}
            >
              😊
            </button>
          )}
          {!content.trim() && !pending.length && !editing && (
            <button type="button" className="onvm-composer__cam" aria-label="Prendre une photo" onClick={() => cameraRef.current?.click()}>
              <FiCamera />
            </button>
          )}
        </div>

        {content.trim() || pending.length || editing ? (
          <button
            type="button"
            className="chat-send-btn onvm-composer__send"
            onMouseDown={(e) => e.preventDefault()} // le clavier reste ouvert
            onPointerDown={() => {
              heldRef.current = false;
              clearTimeout(holdTimerRef.current);
              if (editing) return;
              holdTimerRef.current = setTimeout(() => {
                heldRef.current = true;
                try { navigator.vibrate?.(15); } catch { /* pas de vibreur */ }
                setScheduleOpen(true);
              }, 500);
            }}
            onPointerUp={() => clearTimeout(holdTimerRef.current)}
            onPointerLeave={() => clearTimeout(holdTimerRef.current)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (heldRef.current) { heldRef.current = false; return; }
              signalTyping(false);
              handleSend();
            }}
            disabled={sending || (!content.trim() && (!pending.length || Boolean(editing)))}
            aria-label="Envoyer"
          >
            <FaPaperPlane />
          </button>
        ) : (
          <VoiceNoteButton
            key={activeChatId}
            chatId={activeChatId}
            groupId={currentGroupId}
            currentUser={currentUser}
            onSent={handleVoiceSent}
          />
        )}
      </footer>
</>
)}
{isGroup && groupMeta?.me?.needsRules && (
  <RulesSheet name={groupMeta.name} rules={groupMeta.rules || []} onAccept={acceptRules} />
)}

      {inviteOpen && (
        <div className="onvm-sheet__backdrop" onClick={() => setInviteOpen(false)} role="presentation">
          <div className="onvm-sheet onvm-invite-sheet" role="dialog" aria-label="Inviter des amis" onClick={(e) => e.stopPropagation()}>
            <span className="onvm-sheet__grip" aria-hidden="true" />
            <CircleInvite compact groupId={currentGroupId} groupName={chatUser?.username} currentUser={currentUser} />
          </div>
        </div>
      )}
      {attachOpen && <AttachSheet onPick={pickAttachment} onClose={() => setAttachOpen(false)} />}
      {pollOpen && <PollSheet onSend={sendPoll} onClose={() => setPollOpen(false)} />}
      {infoOpen && (
        <ChatInfo
          isGroup={isGroup}
          groupId={currentGroupId}
          conversationId={conversationId}
          chatUser={chatUser}
          currentUser={currentUser}
          onClose={() => setInfoOpen(false)}
          onOpenMedia={setViewer}
          onSearch={() => setSearchOpen(true)}
          onGroupUpdated={(group) =>
            setChatUser((user) => ({ ...user, username: group.name, profilePicture: group.profile_photo }))
          }
        />
      )}
      {viewer && (
        <MediaGallery
          key={viewer.url}
          {...galleryFor(viewer)}
          onReply={(msg) => { setViewer(null); setInfoOpen(false); startReply(msg); }}
          onForward={(msg) => { setViewer(null); setForwardFor(msg); }}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  );
};

// Une discussion = un écran neuf (rien ne reste de la précédente)
export default function Chat(props) {
  const { id, groupId } = useParams();
  return <ChatScreen key={groupId ? `g${groupId}` : `c${id}`} {...props} />;
}

// 🚪 Demande de message : qui est cette personne ?
function RequestIntro({ user, conversationId, onProfile }) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let alive = true;
    fetchRequests(conversationId).then((l) => alive && setInfo(l[0] || null)).catch(() => undefined);
    return () => { alive = false; };
  }, [conversationId]);
  const facts = [info?.commune, info && `${info.posts} publication${info.posts > 1 ? "s" : ""}`].filter(Boolean).join(" · ");
  const names = info?.mutual_names || [];
  const more = (info?.mutual || 0) - names.length;
  return (
    <button type="button" className="onvm-ask-intro" onClick={() => user?.id && onProfile(user.id)}>
      <InboxAvatar source={user?.profilePicture} />
      <b>{user?.username ? personName(user.username) : ""}</b>
      <small>{facts}</small>
      {info && <small>{names.length ? `Suivi par ${names.map((n) => personName(n)).join(", ")}${more > 0 ? ` et ${more} autre${more > 1 ? "s" : ""}` : ""}` : mutualLabel(0)}</small>}
    </button>
  );
}

function RequestPanel({ state, name, onAnswer }) {
  const [busy, setBusy] = useState(false);
  const go = async (action) => { setBusy(true); await onAnswer(action); setBusy(false); };
  if (state === "blocked") {
    return (
      <footer className="onvm-ask-panel is-blocked">
        <span>Tu as bloqué {name}.</span>
        <button type="button" disabled={busy} onClick={() => go("unblock")}>Débloquer</button>
      </footer>
    );
  }
  return (
    <footer className="onvm-ask-panel">
      <b>{name} veut discuter avec toi</b>
      <p>La personne ne saura pas que tu as lu tant que tu n’as pas accepté.</p>
      <button type="button" className="is-main" disabled={busy} onClick={() => go("accept")}>Accepter</button>
      <div>
        <button type="button" disabled={busy} onClick={() => go("refuse")}>Refuser</button>
        <button type="button" className="is-block" disabled={busy} onClick={() => go("block")}>Bloquer</button>
      </div>
    </footer>
  );
}

// ⏳ Petit cercle qui montre le temps de sourdine restant
function MuteRing({ until }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);
  const end = new Date(until).getTime();
  const total = Math.max(60000, end - (end - 3600000 > now ? now : end - 3600000));
  const left = Math.max(0, end - now);
  const pct = Math.round(100 - Math.min(100, (left / total) * 100));
  return (
    <span className="onvm-mute-ring" style={{ background: `conic-gradient(#7c5cff 0 ${pct}%, #ece9f6 ${pct}% 100%)` }}>
      <span>🔇</span>
    </span>
  );
}

// 📜 Règles du cercle à accepter avant d'écrire
function RulesSheet({ name, rules, onAccept }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="onvm-rules">
      <div className="onvm-rules__sheet" role="dialog" aria-label="Règles du cercle">
        <div className="onvm-rules__grab" />
        <h3>📜 Les règles {name ? `de ${name}` : "du cercle"}</h3>
        <p>Avant d’écrire, lis et accepte ces règles :</p>
        <ol>
          {rules.map((r, i) => <li key={i} style={{ animationDelay: `${0.1 + i * 0.08}s` }}><i>{i + 1}</i>{r}</li>)}
        </ol>
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onAccept(); setBusy(false); }}>
          {busy ? "…" : "J’accepte et je rejoins"}
        </button>
      </div>
    </div>
  );
}
