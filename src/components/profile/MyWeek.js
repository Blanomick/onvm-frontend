import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft, FiBookmark, FiHeart, FiLock, FiUser } from "react-icons/fi";
import { useBackClose } from "../../utils/backButton";
import { plus } from "../../utils/profilePlus";
import { decodeSpoilers } from "../../utils/spoiler";
import { postThumb } from "./thumb";
import "./Profile2.css";

const fr = (n) => Number(n || 0).toLocaleString("fr-FR");

// « Ma semaine » : mes chiffres des 7 derniers jours, pour moi seul
export default function MyWeek({ onClose }) {
  useBackClose(() => onClose?.());
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stopped = false;
    plus("/me/stats").then((d) => !stopped && setData(d)).catch((e) => !stopped && setError(e.message));
    return () => { stopped = true; };
  }, []);

  const top = data ? Math.max(1, ...data.days.map((d) => d.views)) : 1;
  const trend = data?.before ? Math.round(((data.total - data.before) / data.before) * 100) : null;
  const thumb = data?.best && postThumb(data.best);

  return createPortal(
    <div className="p2-over" role="dialog" aria-modal="true" aria-label="Ma semaine">
      <header>
        <button type="button" className="p2-round" onClick={onClose} aria-label="Retour"><FiArrowLeft /></button>
        <b>Ma semaine</b>
      </header>
      <div className="p2-over__list p2-week">
        <p className="p2-priv"><FiLock /> Visible seulement par toi</p>
        {error && <p className="p2-error" role="alert">{error}</p>}
        {!data && !error && <p className="p2-note">Chargement…</p>}
        {data && (
          <>
            <strong className="p2-week__big">{fr(data.total)}</strong>
            <p className="p2-week__sub">
              vue{data.total > 1 ? "s" : ""} sur tes publications en 7 jours
              {trend !== null && <>, <b className={trend >= 0 ? "is-up" : "is-down"}>{trend >= 0 ? "+" : "−"}{Math.abs(trend)} %</b> par rapport à la semaine d’avant</>}
            </p>
            <div className="p2-bars">
              {data.days.map((d) => (
                <div key={d.day}>
                  <small>{d.views || ""}</small>
                  <i className={d.views === top && data.total ? "is-top" : ""} style={{ height: `${Math.max(3, (d.views / top) * 100)}px` }} />
                  <span>{new Date(`${d.day}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span>
                </div>
              ))}
            </div>
            <ul>
              <li><FiUser /> Nouveaux abonnés <b>{fr(data.followers)}</b></li>
              <li><FiHeart /> J’aime reçus <b>{fr(data.likes)}</b></li>
              <li><FiBookmark /> Publications gardées par d’autres <b>{fr(data.saves)}</b></li>
            </ul>
            {data.best && (
              <>
                <h3>Ta meilleure publication</h3>
                <div className="p2-best">
                  {thumb && <img src={thumb.image} alt="" />}
                  <p>
                    {decodeSpoilers(data.best.content || "").slice(0, 90) || "Sans texte"}
                    <small>{fr(data.best.views)} vue{data.best.views > 1 ? "s" : ""}, {fr(data.best.likes)} j’aime</small>
                  </p>
                </div>
              </>
            )}
            <p className="p2-note">Vues, nouveaux abonnés et j’aime datés sont comptés depuis la mise à jour du 28 décembre 2026.</p>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
