// ONVM Premium côté appli : statut, fenêtres « Passer Premium » / « Payer »,
// et téléchargement des médias de publications (quota puis 50 F / 100 F).
import { useBackClose } from "./backButton";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { downloadFile } from "./chatUpload";
import "./premium.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const auth = () => {
  const t = localStorage.getItem("token");
  return t ? { Authorization: `Bearer ${t}` } : {};
};

let meCache = null;
let meAt = 0;
let inflight = null;

export async function fetchPremiumMe(force = false) {
  if (!localStorage.getItem("token")) return null;
  if (!force && meCache && Date.now() - meAt < 60 * 1000) return meCache;
  if (!inflight) {
    inflight = fetch(`${API}/api/premium/me`, { headers: auth() })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .finally(() => { inflight = null; });
  }
  const data = await inflight;
  if (data) {
    meCache = data;
    meAt = Date.now();
    window.dispatchEvent(new CustomEvent("onvm:premium", { detail: data }));
  }
  return data;
}

export function usePremium() {
  const [me, setMe] = useState(meCache);
  useEffect(() => {
    const on = (e) => setMe(e.detail);
    window.addEventListener("onvm:premium", on);
    fetchPremiumMe();
    return () => window.removeEventListener("onvm:premium", on);
  }, []);
  return me;
}

export const fcfa = (n) => `${Number(n || 0).toLocaleString("fr-FR")} F`;

function openSheet(detail) {
  window.dispatchEvent(new CustomEvent("onvm:premium-sheet", { detail }));
}
export function openPremiumUpsell(reason) {
  openSheet({ mode: "upsell", reason });
}

function toast(text) {
  window.dispatchEvent(new CustomEvent("onvm:premium-sheet", { detail: { mode: "toast", text } }));
}

async function askDownload(body) {
  const r = await fetch(`${API}/api/premium/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth() },
    body: JSON.stringify(body),
  });
  const out = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, out };
}

// Télécharger une photo ou une vidéo d'une publication
export async function downloadPublicationMedia({ publicationId, url, kind, name, run }) {
  if (!url) return;
  if (!localStorage.getItem("token")) { toast("Connecte-toi pour télécharger."); return; }
  const fileName = name || `onvm-${publicationId}-${Date.now()}.${kind === "video" ? "mp4" : "jpg"}`;
  const { status, ok, out } = await askDownload({ publicationId, mediaUrl: url });
  if (ok) {
    if (run) run();
    else downloadFile(url, fileName);
    if (out.charged) toast(`Payé ${fcfa(out.charged)} · téléchargement lancé`);
    else if (typeof out.freeLeft === "number") toast(`Téléchargement lancé · encore ${out.freeLeft} gratuit${out.freeLeft > 1 ? "s" : ""} ce mois-ci`);
    fetchPremiumMe(true);
    return;
  }
  if (status === 402 && out.needsPayment) {
    openSheet({
      mode: "pay",
      price: out.price,
      kind: out.kind || kind,
      balance: out.balance,
      quota: out.quota,
      insufficient: out.insufficient,
      onConfirm: async () => {
        const second = await askDownload({ publicationId, mediaUrl: url, confirm: true });
        if (second.ok) {
          if (run) run();
          else downloadFile(url, fileName);
          toast(`Payé ${fcfa(second.out.charged)} · téléchargement lancé`);
          fetchPremiumMe(true);
          return true;
        }
        if (second.status === 402) return { error: second.out.error || "Solde insuffisant.", insufficient: true };
        return { error: second.out.error || "Téléchargement impossible." };
      },
    });
    return;
  }
  if (status === 403 && out.premiumRequired) { openPremiumUpsell("download"); return; }
  toast(out.error || "Téléchargement impossible.");
}

// Fenêtres globales (montées une seule fois dans App)
export function PremiumHost() {
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useBackClose(() => { if (!busy) setSheet(null); }, Boolean(sheet));
  const me = usePremium();

  useEffect(() => {
    const on = (e) => {
      if (e.detail?.mode === "toast") {
        setNote(e.detail.text);
        setTimeout(() => setNote(""), 2600);
        return;
      }
      setError("");
      setBusy(false);
      setSheet(e.detail);
    };
    window.addEventListener("onvm:premium-sheet", on);
    return () => window.removeEventListener("onvm:premium-sheet", on);
  }, []);

  const close = () => { if (!busy) setSheet(null); };
  const prices = me?.prices || { month: 2000, year: 18000, freeImages: 20, freeVideos: 10 };

  return (
    <>
      {note && createPortal(<div className="pm-toast" role="status">{note}</div>, document.body)}
      {sheet && createPortal(
        <div className="pm-root" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <section className="pm-sheet" role="dialog">
            <span className="pm-grip" />
            {sheet.mode === "upsell" && (
              <>
                <div className="pm-crown">👑</div>
                <h3>Réservé aux membres Premium</h3>
                <p className="pm-sub">
                  {sheet.reason === "download"
                    ? "Ce créateur est Premium : passe Premium pour voir et télécharger ses photos et vidéos."
                    : "Passe Premium pour voir les photos et vidéos des comptes Premium, et télécharger sans limite."}
                </p>
                <button type="button" className="pm-gold" onClick={() => { setSheet(null); navigate("/premium"); }}>
                  Passer Premium · {fcfa(prices.month)} / mois
                </button>
                <button type="button" className="pm-ghost" onClick={close}>Plus tard</button>
              </>
            )}
            {sheet.mode === "pay" && (
              <>
                <h3>{sheet.kind === "video" ? "🎬 Télécharger cette vidéo" : "🖼️ Télécharger cette image"}</h3>
                <p className="pm-sub">
                  Tu as utilisé tes {sheet.kind === "video" ? `${prices.freeVideos} vidéos` : `${prices.freeImages} images`} gratuites de ce mois.
                  Ce téléchargement coûte <b>{fcfa(sheet.price)}</b>, payés depuis ton portefeuille.
                </p>
                <div className="pm-wallet">
                  <span>👛</span>
                  <div><b>Portefeuille ONVM</b><small>Solde : {fcfa(sheet.balance)}</small></div>
                  <button type="button" onClick={() => { setSheet(null); navigate("/premium"); }}>Recharger</button>
                </div>
                {error && <p className="pm-error">{error}</p>}
                <button
                  type="button"
                  className="pm-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    const res = await sheet.onConfirm();
                    setBusy(false);
                    if (res === true) setSheet(null);
                    else setError(res?.error || "Téléchargement impossible.");
                  }}
                >
                  {busy ? "Paiement…" : `Télécharger pour ${fcfa(sheet.price)}`}
                </button>
                <button type="button" className="pm-link" onClick={() => { setSheet(null); navigate("/premium"); }}>
                  👑 Ou passe Premium : téléchargements illimités
                </button>
              </>
            )}
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
