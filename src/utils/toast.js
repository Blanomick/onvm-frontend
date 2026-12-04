// Notifications modernes ONVM (remplacent les alertes grises du navigateur)
let stack = null;

function ensureStack() {
  if (stack && document.body.contains(stack)) return stack;
  stack = document.createElement("div");
  stack.className = "onvm-toast-stack";
  stack.setAttribute("role", "status");
  stack.setAttribute("aria-live", "polite");
  document.body.appendChild(stack);
  return stack;
}

function guessType(message) {
  const text = message.toLowerCase();
  if (/erreur|impossible|échec|echec|invalide|refus|introuvable|n’a pas pu|n'a pas pu|veuillez|❌/.test(text)) {
    return "error";
  }
  if (/succès|succes|réussi|ajouté|envoyé|enregistré|publié|copié|supprimé|✅|🎉/.test(text)) {
    return "success";
  }
  return "info";
}

export function showToast(message, type) {
  if (typeof document === "undefined") return;
  const text = String(message ?? "").replace(/^[\s✅❌⚠️🎉💌📸👍]+/u, "").trim();
  if (!text) return;

  const root = ensureStack();
  while (root.children.length >= 3) root.firstChild.remove();

  const toast = document.createElement("div");
  toast.className = `onvm-toast onvm-toast--${type || guessType(String(message))}`;
  const dot = document.createElement("span");
  dot.className = "onvm-toast__dot";
  const label = document.createElement("span");
  label.textContent = text;
  toast.append(dot, label);
  root.appendChild(toast);

  const duration = Math.min(6000, 2200 + text.length * 35);
  const close = () => {
    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 220);
  };
  const timer = setTimeout(close, duration);
  toast.addEventListener("click", () => {
    clearTimeout(timer);
    close();
  });
}

// Toutes les anciennes alert() de l'appli deviennent des notifications modernes
export function installToastAlerts() {
  if (typeof window === "undefined" || window.__onvmToastAlerts) return;
  window.__onvmToastAlerts = true;
  window.alert = (message) => showToast(message);
}
