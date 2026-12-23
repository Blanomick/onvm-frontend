import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiSend, FiShare2, FiPlus, FiCheck } from "react-icons/fi";
import { sendToOnvmFriend } from "../../utils/share";
import { showToast } from "../../utils/toast";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${API}${url.startsWith("/") ? "" : "/"}${url}`;
}

function ago(value) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 60 ? `il y a ${minutes} min` : `il y a ${Math.round(minutes / 60)} h`;
}

function headers() {
  const token = localStorage.getItem("token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// « Qui a vu ta story » : chiffres, filtres, réactions, réponses aux stickers
export function StoryInsights({ story, data, results, currentUser, onClose }) {
  useBackClose(() => onClose?.());
  const navigate = useNavigate();
  const [tab, setTab] = useState("all");
  const [writing, setWriting] = useState(null); // personne à qui répondre
  const [text, setText] = useState("");

  const people = data?.people || [];
  const list = tab === "reactions" ? people.filter((p) => p.emoji) : tab === "replies" ? people.filter((p) => p.reply) : people;
  const stickers = Object.entries(results || {}).map(([id, r]) => ({ id, ...r, overlay: (story.overlays || []).find((o) => o.id === id) }));

  const send = async () => {
    if (!text.trim()) return;
    try {
      await sendToOnvmFriend({ fromId: currentUser.id, toId: writing.id, url: "", text: text.trim() });
      showToast(`Envoyé à ${writing.username}`, "success");
      setWriting(null);
      setText("");
    } catch (error) {
      showToast(error.message, "error");
    }
  };

  const shareAnswer = (question, answer) => {
    sessionStorage.setItem(
      "onvm_story_prefill",
      JSON.stringify({
        text: answer.value,
        background: "nuit",
        overlays: [{ id: `q${Date.now()}`, kind: "sticker", style: "violet", text: `❓ ${question}`, x: 50, y: 28, rotate: -2 }],
      })
    );
    navigate("/create-story");
  };

  return (
    <div className="onvm-sheet2__back is-over" onClick={onClose} role="presentation">
      <div className="onvm-sheet2 onvm-insights" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet2__grip" />
        <h3>Qui a vu ta story</h3>
        <div className="onvm-insights__stats">
          <span>
            <b>{data?.counts.views ?? "…"}</b>vues
          </span>
          <span>
            <b>{data?.counts.reactions ?? "…"}</b>réactions
          </span>
          <span>
            <b>{data?.counts.replies ?? "…"}</b>réponses
          </span>
          {data?.counts.stuck > 0 && (
            <span>
              <b>{data.counts.stuck}</b>collés
            </span>
          )}
        </div>

        {data?.voices?.length > 0 && (
          <div className="onvm-insights__voices">
            <h4>🎙️ Réponses vocales</h4>
            {data.voices.map((v) => (
              <div key={v.id} className="onvm-insights__voice">
                <img src={avatar(v.profilePicture)} alt="" data-avatar="true" />
                <span>
                  <b>{v.username}</b>
                  <audio src={v.url} controls preload="none" />
                </span>
              </div>
            ))}
          </div>
        )}

        {stickers.length > 0 && (
          <div className="onvm-insights__stickers">
            {stickers.map((st) => (
              <div key={st.id} className="onvm-insights__sticker">
                <b>
                  {st.kind === "question" ? "❓" : st.kind === "poll" ? "📊" : st.overlay?.emoji || "😍"} {st.overlay?.text}
                </b>
                {st.kind === "poll" && (
                  <small>
                    {(st.overlay?.options || ["Oui", "Non"]).map((o, i) => `${o} : ${st.counts?.[i] || 0}`).join(" · ")}
                  </small>
                )}
                {st.kind === "slider" && <small>{st.total ? `Moyenne ${st.average} % · ${st.total} réponses` : "Pas encore de réponse"}</small>}
                {st.kind === "question" &&
                  (st.answers?.length ? (
                    <div className="onvm-insights__answers">
                      {st.answers.map((a) => (
                        <button key={`${a.userId}`} type="button" onClick={() => shareAnswer(st.overlay?.text, a)}>
                          <img src={avatar(a.profilePicture)} alt="" data-avatar="true" />
                          <span>
                            <small>{a.username}</small>
                            {a.value}
                          </span>
                          <FiShare2 aria-label="Partager en story" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <small>Pas encore de réponse</small>
                  ))}
              </div>
            ))}
          </div>
        )}

        <div className="onvm-insights__tabs">
          {[
            ["all", "Tous"],
            ["reactions", "Réactions"],
            ["replies", "Réponses"],
          ].map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="onvm-insights__list">
          {!data && <p className="onvm-sheet2__sub">Chargement…</p>}
          {data && !list.length && <p className="onvm-sheet2__sub">Personne pour l’instant.</p>}
          {list.map((p) => (
            <div key={p.id} className="onvm-insights__row">
              <img src={avatar(p.profilePicture)} alt="" data-avatar="true" onClick={() => navigate(`/profile/${p.id}`)} />
              <span>
                <b>
                  {p.username}
                  {p.close && <em>★ proche</em>}
                </b>
                <small>
                  {ago(p.at)}
                  {p.times > 1 ? ` · ${p.times} fois` : ""}
                </small>
              </span>
              {p.reply && <q>{p.reply}</q>}
              {p.emoji && !p.reply && <i>{p.emoji}</i>}
              <button type="button" onClick={() => setWriting(p)} aria-label={`Écrire à ${p.username}`}>
                💬
              </button>
            </div>
          ))}
        </div>

        {writing && (
          <div className="onvm-sheet2__ask">
            <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder={`Écrire à ${writing.username}…`} />
            <button type="button" onClick={send}>
              <FiSend />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const EMOJIS = ["⭐", "🍗", "💼", "⚽", "🎧", "✈️", "❤️", "🎉", "📚", "🙏"];

// Garder une story « À la une » sur le profil
export function HighlightSheet({ story, onClose }) {
  useBackClose(() => onClose?.());
  const [list, setList] = useState(null);
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState("⭐");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/stories/highlights/mine`, { headers: headers() })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setList(Array.isArray(d) ? d : []))
      .catch(() => setList([]));
  }, []);

  const save = async (body) => {
    setBusy(true);
    try {
      const r = await fetch(`${API}/api/stories/highlights`, { method: "POST", headers: headers(), body: JSON.stringify({ storyId: story.id, ...body }) });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error || "Impossible.");
      showToast("Ajoutée à la une 📌", "success");
      onClose();
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="onvm-sheet2__back is-over" onClick={onClose} role="presentation">
      <div className="onvm-sheet2" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet2__grip" />
        <h3>Garder à la une</h3>
        <p className="onvm-sheet2__sub">Elle restera sur ton profil après 24 h.</p>
        {list?.length > 0 && (
          <div className="onvm-hlpick">
            {list.map((h) => (
              <button key={h.id} type="button" disabled={busy} onClick={() => save({ highlightId: h.id })}>
                <i>{h.emoji || "⭐"}</i>
                {h.title}
              </button>
            ))}
          </div>
        )}
        <p className="onvm-sheet2__label">
          <FiPlus /> Nouvelle « À la une »
        </p>
        <div className="onvm-sheet2__emojipick">
          {EMOJIS.map((e) => (
            <button key={e} type="button" className={emoji === e ? "is-on" : ""} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
        <div className="onvm-sheet2__ask">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nom (ex. Maquis, Taf, Foot…)" maxLength={30} />
          <button type="button" disabled={!title.trim() || busy} onClick={() => save({ title: title.trim(), emoji })}>
            <FiCheck />
          </button>
        </div>
      </div>
    </div>
  );
}
