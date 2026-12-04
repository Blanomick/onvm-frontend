import React, { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { FiCopy, FiShare2, FiRefreshCw, FiCheck, FiLink } from "react-icons/fi";
import ShareSheet from "../ShareSheet";
import { showToast } from "../../utils/toast";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function headers() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Carte « Inviter dans le cercle » : lien unique, copier, partager, QR code
export default function CircleInvite({ groupId, groupName, isAdmin, currentUser, compact = false }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    let stopped = false;
    fetch(`${API}/api/groups/${groupId}/invite`, { headers: headers() })
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error(data?.error || "Lien indisponible.");
        if (!stopped) setUrl(data.url);
      })
      .catch((e) => !stopped && setError(e.message));
    return () => {
      stopped = true;
    };
  }, [groupId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    showToast("Lien d’invitation copié", "success");
    setTimeout(() => setCopied(false), 2000);
  };

  const reset = async () => {
    if (!window.confirm("Créer un nouveau lien ? L’ancien ne marchera plus.")) return;
    try {
      const r = await fetch(`${API}/api/groups/${groupId}/invite/reset`, { method: "POST", headers: headers() });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Action impossible.");
      setUrl(data.url);
      showToast("Nouveau lien créé", "success");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  return (
    <section className={`onvm-invite ${compact ? "is-compact" : ""}`}>
      <div className="onvm-invite__head">
        <span className="onvm-invite__icon">
          <FiLink />
        </span>
        <div>
          <strong>Inviter des amis</strong>
          <small>Toute personne avec ce lien peut rejoindre {groupName ? `« ${groupName} »` : "le cercle"}.</small>
        </div>
      </div>

      <button type="button" className="onvm-invite__link" onClick={copy} disabled={!url}>
        {url ? url.replace(/^https?:\/\//, "") : error || "Création du lien…"}
      </button>

      <div className="onvm-invite__actions">
        <button type="button" onClick={copy} disabled={!url}>
          {copied ? <FiCheck /> : <FiCopy />}
          {copied ? "Copié" : "Copier"}
        </button>
        <button type="button" className="is-primary" onClick={() => setSharing(true)} disabled={!url}>
          <FiShare2 />
          Partager
        </button>
        <button type="button" onClick={() => setShowQr((v) => !v)} disabled={!url}>
          <span className="onvm-invite__qr-ico" aria-hidden="true">▦</span>
          QR code
        </button>
      </div>

      {showQr && url && (
        <div className="onvm-invite__qr">
          <QRCodeCanvas value={url} size={180} fgColor="#0A0A0B" includeMargin />
          <small>Fais scanner ce code pour rejoindre le cercle</small>
        </div>
      )}

      {isAdmin && url && !compact && (
        <button type="button" className="onvm-invite__reset" onClick={reset}>
          <FiRefreshCw /> Créer un nouveau lien
        </button>
      )}

      {sharing && (
        <ShareSheet
          link={url}
          title={`Rejoins ${groupName || "mon cercle"} sur ONVM`}
          text={`Rejoins mon cercle « ${groupName || "ONVM"} » sur ONVM 👇`}
          name={groupName}
          currentUser={currentUser}
          showQr
          onClose={() => setSharing(false)}
        />
      )}
    </section>
  );
}
