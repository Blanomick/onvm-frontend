import React, { useEffect, useState, useRef } from 'react';
import io from 'socket.io-client';
import {
  FiArrowLeft as FaArrowLeft,
  FiImage as FaImage,
 
  FiSend as FaPaperPlane,
  FiPhone as FaPhone,
  FiVideo as FaVideo,
  FiSearch,
  FiChevronUp,
  FiChevronDown,
  FiX as FaTimes,
} from "react-icons/fi";
import {
  useMessageStatus,
  MessageReceipt,
} from "./MessagingProvider";
import ProfileAvatar from "./ProfileAvatar";
import { useNavigate, useParams } from 'react-router-dom';

import VoiceMessageBubble from './VoiceMessageBubble';
import MessageContent from './MessageContent';
import { VoiceNoteButton, useCalls } from "./calls";
import './Chat.css';
import MessageActions from './chat/MessageActions';
import ForwardSheet from './chat/ForwardSheet';
import './chat/ChatExtras.css';
import { showToast } from '../utils/toast';

const apiUrl = process.env.REACT_APP_API_URL;
const socketUrl = process.env.REACT_APP_WEBSOCKET_URL || apiUrl;

if (!apiUrl) {
  console.error("❌ REACT_APP_API_URL manquant !");
}

const socket = io(socketUrl, {
  transports: ["websocket", "polling"],
  withCredentials: true,
});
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

const Chat = ({ currentUser }) => {
  const navigate = useNavigate();
  const calls = useCalls();
const fileInputRef = useRef(null);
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

  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState('');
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
  const [media, setMedia] = useState(null);
  const [chatUser, setChatUser] = useState(null);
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
const messageStatus = useMessageStatus({
  isGroup,
  chatId: isGroup ? currentGroupId : conversationId,
  currentUserId: currentUser?.id,
  messages,
  viewportRef: messagesViewportRef,
});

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

      return exists ? previous : [...previous, msg];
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

  if (socket.connected) {
    joinChat();
  }

  return () => {
    socket.off("connect", joinChat);
    socket.off("chat:message", handleIncomingMessage);
    socket.off("chat:typing", handleTyping);
    socket.off("chat:update", handleUpdate);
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

      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Chargement impossible : ${response.status}`);
      }

      const data = await response.json();
      const items = Array.isArray(data) ? data : data.messages;

      if (!Array.isArray(items)) {
        throw new Error("Réponse de messagerie invalide.");
      }

      if (!active) return;

      setMessages(
        items.map((message) =>
          normalizeMessage({
            ...message,
            sender_id: message.sender_id ?? message.user_id,
          })
        )
      );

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
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handlePickMedia = () => {
    fileInputRef.current?.click();
  };

  const handleMediaChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setMedia(file);
  };


  const handleSend = async () => {
  if (editing) {
    saveEdit();
    return;
  }
  if (
    sendLockRef.current ||
    !currentUser?.id ||
    (!content.trim() && !media)
  ) {
    return;
  }

  sendLockRef.current = true;
  setSending(true);
  setSendError("");

  const originalContent = content;
  const selectedMedia = media;
  const destination = activeChatId;

  const formData = new FormData();

  if (isGroup) {
    formData.append("group_id", currentGroupId);
  } else {
    formData.append("conversation_id", conversationId);
  }

  formData.append("sender_id", currentUser.id);
  formData.append("content", originalContent.trim());
  const replying = replyTo;
  if (replying?.id) formData.append("reply_to_id", replying.id);

  if (selectedMedia) {
    formData.append("media", selectedMedia);
  }

  try {
    const token = localStorage.getItem("token");

    const response = await fetch(`${apiUrl}/api/messages/send`, {
      method: "POST",
      headers: token
        ? { Authorization: `Bearer ${token}` }
        : {},
      body: formData,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        data?.error || "Le message n’a pas pu être envoyé."
      );
    }

    if (data?.id == null) {
      throw new Error("Le serveur n’a pas confirmé le message.");
    }

    // L’utilisateur peut avoir changé de discussion pendant l’envoi.
    if (activeChatRef.current !== destination) {
      return;
    }

    const savedMessage = normalizeMessage({
      ...data,
      sender_id: data.sender_id ?? data.user_id,
    });

    // Socket.IO peut avoir déjà transmis ce même message.
    setMessages((previous) => {
      const exists = previous.some(
        (message) => String(message.id) === String(savedMessage.id)
      );

      return exists ? previous : [...previous, savedMessage];
    });

    // Ne pas effacer un nouveau brouillon saisi pendant l’envoi.
    setContent((value) =>
      value === originalContent ? "" : value
    );

    setMedia((value) =>
      value === selectedMedia ? null : value
    );

    setReplyTo((value) => (value === replying ? null : value));

    scrollToBottom();
  } catch (error) {
    if (activeChatRef.current === destination) {
      setSendError(
        error.message || "Envoi impossible. Réessaie."
      );
    }
  } finally {
    sendLockRef.current = false;
    setSending(false);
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

  const authorName = (msg) => {
    if (!msg) return "";
    if (Number(msg.sender_id) === Number(currentUser.id)) return "Toi";
    if (isGroup) {
      return (
        groupMembers.find((member) => String(member.id) === String(msg.sender_id))?.username ||
        msg.username ||
        "Membre"
      );
    }
    return chatUser?.username || "Contact";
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
    setContent(plainText(msg));
    setTimeout(() => textInputRef.current?.focus(), 50);
  };

  const saveEdit = async () => {
    const text = content.trim();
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
    ? chatUser?.username || `Groupe #${currentGroupId}`
    : chatUser?.username || `Utilisateur #${conversationId}`;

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

  const groupReactions = (msg) => {
    const groups = new Map();
    (msg.reactions || []).forEach((reaction) => {
      const current = groups.get(reaction.emoji) || { emoji: reaction.emoji, count: 0, mine: false };
      current.count += 1;
      if (Number(reaction.userId) === Number(currentUser.id)) current.mine = true;
      groups.set(reaction.emoji, current);
    });
    return [...groups.values()];
  };

  return (
    <div className="chat-page mobile-chat-page onvm-chat-refined">
      <header className="mobile-chat-header">
        <button
          type="button"
          className="chat-header-icon"
          onClick={() => navigate(-1)}
          aria-label="Retour"
        >
          <FaArrowLeft />
        </button>

        <div className="chat-header-profile">

          <div className="chat-avatar-stack">
  {isGroup && groupMembers.length > 0 ? (
    groupMembers.slice(0, 3).map((member) => (
      <ProfileAvatar
        key={member.id}
        src={member.profilePicture}
        name={member.username || "Membre"}
        size={30}
        className="onvm-chat-member-avatar"
      />
    ))
  ) : (
    <ProfileAvatar
      src={chatUser?.profilePicture}
      name={title}
      size={38}
    />
  )}
</div>
         <div className="chat-header-text">
  <strong>{title}</strong>
<small
  className={`onvm-presence ${
    Object.keys(typingUsers).length > 0 ||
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
    : !messageStatus.available
    ? "Présence indisponible"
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
  <span>
    {isGroup
  ? groupMembers.length > 0
    ? `${groupMembers.length} membre${groupMembers.length > 1 ? "s" : ""}`
    : "Discussion de groupe"
  : "Conversation"}
  </span>


</div>
        </div>

        <div className="chat-header-actions">
        <button
  type="button"
  className="chat-header-icon"
  disabled={!calls?.ready || isGroup}
  onClick={() => calls.startCall(conversationId, "audio")}
  aria-label="Appeler en vocal"
  title={isGroup ? "Appels de groupe non disponibles" : "Appel vocal"}
>
  <FaPhone />
</button>

<button
  type="button"
  className="chat-header-icon"
  disabled={!calls?.ready || isGroup}
  onClick={() => calls.startCall(conversationId, "video")}
  aria-label="Appeler en vidéo"
  title={isGroup ? "Appels de groupe non disponibles" : "Appel vidéo"}
>
  <FaVideo />
</button>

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
>
        {messages.length === 0 && (
          <div className="chat-empty-state">
            Aucun message pour le moment.
            <span>Commence la discussion.</span>
          </div>
        )}

        {messages.map((msg, index) => {
          const isOwn = Number(msg.sender_id) === Number(currentUser.id);
          const hasHtmlMedia =
            msg.content?.includes('<img') ||
            msg.content?.includes('<video') ||
            msg.content?.includes('<audio');

          return (
           <div
  key={`${msg.id}-${index}`}
  className={`mobile-message-row ${isOwn ? "sent" : "received"} ${
    String(highlightId) === String(msg.id) ? "is-highlight" : ""
  }`}
  data-receipt-id={msg.id}
  data-receipt-incoming={!isOwn ? "true" : "false"}
  {...gestures(msg)}
>
             <div className="mobile-message-bubble">
  {isGroup && !isOwn && (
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
        scrollToMessage(msg.reply_to.id);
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

  {msg.deleted && <span className="onvm-msg-deleted">Message supprimé</span>}

  {msg.content && !msg.deleted && (
                  <div className="message-html">
                    <MessageContent content={msg.content} toAbs={toAbs} />
                    {msg.edited && <span className="onvm-msg-edited">modifié</span>}
                  </div>
                )}

                {msg.type === 'voice' && msg.voice_url && (
                  <VoiceMessageBubble src={msg.voice_url} isOwn={isOwn} />
                )}

                {msg.media && (
                  <div className="message-media-preview">
                    {msg.media.match(/\.(mp4|webm|mov)$/i) ? (
                      <video src={toAbs(msg.media)} controls playsInline />
                    ) : msg.media.match(/\.(mp3|ogg|webm|m4a)$/i) ? (
                      <audio src={toAbs(msg.media)} controls />
                    ) : (
                      <img src={toAbs(msg.media)} alt="media" />
                    )}
                  </div>
                )}

                {hasHtmlMedia && (
  <span className="story-message-label">Story</span>
)}

{isOwn &&
  Number.isSafeInteger(Number(msg.id)) &&
  Number(msg.id) > 0 && (
    <MessageReceipt
      messageId={msg.id}
      readers={messageStatus.readers}
      isGroup={isGroup}
    />
  )}
              </div>

              {groupReactions(msg).length > 0 && (
                <div className="onvm-msg-reactions">
                  {groupReactions(msg).map((reaction) => (
                    <button
                      key={reaction.emoji}
                      type="button"
                      className={reaction.mine ? "is-mine" : ""}
                      aria-label={`${reaction.emoji} ${reaction.count}`}
                      onClick={() => react(msg, reaction.emoji)}
                    >
                      {reaction.emoji}
                      {reaction.count > 1 && <b>{reaction.count}</b>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div ref={messagesEndRef} />
      </main>

      {media && (
        <div className="selected-media-pill">
          <span>{media.name}</span>
          <button type="button" onClick={() => setMedia(null)}>
            <FaTimes />
          </button>
        </div>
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
  />
)}

{forwardFor && (
  <ForwardSheet
    userId={currentUser.id}
    onPick={forwardTo}
    onClose={() => setForwardFor(null)}
  />
)}

<footer className="mobile-chat-input-bar">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*"
          hidden
          onChange={handleMediaChange}
        />

        <button
          type="button"
          className="chat-tool-btn"
          onClick={handlePickMedia}
          aria-label="Ajouter un média"
        >
          <FaImage />
        </button>

       <VoiceNoteButton
  key={activeChatId}
  chatId={activeChatId}
  currentUser={currentUser}
  onSent={handleVoiceSent}
/>

        <input
          ref={textInputRef}
          className="mobile-chat-text-input"
          type="text"
          placeholder={editing ? "Modifier le message…" : "Message..."}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            signalTyping(Boolean(e.target.value.trim()));
          }}
          onBlur={() => signalTyping(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              signalTyping(false);
              handleSend();
            }
          }}
        />

        <button
          type="button"
          className="chat-send-btn"
          onClick={() => {
            signalTyping(false);
            handleSend();
          }}
          disabled={sending || (!content.trim() && (!media || Boolean(editing)))}
          aria-label="Envoyer"
        >
          <FaPaperPlane />
        </button>
      </footer>
    </div>
  );
};

export default Chat;