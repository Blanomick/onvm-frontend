import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { FiX } from "react-icons/fi";
import { playMusic, stopMusic } from "./music";
import { EMOJIS } from "./MomentViewer";
import "./WeekRecap.css";

const DAYS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

function label(day) {
  const [y, m, d] = String(day).split("-").map(Number);
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function range(from, to) {
  const f = new Date(`${from}T12:00:00Z`);
  const t = new Date(`${to}T12:00:00Z`);
  const month = t.toLocaleDateString("fr-FR", { month: "short" });
  return `${f.getUTCDate()}–${t.getUTCDate()} ${month}`.toUpperCase();
}

// Ta semaine en moments : récap animé, partageable en story
export default function WeekRecap({ week, onClose }) {
  useBackClose(() => onClose?.());
  const navigate = useNavigate();
  const [slide, setSlide] = useState(0);
  const moments = week.moments || [];
  const slides = 3;
  const music = typeof week.music === "string" ? JSON.parse(week.music) : week.music;
  const top = EMOJIS.find((e) => e.kind === week.topReaction)?.emoji || "—";

  useEffect(() => {
    if (music) playMusic(music, { key: "week-recap" });
    return () => stopMusic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSlide((s) => (s < slides - 1 ? s + 1 : s)), 4500);
    return () => clearTimeout(timer);
  }, [slide]);

  const share = () => {
    sessionStorage.setItem(
      "onvm_story_prefill",
      JSON.stringify({
        text: `${week.total} moment${week.total > 1 ? "s" : ""} cette semaine${week.streak > 1 ? `\nSérie de ${week.streak} jours ⚡` : " ⚡"}`,
        background: "nuit",
        overlays: [
          { id: `w${Date.now()}`, kind: "sticker", style: "yellow", text: `🏆 ${week.onTime}/${week.total} à l’heure`, x: 50, y: 30, rotate: -4 },
          ...(week.reactions ? [{ id: `w${Date.now()}r`, kind: "sticker", style: "violet", text: `${top} ${week.reactions} réactions`, x: 50, y: 70, rotate: 3 }] : []),
        ],
        music,
      })
    );
    stopMusic();
    navigate("/create-story");
  };

  const fan = moments.slice(-3);

  return createPortal(
    <div className="onvm-week" role="dialog" aria-label="Ta semaine en moments" onClick={() => setSlide((s) => Math.min(slides - 1, s + 1))}>
      <div className="onvm-week__bars">
        {Array.from({ length: slides }, (_, i) => (
          <span key={i} className={i < slide ? "is-done" : i === slide ? "is-now" : ""} />
        ))}
      </div>
      <button type="button" className="onvm-week__close" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Fermer">
        <FiX />
      </button>
      <span className="onvm-week__kicker">TA SEMAINE EN MOMENTS · {range(week.from, week.to)}</span>

      {slide === 0 && (
        <div className="onvm-week__slide" key="s0">
          <p className="onvm-week__big">
            7 jours,
            <br />
            {week.total} moment{week.total > 1 ? "s" : ""}.
            <br />
            {week.total >= 7 ? "Série intacte ⚡" : week.streak > 1 ? `Série de ${week.streak} jours ⚡` : "On continue ⚡"}
          </p>
          <div className="onvm-week__fan">
            {fan.map((m, i) => (
              <div key={m.id} className={`onvm-week__card is-${i}`}>
                {m.mediaKind === "video" ? <video src={m.mediaUrl} muted playsInline autoPlay loop /> : <img src={m.mediaUrl} alt="" />}
                <small>{label(m.day)}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      {slide === 1 && (
        <div className="onvm-week__slide" key="s1">
          <p className="onvm-week__big is-small">Ta semaine, jour par jour</p>
          <div className="onvm-week__grid">
            {moments.map((m) => (
              <div key={m.id}>
                {m.mediaKind === "video" ? <video src={m.mediaUrl} muted playsInline /> : <img src={m.mediaUrl} alt="" />}
                <small>
                  {label(m.day)}
                  {m.late ? " · retard" : ""}
                </small>
              </div>
            ))}
          </div>
        </div>
      )}

      {slide === 2 && (
        <div className="onvm-week__slide" key="s2">
          <p className="onvm-week__big is-small">Tes chiffres</p>
          <div className="onvm-week__stats">
            <span>
              <b>
                {week.onTime}/{week.total}
              </b>
              à l’heure
            </span>
            <span>
              <b>{week.reactions}</b>réactions
            </span>
            <span>
              <b>{top}</b>la + reçue
            </span>
          </div>
          {week.streak > 0 && <p className="onvm-week__streak">⚡ Série en cours : {week.streak} jour{week.streak > 1 ? "s" : ""}</p>}
        </div>
      )}

      {music && <span className="onvm-week__music">♫ {music.title} · {music.artist}</span>}
      <button type="button" className="onvm-week__share" onClick={(e) => { e.stopPropagation(); share(); }}>
        Partager en story
      </button>
    </div>,
    document.body
  );
}
