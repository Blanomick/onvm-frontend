import React from "react";
import { FiFileText, FiDownload, FiMapPin, FiCheck, FiBarChart2, FiPlay, FiMaximize2 } from "react-icons/fi";
import { formatSize, downloadFile } from "../../utils/chatUpload";
import { fastImage, videoPoster } from "../../utils/fastMedia";
import { saveSticker } from "../../utils/stickers";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export function absUrl(url) {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url;
  return `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function guessKind(msg) {
  if (msg.media_type) return msg.media_type;
  const url = String(msg.media || "").toLowerCase().split("?")[0];
  if (/\.(mp4|webm|mov|m3u8)$/.test(url) || /\/video\/upload\//.test(url)) return "video";
  if (/\.(mp3|ogg|m4a|wav|aac)$/.test(url)) return "audio";
  if (/\.(jpe?g|png|gif|webp|heic|avif)$/.test(url) || /\/image\/upload\//.test(url)) return "image";
  return msg.media ? "file" : null;
}

// Petite carte OpenStreetMap (une tuile) avec l'épingle au bon endroit
function MapTile({ lat, lng }) {
  const zoom = 15;
  const n = 2 ** zoom;
  const xFloat = ((lng + 180) / 360) * n;
  const rad = (lat * Math.PI) / 180;
  const yFloat = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const x = Math.floor(xFloat);
  const y = Math.floor(yFloat);
  const left = (xFloat - x) * 100;
  const top = (yFloat - y) * 100;
  return (
    <span className="onvm-msg-map">
      <span
        className="onvm-msg-map__tile"
        style={{ transform: `translate(${-256 - left * 2.56}px, ${-256 - top * 2.56}px)` }}
      >
        {[-1, 0, 1].flatMap((dy) =>
          [-1, 0, 1].map((dx) => (
            <img
              key={`${dx}${dy}`}
              src={`https://tile.openstreetmap.org/${zoom}/${x + dx}/${y + dy}.png`}
              alt=""
              loading="lazy"
            />
          ))
        )}
      </span>
      <span className="onvm-msg-map__pin">
        <FiMapPin />
      </span>
    </span>
  );
}

function Poll({ msg, currentUserId, onVote }) {
  const meta = msg.metadata || {};
  const options = meta.options || [];
  const votes = msg.votes || [];
  const voters = new Set(votes.map((v) => String(v.userId)));
  const total = voters.size;
  return (
    <div className="onvm-msg-poll">
      <div className="onvm-msg-poll__head">
        <FiBarChart2 />
        <span>Sondage{meta.multiple ? " · plusieurs choix" : ""}</span>
      </div>
      <strong className="onvm-msg-poll__question">{msg.content}</strong>
      {options.map((label, index) => {
        const count = votes.filter((v) => Number(v.option) === index).length;
        const mine = votes.some((v) => Number(v.option) === index && Number(v.userId) === Number(currentUserId));
        const percent = total ? Math.round((count / total) * 100) : 0;
        return (
          <button
            key={index}
            type="button"
            className={`onvm-msg-poll__option ${mine ? "is-mine" : ""}`}
            onClick={(event) => {
              event.stopPropagation();
              onVote?.(msg, index);
            }}
          >
            <span className="onvm-msg-poll__bar" style={{ width: `${percent}%` }} />
            <span className="onvm-msg-poll__check">{mine && <FiCheck />}</span>
            <span className="onvm-msg-poll__label">{label}</span>
            <b>{count ? `${percent}%` : ""}</b>
          </button>
        );
      })}
      <small>
        {total ? `${total} vote${total > 1 ? "s" : ""}` : "Aucun vote pour l’instant"}
      </small>
    </div>
  );
}

export default function MessageBody({ msg, currentUserId, onVote, onOpenMedia }) {
  if (msg.deleted) return null;

  if (msg.type === "poll") return <Poll msg={msg} currentUserId={currentUserId} onVote={onVote} />;

  if (msg.type === "location" && msg.metadata) {
    const { lat, lng } = msg.metadata;
    return (
      <a
        className="onvm-msg-location"
        href={`https://www.google.com/maps?q=${lat},${lng}`}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => event.stopPropagation()}
      >
        <MapTile lat={Number(lat)} lng={Number(lng)} />
        <span className="onvm-msg-location__text">
          <strong>Position partagée</strong>
          <small>Ouvrir dans Maps</small>
        </span>
      </a>
    );
  }

  if (!msg.media) return null;
  const url = absUrl(msg.media);
  const kind = guessKind(msg);

  // Sticker : en grand, sans bulle. Toucher celui d'un ami = l'ajouter à mes stickers
  if (msg.metadata?.kind === "sticker") {
    const mine = Number(msg.user_id || msg.sender_id) === Number(currentUserId);
    return (
      <button
        type="button"
        className="onvm-msg-sticker"
        onClick={async (event) => {
          event.stopPropagation();
          if (mine) return;
          if (!window.confirm("Ajouter ce sticker à tes stickers ?")) return;
          try { await saveSticker(msg.media, msg.user_id || msg.sender_id); window.alert("Ajouté à tes stickers ⭐"); } catch (e) { window.alert(e.message); }
        }}
      >
        <img src={msg.media} alt="Sticker" loading="lazy" decoding="async" />
      </button>
    );
  }
  if (msg.metadata?.kind === "gif") {
    return (
      <span className="onvm-msg-gif">
        <img src={msg.media} alt="GIF" loading="lazy" decoding="async" />
        <small>GIF</small>
      </span>
    );
  }

  if (kind === "image") {
    return (
      <button
        type="button"
        className="onvm-msg-photo"
        onClick={(event) => {
          event.stopPropagation();
          onOpenMedia?.({ url, kind, id: msg.id });
        }}
      >
        <img src={fastImage(url, 800)} alt={msg.file_name || "Photo"} loading="lazy" decoding="async" />
      </button>
    );
  }

  if (kind === "video") {
    return (
      <div className="onvm-msg-video">
        <video src={url} poster={videoPoster(url)} controls playsInline preload="metadata" />
        {onOpenMedia ? (
          <button type="button" className="onvm-msg-video__badge" aria-label="Voir en plein écran" onClick={(e) => { e.stopPropagation(); onOpenMedia({ url, kind, id: msg.id }); }}>
            <FiMaximize2 />
          </button>
        ) : (
          <span className="onvm-msg-video__badge" aria-hidden="true"><FiPlay /></span>
        )}
      </div>
    );
  }

  if (kind === "audio") {
    return (
      <div className="onvm-msg-audio">
        <audio src={url} controls preload="metadata" />
        {msg.file_name && <small>{msg.file_name}</small>}
      </div>
    );
  }

  const name = msg.file_name || decodeURIComponent(url.split("/").pop() || "Fichier");
  const ext = (name.split(".").pop() || "").slice(0, 4).toUpperCase();
  return (
    <button
      type="button"
      className="onvm-msg-file"
      onClick={(event) => {
        event.stopPropagation();
        downloadFile(url, name, msg.file_type || msg.mime_type || "");
      }}
    >
      <span className="onvm-msg-file__icon">
        <FiFileText />
        {ext && <b>{ext}</b>}
      </span>
      <span className="onvm-msg-file__text">
        <strong>{name}</strong>
        <small>{msg.file_size ? formatSize(msg.file_size) : "Document"} · Télécharger</small>
      </span>
      <FiDownload className="onvm-msg-file__dl" />
    </button>
  );
}
