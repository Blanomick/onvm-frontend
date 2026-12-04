// Session ONVM : vérifie la clé de connexion, la renouvelle en silence,
// et déconnecte proprement si elle n'est plus valable.
const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const DAY = 86400000;

function decode(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function endSession(reason = "expired") {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // ignore
  }
  if (!window.location.pathname.startsWith("/auth")) {
    window.location.replace(`/auth?session=${reason}`);
  }
}

let checking = null;

// À appeler au démarrage, au retour dans l'appli et après un refus du serveur
export function checkSession({ force = false } = {}) {
  if (checking) return checking;
  checking = (async () => {
    const token = localStorage.getItem("token");
    const user = localStorage.getItem("user");
    if (!user) return "logged-out";
    if (!token) {
      endSession("expired");
      return "expired";
    }

    const payload = decode(token);
    const expiresAt = payload?.exp ? payload.exp * 1000 : 0;
    if (expiresAt && expiresAt < Date.now()) {
      endSession("expired");
      return "expired";
    }

    // Clé de plus d'un jour (ou vérification demandée) : on la renouvelle
    const issuedAt = payload?.iat ? payload.iat * 1000 : 0;
    if (!force && issuedAt && Date.now() - issuedAt < DAY) return "ok";

    try {
      const response = await fetch(`${apiUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.status === 401 || response.status === 403) {
        endSession("expired");
        return "expired";
      }
      if (!response.ok) return "unknown"; // serveur indisponible : on réessaiera
      const data = await response.json();
      if (data?.token) localStorage.setItem("token", data.token);
      if (data?.user) {
        const saved = JSON.parse(localStorage.getItem("user") || "{}");
        localStorage.setItem("user", JSON.stringify({ ...saved, ...data.user }));
      }
      return "ok";
    } catch {
      return "unknown"; // hors ligne
    }
  })().finally(() => {
    setTimeout(() => {
      checking = null;
    }, 5000);
  });
  return checking;
}

export function installSessionWatcher() {
  if (window.__onvmSessionWatcher) return;
  window.__onvmSessionWatcher = true;
  checkSession();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkSession();
  });
  setInterval(() => checkSession(), 6 * 60 * 60 * 1000);
}
