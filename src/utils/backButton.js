// ↩️ Bouton « retour » du téléphone (Android).
// MainActivity appelle window.onvmBack() : on ferme d'abord la fenêtre ouverte,
// sinon on revient à la page d'avant, sinon à l'accueil. L'appli ne passe en
// arrière-plan que depuis l'accueil, après un deuxième appui.
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { showToast } from "./toast";

const stack = [];

// À appeler dans une fenêtre (feuille, visionneuse…) : « retour » la ferme.
// Le gestionnaire peut renvoyer "exit" pour mettre l'appli en arrière-plan.
export function useBackClose(onBack, active = true) {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!active) return undefined;
    const entry = { run: () => ref.current?.() };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}

const HOME = "/autour";
const TABS = ["/videos", "/cercles", "/conversations", "/profile", "/main", "/publication"];

function savedUserId() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null")?.id || null;
  } catch {
    return null;
  }
}

// Monté une seule fois dans App, à l'intérieur du Router
export function BackButtonHost() {
  const navigate = useNavigate();
  const lastPress = useRef(0);

  useEffect(() => {
    window.onvmBack = () => {
      const top = stack[stack.length - 1];
      if (top) return top.run() === "exit" ? "exit" : "ok";

      const path = window.location.pathname.replace(/\/+$/, "") || "/";
      const me = savedUserId();
      if (!me && (path === "/" || path === "/auth")) return "exit";

      if (path === HOME || path === "/" || path === "/auth" || path === "/bienvenue") {
        if (Date.now() - lastPress.current < 2000) {
          lastPress.current = 0;
          return "exit";
        }
        lastPress.current = Date.now();
        showToast("Appuie encore une fois pour quitter ONVM", "info");
        return "ok";
      }

      const isTab = TABS.includes(path) || (me && path === `/profile/${me}`);
      if (!isTab && Number(window.history.state?.idx) > 0) navigate(-1);
      else navigate(me ? HOME : "/auth", { replace: true });
      return "ok";
    };
    return () => { delete window.onvmBack; };
  }, [navigate]);

  return null;
}
