import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiArrowLeft, FiCamera, FiEdit2, FiCheck, FiLogOut, FiX, FiUser, FiSearch,
  FiFileText, FiLink, FiImage, FiUsers, FiPlay, FiMapPin, FiMic,
} from "react-icons/fi";
import ProfileAvatar from "../ProfileAvatar";
import PhotoViewer from "../PhotoViewer";
import { isDefaultAvatar } from "../../utils/avatarFallback";
import { MemberSheet, AdminSettings } from "./GroupAdmin";
import { absUrl, guessKind } from "./MessageBody";
import { uploadChatFile, formatSize, downloadFile } from "../../utils/chatUpload";
import { showToast } from "../../utils/toast";
import CircleInvite from "./CircleInvite";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const URL_RE = /https?:\/\/[^\s<>"']+/gi;

function authHeaders(json) {
  const token = localStorage.getItem("token");
  return {
    ...(json ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function ChatInfo({
  isGroup, groupId, conversationId, chatUser, currentUser, onClose, onGroupUpdated, onOpenMedia, onSearch,
}) {
  useBackClose(() => onClose?.());
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [bigPhoto, setBigPhoto] = useState(false);
  const [items, setItems] = useState(null);
  const [tab, setTab] = useState(isGroup ? "members" : "media");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const photoRef = useRef(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [sheetFor, setSheetFor] = useState(null);
  const reloadGroup = () => setReloadKey((k) => k + 1);
  useEffect(() => {
    if (!isGroup) return;
    fetch(`${API}/api/groups/${groupId}/info?userId=${currentUser.id}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setGroup(data);
        if (!reloadKey) {
          setName(data.name || "");
          setDescription(data.description || "");
        }
      })
      .catch(() => undefined);
  }, [isGroup, groupId, currentUser.id, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const query = isGroup ? `group_id=${groupId}` : `conversation_id=${conversationId}`;
    fetch(`${API}/api/messages/library?${query}&userId=${currentUser.id}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setItems(Array.isArray(rows) ? rows : []))
      .catch(() => setItems([]));
  }, [isGroup, groupId, conversationId, currentUser.id]);

  const isAdmin = group?.myRole === "admin";
  const isMod = group?.myRole === "mod";

  const library = useMemo(() => {
    const media = [];
    const files = [];
    const links = [];
    (items || []).forEach((m) => {
      if (m.media) {
        const kind = guessKind(m);
        if (kind === "image" || kind === "video") media.push({ ...m, kind, url: absUrl(m.media) });
        else files.push({ ...m, kind, url: absUrl(m.media) });
      } else if (m.voice_url) {
        files.push({ ...m, kind: "voice", url: absUrl(m.voice_url) });
      } else if (m.type === "location" && m.metadata) {
        links.push({ id: `loc-${m.id}`, url: `https://www.google.com/maps?q=${m.metadata.lat},${m.metadata.lng}`, label: "📍 Position partagée", date: m.created_at });
      }
      const found = String(m.content || "").replace(/<[^>]*>/g, " ").match(URL_RE) || [];
      found.forEach((url, i) => links.push({ id: `${m.id}-${i}`, url, label: url.replace(/^https?:\/\//, ""), date: m.created_at }));
    });
    return { media, files, links };
  }, [items]);

  const saveGroup = async (patch) => {
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/groups/${groupId}`, {
        method: "PUT",
        headers: authHeaders(true),
        body: JSON.stringify(patch),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Modification impossible.");
      setGroup((g) => ({ ...g, ...patch }));
      onGroupUpdated?.({ ...group, ...patch });
      return true;
    } catch (error) {
      showToast(error.message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const changePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadChatFile(file);
      if (await saveGroup({ profile_photo: uploaded.media_url })) showToast("Photo du cercle mise à jour", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const togglePrivate = async () => {
    const next = !group.is_private;
    setGroup((g) => ({ ...g, is_private: next }));
    try {
      const response = await fetch(`${API}/api/groups/${groupId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ is_private: next }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Modification impossible.");
      showToast(next ? "🔒 Le cercle est maintenant privé" : "Le cercle est de nouveau ouvert", "success");
    } catch (error) {
      setGroup((g) => ({ ...g, is_private: !next }));
      showToast(error.message, "error");
    }
  };

  const answerRequest = async (request, approve) => {
    try {
      const response = await fetch(`${API}/api/groups/${groupId}/requests/${request.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ approve }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Action impossible.");
      setGroup((g) => ({
        ...g,
        requests: (g.requests || []).filter((r) => r.id !== request.id),
        members: approve ? [...g.members, { id: request.id, username: request.username, profilePicture: request.profilePicture, role: "member" }] : g.members,
      }));
      showToast(approve ? `${request.username} a rejoint le cercle` : "Demande refusée", "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const removeMember = async (member) => {
    const self = Number(member.id) === Number(currentUser.id);
    if (!window.confirm(self
      ? "Quitter ce cercle ?"
      : `Retirer ${member.username} du cercle ?\n\nC’est silencieux : aucune notification ni message ne sera envoyé.`)) return;
    try {
      const response = await fetch(`${API}/api/groups/${groupId}/members/${member.id}`, { method: "DELETE", headers: authHeaders() });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Action impossible.");
      if (self) {
        showToast("Tu as quitté le cercle", "success");
        navigate("/cercles");
        return;
      }
      setGroup((g) => ({ ...g, members: g.members.filter((m) => m.id !== member.id) }));
      showToast(`${member.username} a été retiré en silence`, "success");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const title = isGroup ? group?.name || chatUser?.username || "Cercle" : chatUser?.username || "Discussion";
  const photo = isGroup ? group?.profile_photo : chatUser?.profilePicture;
  const tabs = [
    ...(isGroup ? [{ id: "members", label: "Membres", icon: FiUsers, count: group?.members?.length }] : []),
    { id: "media", label: "Médias", icon: FiImage, count: library.media.length },
    { id: "files", label: "Fichiers", icon: FiFileText, count: library.files.length },
    { id: "links", label: "Liens", icon: FiLink, count: library.links.length },
  ];

  return (
    <div className="onvm-chatinfo" role="dialog" aria-label={`Infos : ${title}`}>
      <header className="onvm-chatinfo__bar">
        <button type="button" onClick={onClose} aria-label="Fermer">
          <FiArrowLeft />
        </button>
        <span>{isGroup ? "Infos du cercle" : "Infos du contact"}</span>
      </header>

      <section className="onvm-chatinfo__hero">
        <div className="onvm-chatinfo__photo">
          {!isDefaultAvatar(photo) ? (
            <button
              type="button"
              className="onvm-chatinfo__see"
              aria-label="Voir la photo en grand"
              onClick={(e) => {
                // photo introuvable, remplacée par l'icône : rien à agrandir
                if (!isDefaultAvatar(e.currentTarget.querySelector("img")?.src)) setBigPhoto(true);
              }}
            >
              <img src={absUrl(photo)} alt="" data-avatar="true" />
            </button>
          ) : isGroup ? (
            <span className="onvm-chatinfo__initial">{(title || "C").slice(0, 1).toUpperCase()}</span>
          ) : (
            <ProfileAvatar src={null} name={title} size={112} />
          )}
          {isGroup && isAdmin && (
            <button type="button" className="onvm-chatinfo__camera" onClick={() => photoRef.current?.click()} aria-label="Changer la photo du cercle" disabled={busy}>
              <FiCamera />
            </button>
          )}
          {bigPhoto && <PhotoViewer src={absUrl(photo)} title={title} onClose={() => setBigPhoto(false)} />}
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={changePhoto} />
        </div>

        {editing ? (
          <div className="onvm-chatinfo__edit">
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Nom du cercle" />
            <textarea value={description} maxLength={300} rows={2} onChange={(e) => setDescription(e.target.value)} placeholder="Description (facultatif)" />
            <div>
              <button type="button" onClick={() => setEditing(false)}>
                <FiX /> Annuler
              </button>
              <button
                type="button"
                className="is-primary"
                disabled={busy || !name.trim()}
                onClick={async () => {
                  if (await saveGroup({ name: name.trim(), description })) setEditing(false);
                }}
              >
                <FiCheck /> Enregistrer
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2>
              {title}
              {isGroup && isAdmin && (
                <button type="button" aria-label="Modifier le cercle" onClick={() => setEditing(true)}>
                  <FiEdit2 />
                </button>
              )}
            </h2>
            <p>
              {isGroup
                ? group?.description || `${group?.members?.length || 0} membre${(group?.members?.length || 0) > 1 ? "s" : ""}`
                : "Discussion privée"}
            </p>
          </>
        )}

        <div className="onvm-chatinfo__actions">
          {!isGroup && chatUser?.id && (
            <button type="button" onClick={() => navigate(`/profile/${chatUser.id}`)}>
              <FiUser />
              Profil
            </button>
          )}
          <button type="button" onClick={() => { onClose(); onSearch?.(); }}>
            <FiSearch />
            Rechercher
          </button>
          <button type="button" onClick={() => setTab("media")}>
            <FiImage />
            Médias
          </button>
        </div>
      </section>

      {isGroup && group && isAdmin && (
        <section className="onvm-chatinfo__private">
          <div className="onvm-chatinfo__private-row">
            <span>🔒</span>
            <div>
              <b>Cercle privé</b>
              <small>
                {group.is_private
                  ? "Rejoindre demande l’accord d’un admin. Membres cachés aux curieux, lien réservé aux admins, rien ne peut être partagé en story."
                  : "Active-le pour contrôler qui entre dans le cercle."}
              </small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(group.is_private)}
              aria-label="Cercle privé"
              className={`onvm-chatinfo__switch ${group.is_private ? "is-on" : ""}`}
              onClick={togglePrivate}
            >
              <i />
            </button>
          </div>
          {group.is_private && group.requests?.length > 0 && (
            <div className="onvm-chatinfo__requests">
              <b>Demandes pour rejoindre ({group.requests.length})</b>
              {group.requests.map((r) => (
                <div key={r.id} className="onvm-chatinfo__request">
                  <ProfileAvatar src={r.profilePicture} name={r.username} size={36} />
                  <span>{r.username}</span>
                  <button type="button" className="is-no" onClick={() => answerRequest(r, false)} aria-label="Refuser">✕</button>
                  <button type="button" className="is-yes" onClick={() => answerRequest(r, true)}>Accepter</button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {isGroup && group && isAdmin && <AdminSettings group={group} onChanged={reloadGroup} />}

      {sheetFor && (
        <MemberSheet
          groupId={groupId}
          member={sheetFor}
          myRole={group?.myRole}
          onClose={() => setSheetFor(null)}
          onChanged={reloadGroup}
          onRemove={(m) => removeMember(m)}
        />
      )}

      {isGroup && group && (!group.is_private || isAdmin) && (
        <CircleInvite groupId={groupId} groupName={group.name} isAdmin={isAdmin} currentUser={currentUser} />
      )}

      <nav className="onvm-chatinfo__tabs">
        {tabs.map(({ id, label, count }) => (
          <button key={id} type="button" className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>
            {label}
            {count ? <b>{count}</b> : null}
          </button>
        ))}
      </nav>

      <section className="onvm-chatinfo__body">
        {tab === "members" && (
          <ul className="onvm-chatinfo__members">
            {(group?.members || []).map((member) => (
              <li key={member.id}>
                <button type="button" className="onvm-chatinfo__member" onClick={() => navigate(`/profile/${member.id}`)}>
                  <ProfileAvatar src={member.profilePicture} name={member.username} size={44} />
                  <span>
                    <strong>{Number(member.id) === Number(currentUser.id) ? "Toi" : member.username}</strong>
                    <small>
                      {member.role === "admin" && <span className="ga-badge is-admin">👑 Admin</span>}
                      {member.role === "mod" && <span className="ga-badge is-mod">🛡️ Modo</span>}
                      {member.muted_until && new Date(member.muted_until) > new Date() && <span className="ga-badge is-muted">🔇 sourdine</span>}
                    </small>
                  </span>
                </button>
                {(isAdmin || (isMod && member.role === "member")) && Number(member.id) !== Number(currentUser.id) && Number(member.id) !== Number(group?.created_by) && (
                  <button type="button" className="onvm-chatinfo__remove" aria-label={`Gérer ${member.username}`} onClick={() => setSheetFor(member)}>
                    ⋯
                  </button>
                )}
              </li>
            ))}
            {!group && <li className="onvm-chatinfo__empty">Chargement…</li>}
          </ul>
        )}

        {tab === "media" &&
          (library.media.length ? (
            <div className="onvm-chatinfo__grid">
              {library.media.map((m) => (
                <button key={m.id} type="button" onClick={() => onOpenMedia?.({ url: m.url, kind: m.kind, id: m.id, items: library.media.filter((x) => ["image", "video"].includes(x.kind)) })}>
                  {m.kind === "image" ? <img src={m.url} alt="" loading="lazy" /> : <video src={m.url} preload="metadata" muted />}
                  {m.kind === "video" && <FiPlay className="onvm-chatinfo__play" />}
                </button>
              ))}
            </div>
          ) : (
            <p className="onvm-chatinfo__empty">{items ? "Aucune photo ni vidéo pour l’instant." : "Chargement…"}</p>
          ))}

        {tab === "files" &&
          (library.files.length ? (
            <ul className="onvm-chatinfo__list">
              {library.files.map((m) => (
                <li key={m.id}>
                  <a
                    href={m.url}
                    onClick={(event) => {
                      event.preventDefault();
                      downloadFile(m.url, m.kind === "voice" ? `vocal-${m.id}.webm` : m.file_name || undefined);
                    }}
                  >
                    <span className="onvm-chatinfo__icon">{m.kind === "voice" ? <FiMic /> : <FiFileText />}</span>
                    <span>
                      <strong>{m.kind === "voice" ? "Message vocal" : m.file_name || "Fichier"}</strong>
                      <small>
                        {new Date(m.created_at).toLocaleDateString("fr-FR")}
                        {m.file_size ? ` · ${formatSize(m.file_size)}` : ""}
                      </small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="onvm-chatinfo__empty">{items ? "Aucun document ni vocal." : "Chargement…"}</p>
          ))}

        {tab === "links" &&
          (library.links.length ? (
            <ul className="onvm-chatinfo__list">
              {library.links.map((l) => (
                <li key={l.id}>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    <span className="onvm-chatinfo__icon">{l.label.startsWith("📍") ? <FiMapPin /> : <FiLink />}</span>
                    <span>
                      <strong>{l.label}</strong>
                      <small>{new Date(l.date).toLocaleDateString("fr-FR")}</small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="onvm-chatinfo__empty">{items ? "Aucun lien partagé." : "Chargement…"}</p>
          ))}

        {isGroup && group && (
          <button type="button" className="onvm-chatinfo__leave" onClick={() => removeMember({ id: currentUser.id, username: "toi" })}>
            <FiLogOut /> Quitter le cercle
          </button>
        )}
      </section>
    </div>
  );
}
