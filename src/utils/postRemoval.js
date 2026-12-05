// Suppression d'une publication : appel au serveur + disparition partout
// (toutes les pages ouvertes de l'appli, et les autres téléphones en direct).
import { useEffect } from "react";
import { io } from "socket.io-client";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const SERVER = (process.env.REACT_APP_WEBSOCKET_URL || API || "").replace(/\/+$/, "");
export const POST_DELETED = "onvm:post-deleted";

const removed = new Set();
let socket = null;

function announce(id) {
  const key = String(id);
  removed.add(key);
  window.dispatchEvent(new CustomEvent(POST_DELETED, { detail: { id: key } }));
}

function listenServer() {
  if (socket || !SERVER) return;
  try {
    socket = io(SERVER, {
      transports: ["websocket", "polling"],
      tryAllTransports: true, // WebSocket bloqué par l’opérateur : on passe par « polling »
      auth: { token: localStorage.getItem("token") || "" },
    });
    socket.on("publication:deleted", (payload) => payload?.id != null && announce(payload.id));
  } catch {
    socket = null;
  }
}

export async function deletePublication(id, userId) {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API}/api/publications/${id}?userId=${userId || ""}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ userId }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || "La publication n’a pas pu être supprimée.");
  announce(id);
  return data;
}

export function isRemoved(id) {
  return removed.has(String(id));
}

// Retire la publication d'une liste dès qu'elle est supprimée (ici ou ailleurs)
export function usePostRemoval(setList, key = "id") {
  useEffect(() => {
    listenServer();
    const onRemoved = (event) => {
      const id = event.detail?.id;
      setList((list) => (Array.isArray(list) ? list.filter((item) => String(item?.[key]) !== id) : list));
    };
    window.addEventListener(POST_DELETED, onRemoved);
    return () => window.removeEventListener(POST_DELETED, onRemoved);
  }, [setList, key]);
}
