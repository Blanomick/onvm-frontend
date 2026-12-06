import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { FiArrowLeft, FiRefreshCw } from "react-icons/fi";

// Diagnostic des appels : teste une à une les connexions avec le serveur
// et affiche un résultat clair à envoyer en capture.
const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const SERVER = (process.env.REACT_APP_WEBSOCKET_URL || process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function decode(token) {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`pas de réponse en ${ms / 1000} s`)), ms))]);
}

function trySocket(options) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const socket = io(`${SERVER}/calls`, {
      ...options,
      reconnection: false,
      timeout: 12000,
      forceNew: true,
      auth: (cb) => cb({ token: localStorage.getItem("token") }),
    });
    const done = (ok, detail) => {
      socket.close();
      resolve({ ok, detail: `${detail} (${Date.now() - t0} ms)` });
    };
    socket.on("connect", () => done(true, `connecté via ${socket.io.engine?.transport?.name || "?"}`));
    socket.on("connect_error", (e) => done(false, e?.message || "erreur inconnue"));
  });
}

export default function CallDiag() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [running, setRunning] = useState(false);
  const runId = useRef(0);

  const run = async () => {
    const id = ++runId.current;
    setRunning(true);
    const list = [];
    const add = (label, ok, detail) => {
      list.push({ label, ok, detail });
      if (runId.current === id) setRows([...list]);
    };

    // 1. Version de l'appli
    let version = "web";
    try {
      const updater = window.Capacitor?.Plugins?.CapacitorUpdater;
      if (updater?.current) {
        const cur = await updater.current();
        version = `${cur?.bundle?.version || "builtin"} · natif ${cur?.native || "?"}`;
      }
    } catch {
      version = "inconnue";
    }
    add("Version", null, version);
    add("Réseau", navigator.onLine ? true : false, navigator.onLine ? "en ligne" : "hors ligne");

    // 2. Session
    const token = localStorage.getItem("token");
    const payload = token ? decode(token) : null;
    if (!token) add("Session", false, "aucune clé : reconnecte-toi");
    else {
      const exp = payload?.exp ? new Date(payload.exp * 1000) : null;
      add("Session", !exp || exp > new Date(), `utilisateur ${payload?.id ?? "?"}${exp ? ` · expire le ${exp.toLocaleString("fr-FR")}` : ""}`);
    }

    // 3. Serveur (HTTP)
    try {
      const r = await withTimeout(fetch(`${API}/api/push/config`), 15000);
      add("Serveur", r.ok, `HTTP ${r.status}`);
    } catch (e) {
      add("Serveur", false, e.message);
    }

    // 4. Clé acceptée par le serveur ?
    try {
      const r = await withTimeout(fetch(`${API}/api/auth/refresh`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }), 15000);
      add("Clé de session", r.ok, r.ok ? "acceptée" : `refusée (HTTP ${r.status})`);
    } catch (e) {
      add("Clé de session", false, e.message);
    }

    // 5. Socket.io : polling seul, websocket seul
    const polling = await trySocket({ transports: ["polling"] });
    add("Appels (polling)", polling.ok, polling.detail);
    const ws = await trySocket({ transports: ["websocket"] });
    add("Appels (websocket)", ws.ok, ws.detail);

    // 6. Relais pour l'image et le son
    try {
      const r = await withTimeout(fetch(`${API}/api/calls/relay-status`), 15000);
      const data = await r.json();
      add("Relais", Boolean(data?.ok), data?.ok ? `${data.relay} prêt` : "aucun relais");
    } catch (e) {
      add("Relais", false, e.message);
    }

    if (runId.current === id) setRunning(false);
  };

  useEffect(() => {
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main style={{ minHeight: "100dvh", background: "#fff", color: "#0a0a0b", fontFamily: "Inter, system-ui, sans-serif", padding: "calc(env(safe-area-inset-top, 0px) + 16px) 18px 32px", boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour" style={{ width: 42, height: 42, border: 0, borderRadius: 14, background: "#f3f3f5", display: "grid", placeItems: "center", fontSize: 20 }}>
          <FiArrowLeft />
        </button>
        <h1 style={{ margin: 0, fontSize: 20 }}>Diagnostic des appels</h1>
      </div>
      <p style={{ margin: "0 0 14px", color: "#5f5f68", fontSize: 14 }}>Fais une capture de cet écran et envoie-la.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((row) => (
          <div key={row.label} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 14, background: row.ok === false ? "#fff0f3" : row.ok ? "#effcf3" : "#f3f3f5" }}>
            <b style={{ fontSize: 16, width: 20 }}>{row.ok === false ? "✗" : row.ok ? "✓" : "•"}</b>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <b style={{ fontSize: 14 }}>{row.label}</b>
              <small style={{ fontSize: 13, color: "#3a3a40", wordBreak: "break-word" }}>{row.detail}</small>
            </span>
          </div>
        ))}
        {running && <p style={{ color: "#5f5f68", fontSize: 14 }}>Test en cours…</p>}
      </div>
      <button type="button" disabled={running} onClick={run} style={{ marginTop: 18, width: "100%", height: 48, border: 0, borderRadius: 14, background: "#7c5cff", color: "#fff", fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, opacity: running ? 0.6 : 1 }}>
        <FiRefreshCw /> Relancer le test
      </button>
    </main>
  );
}
