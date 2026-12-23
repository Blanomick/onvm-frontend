// Plateau Emojis / GIF / Stickers (messages et commentaires)
import { useBackClose } from "../utils/backButton";
import React, { useEffect, useState } from "react";
import { EMOJIS, PACKS, listMyStickers, deleteSticker } from "../utils/stickers";
import StickerMaker from "./StickerMaker";
import "./ExpressionTray.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const RECENT = "onvm_recent_stickers";

function recent() {
  try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; }
}
function remember(item) {
  const key = item.url || item.emoji;
  const list = [item, ...recent().filter((x) => (x.url || x.emoji) !== key)].slice(0, 16);
  try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch { /* rien */ }
}

export default function ExpressionTray({ initialTab = "stickers", showEmojis = true, onEmoji, onGif, onSticker, onClose }) {
  useBackClose(() => onClose?.());
  const [tab, setTab] = useState(initialTab);
  const [pack, setPack] = useState("mine");
  const [mine, setMine] = useState(null);
  const [gifQ, setGifQ] = useState("");
  const [gifs, setGifs] = useState(null);
  const [gifOff, setGifOff] = useState(false);
  const [maker, setMaker] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const load = () => listMyStickers().then(setMine);
    load();
    window.addEventListener("onvm:stickers", load);
    return () => window.removeEventListener("onvm:stickers", load);
  }, []);

  useEffect(() => {
    if (tab !== "gif") return undefined;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/api/comments-plus/gif/search?q=${encodeURIComponent(gifQ)}`);
        const list = r.ok ? await r.json() : [];
        setGifs(list);
        if (!gifQ && !list.length) setGifOff(true);
      } catch {
        setGifs([]);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [tab, gifQ]);

  const sendSticker = (item) => {
    remember(item);
    try { navigator.vibrate?.(8); } catch { /* rien */ }
    onSticker?.(item);
  };

  const recents = recent();
  const items = pack === "mine"
    ? null
    : pack === "recent"
      ? recents
      : (PACKS.find((p) => p.id === pack)?.items || []).map((emoji) => ({ emoji }));

  return (
    <div className="xt" onClick={(e) => e.stopPropagation()}>
      <div className="xt-tabs">
        {showEmojis && <button type="button" className={tab === "emoji" ? "is-on" : ""} onClick={() => setTab("emoji")}>😀 Emojis</button>}
        <button type="button" className={tab === "gif" ? "is-on" : ""} onClick={() => setTab("gif")}>GIF</button>
        <button type="button" className={tab === "stickers" ? "is-on" : ""} onClick={() => setTab("stickers")}>🏷️ Stickers</button>
        {onClose && <button type="button" className="xt-x" onClick={onClose} aria-label="Fermer">✕</button>}
      </div>

      {tab === "emoji" && (
        <div className="xt-emojis">
          {EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => onEmoji?.(e)}>{e}</button>
          ))}
        </div>
      )}

      {tab === "gif" && (
        <div className="xt-gif">
          <input value={gifQ} onChange={(e) => setGifQ(e.target.value)} placeholder="Chercher un GIF" />
          {gifOff && !gifs?.length ? (
            <p className="xt-empty">Les GIF ne sont pas encore activés sur ONVM.</p>
          ) : (
            <div className="xt-gifgrid">
              {gifs === null && <p className="xt-empty">Chargement…</p>}
              {(gifs || []).map((g) => (
                <button key={g.id} type="button" onClick={() => onGif?.(g)}>
                  <img src={g.preview || g.url} alt="" loading="lazy" />
                </button>
              ))}
              {gifs && !gifs.length && !gifOff && <p className="xt-empty">Aucun GIF trouvé.</p>}
            </div>
          )}
        </div>
      )}

      {tab === "stickers" && (
        <>
          <div className="xt-packs">
            <button type="button" className={pack === "mine" ? "is-on" : ""} onClick={() => setPack("mine")} aria-label="Mes stickers">⭐</button>
            {recents.length > 0 && <button type="button" className={pack === "recent" ? "is-on" : ""} onClick={() => setPack("recent")} aria-label="Récents">🕘</button>}
            {PACKS.map((p) => (
              <button key={p.id} type="button" className={pack === p.id ? "is-on" : ""} onClick={() => setPack(p.id)}>{p.icon}</button>
            ))}
            <button type="button" className="xt-new" onClick={() => setMaker(true)} aria-label="Créer un sticker">＋</button>
          </div>
          <div className="xt-grid">
            {pack === "mine" && (
              <>
                <button type="button" className="xt-create" onClick={() => setMaker(true)}>
                  <span>＋</span>Créer
                </button>
                {(mine || []).map((s) => (
                  <div key={s.id} className="xt-cell">
                    <button type="button" onClick={() => (editing ? null : sendSticker({ url: s.url }))}>
                      <img src={s.url} alt="Sticker" loading="lazy" />
                    </button>
                    {editing && (
                      <button type="button" className="xt-del" onClick={() => deleteSticker(s.id)} aria-label="Supprimer">✕</button>
                    )}
                  </div>
                ))}
                {mine && mine.length > 0 && (
                  <button type="button" className="xt-edit" onClick={() => setEditing((v) => !v)}>{editing ? "Terminé" : "Gérer"}</button>
                )}
              </>
            )}
            {items && items.map((it, i) => (
              <div key={`${it.url || it.emoji}-${i}`} className="xt-cell">
                <button type="button" onClick={() => sendSticker(it)}>
                  {it.url ? <img src={it.url} alt="Sticker" loading="lazy" /> : <span className="xt-emo">{it.emoji}</span>}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {maker && <StickerMaker onClose={() => setMaker(false)} onCreated={() => setPack("mine")} />}
    </div>
  );
}
