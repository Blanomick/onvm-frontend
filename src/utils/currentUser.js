// Garde le compte connecté à jour partout dans l'appli
// (photo de profil, nom, bio…) sans devoir se reconnecter.
export const USER_EVENT = "onvm:user-updated";

export function readUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export function updateSavedUser(patch) {
  const saved = readUser();
  if (!saved?.id || !patch) return saved;
  const next = { ...saved, ...patch };
  localStorage.setItem("user", JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(USER_EVENT, { detail: next }));
  return next;
}

// Recharge le profil depuis le serveur (au démarrage et au retour dans l'appli)
export async function syncSavedUser(apiUrl) {
  const saved = readUser();
  if (!saved?.id || !apiUrl) return saved;
  try {
    const response = await fetch(`${apiUrl.replace(/\/+$/, "")}/api/users/${saved.id}`);
    if (!response.ok) return saved;
    const data = await response.json();
    const patch = {};
    ["username", "profilePicture", "bio", "commune", "email"].forEach((key) => {
      if (data[key] !== undefined && data[key] !== saved[key]) patch[key] = data[key];
    });
    return Object.keys(patch).length ? updateSavedUser(patch) : saved;
  } catch {
    return saved;
  }
}
