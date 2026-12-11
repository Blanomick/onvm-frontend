// Page « Programmés » : tout ce qui partira plus tard (messages, publications, stories)
import React, { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiArrowLeft, FiClock, FiSend, FiTrash2 } from "react-icons/fi";
import { listScheduled, cancelScheduled, moveScheduled, whenLabel, ScheduleSheet } from "../utils/schedule";
import { mentionNodes } from "../utils/mentions";
import { fastImage, videoPoster } from "../utils/fastMedia";
import "./Lot1.css";

const KINDS = [
  ["", "Tout"],
  ["message", "💬 Messages"],
  ["publication", "📰 Publications"],
  ["story", "⭕ Stories"],
];
const LABEL = { message: "Message", publication: "Publication", story: "Story" };

function Thumb({ item }) {
  const { media, mediaType } = item.preview || {};
  if (!media) return <span className="pg-thumb is-text">{item.kind === "story" ? "⭕" : item.kind === "publication" ? "📰" : "💬"}</span>;
  const src = /video/.test(mediaType || "") || /\/video\//.test(media) ? videoPoster(media, 160) : fastImage(media, 160);
  return <img className="pg-thumb" src={src} alt="" />;
}

export default function Programmes() {
  const navigate = useNavigate();
  const location = useLocation();
  const target = new URLSearchParams(location.search).get("target") || "";
  const [kind, setKind] = useState(target ? "message" : "");
  const [items, setItems] = useState(null);
  const [moving, setMoving] = useState(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const params = {};
    if (kind) params.kind = kind;
    if (target) params.target = target;
    setItems(await listScheduled(params));
  }, [kind, target]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const flash = (msg) => {
    setNote(msg);
    setTimeout(() => setNote(""), 2500);
  };

  return (
    <main className="l1-page">
      <header className="l1-top">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour"><FiArrowLeft /></button>
        <h1>Programmés</h1>
      </header>
      <p className="l1-muted">ONVM envoie tout seul à l’heure choisie, même si ton téléphone est éteint.</p>
      {!target && (
        <div className="l1-choice l1-choice--pad">
          {KINDS.map(([id, label]) => (
            <button key={id || "all"} type="button" className={kind === id ? "is-on" : ""} onClick={() => setKind(id)}>{label}</button>
          ))}
        </div>
      )}
      {note && <p className="l1-tip">{note}</p>}

      <ul className="pg-list">
        {items === null && <li className="l1-muted">Chargement…</li>}
        {items && !items.length && (
          <li className="pg-empty">
            <span>⏰</span>
            <b>Rien de programmé</b>
            <small>Dans une discussion, reste appuyé sur ➤. Pour une publication ou une story, touche ⏰.</small>
          </li>
        )}
        {(items || []).map((item) => (
          <li key={item.id} className={`pg-item ${item.status === "failed" ? "is-failed" : ""}`}>
            <Thumb item={item} />
            <div className="pg-body">
              <small>
                {LABEL[item.kind]}
                {item.preview?.target ? ` · à ${item.preview.target}` : ""}
              </small>
              <p>{item.preview?.text ? mentionNodes(item.preview.text) : <em>Sans texte</em>}</p>
              <b className="pg-when">
                <FiClock /> {item.status === "failed" ? `Raté : ${item.error || "erreur"}` : whenLabel(item.sendAt)}
              </b>
              <div className="pg-actions">
                <button type="button" onClick={async () => { await moveScheduled(item.id, "now"); flash("Envoi en cours…"); setTimeout(load, 3000); }}>
                  <FiSend /> {item.status === "failed" ? "Réessayer" : "Envoyer maintenant"}
                </button>
                <button type="button" onClick={() => setMoving(item)}><FiClock /> Changer l’heure</button>
                <button
                  type="button"
                  className="is-red"
                  onClick={async () => {
                    if (!window.confirm("Annuler cet envoi programmé ?")) return;
                    await cancelScheduled(item.id);
                    flash("Envoi annulé");
                    load();
                  }}
                >
                  <FiTrash2 /> Annuler
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {moving && (
        <ScheduleSheet
          title="Changer l’heure d’envoi"
          what={moving.kind === "story" ? "ta story" : moving.kind === "publication" ? "ta publication" : "ce message"}
          onClose={() => setMoving(null)}
          onConfirm={async (date) => {
            await moveScheduled(moving.id, date);
            setMoving(null);
            flash(`Nouvelle heure : ${whenLabel(date)}`);
            load();
          }}
        />
      )}
    </main>
  );
}
