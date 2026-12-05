// Garde une connexion socket.io vivante, comme WhatsApp :
// - si le serveur refuse la connexion (redémarrage, clé en cours de
//   renouvellement…), socket.io n'essaie plus tout seul : on relance ;
// - au retour dans l'appli ou au retour du réseau, on se reconnecte tout de suite.
export default function keepSocketAlive(socket) {
  let delay = 2000;
  let timer = null;

  const retry = () => {
    clearTimeout(timer);
    if (socket.connected) return;
    timer = setTimeout(() => {
      if (!socket.connected && !socket.active) socket.connect();
      delay = Math.min(delay * 2, 30000);
    }, delay);
  };

  const now = () => {
    if (!socket.connected && document.visibilityState === "visible") {
      delay = 2000;
      clearTimeout(timer);
      if (!socket.active) socket.connect();
    }
  };

  socket.on("connect", () => {
    delay = 2000;
    clearTimeout(timer);
  });
  socket.on("connect_error", () => {
    if (!socket.active) retry();
  });
  socket.on("disconnect", (reason) => {
    // « io server disconnect » : le serveur a coupé, pas de reconnexion auto
    if (reason === "io server disconnect") retry();
  });
  document.addEventListener("visibilitychange", now);
  window.addEventListener("online", now);

  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", now);
    window.removeEventListener("online", now);
  };
}

export function reconnectNow(socket) {
  if (socket && !socket.connected && !socket.active) socket.connect();
}
