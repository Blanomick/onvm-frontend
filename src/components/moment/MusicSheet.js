import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useRef, useState } from "react";
import { FiSearch, FiMusic, FiUpload, FiPlay, FiPause } from "react-icons/fi";
import { musicApi, playMusic, stopMusic, onMusicChange, playingKey, rememberPreview } from "./music";
import { uploadChatFile } from "../../utils/chatUpload";
import { showToast } from "../../utils/toast";

const TABS = [
  { id: "trending", label: "🔥 Tendances" },
  { id: "onvm", label: "Sons ONVM" },
];

export function Cover({ music, size = 50 }) {
  return music?.cover ? (
    <img className="onvm-music-cover" src={music.cover} alt="" style={{ width: size, height: size }} />
  ) : (
    <span className="onvm-music-cover is-empty" style={{ width: size, height: size }}>
      <FiMusic />
    </span>
  );
}

export default function MusicSheet({ onPick, onClose }) {
  useBackClose(() => onClose?.());
  const [tab, setTab] = useState("trending");
  const [query, setQuery] = useState("");
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(playingKey());
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => onMusicChange(setPlaying), []);
  useEffect(() => () => stopMusic(), []);

  useEffect(() => {
    let stopped = false;
    setList(null);
    setError("");
    const q = query.trim();
    const timer = setTimeout(
      () => {
        const path = q ? `/search?q=${encodeURIComponent(q)}` : tab === "onvm" ? "/sounds" : "/trending";
        musicApi(path)
          .then((data) => {
            if (stopped) return;
            const items = Array.isArray(data) ? data : [];
            items.forEach(rememberPreview);
            setList(items);
          })
          .catch((e) => !stopped && (setList([]), setError(e.message)));
      },
      q ? 400 : 0
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tab, query]);

  const keyOf = (m) => `pick-${m.source}-${m.id}`;

  const toggle = (music) => {
    if (playing === keyOf(music)) stopMusic();
    else playMusic({ ...music, start: 0, duration: 30 }, { key: keyOf(music) });
  };

  const importSound = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadChatFile(file);
      const sound = await musicApi("/sounds", {
        method: "POST",
        body: JSON.stringify({ url: uploaded.media_url, title: file.name }),
      });
      onPick(sound);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="onvm-music__back" onClick={onClose} role="presentation">
      <div className="onvm-music" role="dialog" aria-label="Ajouter une musique" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-music__grip" aria-hidden="true" />
        <h3>Ajoute une musique</h3>
        <label className="onvm-music__search">
          <FiSearch aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un titre, un artiste…" />
        </label>
        {!query.trim() && (
          <div className="onvm-music__tabs">
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? "is-on" : ""} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div className="onvm-music__list">
          {!list && <p className="onvm-music__empty">Chargement…</p>}
          {list && list.length === 0 && (
            <p className="onvm-music__empty">
              {error || (tab === "onvm" && !query ? "Aucun son importé pour l’instant. Sois le premier !" : "Aucun résultat.")}
            </p>
          )}
          {(list || []).map((music) => {
            const on = playing === keyOf(music);
            return (
              <div key={keyOf(music)} className={`onvm-music__row ${on ? "is-on" : ""}`}>
                <button type="button" className="onvm-music__play" onClick={() => toggle(music)} aria-label={on ? "Pause" : "Écouter"}>
                  <Cover music={music} />
                  <span className="onvm-music__icon">{on ? <FiPause /> : <FiPlay />}</span>
                </button>
                <button type="button" className="onvm-music__info" onClick={() => toggle(music)}>
                  <b>
                    {music.title}
                    {on && (
                      <span className="onvm-music__eq" aria-hidden="true">
                        <i /> <i /> <i />
                      </span>
                    )}
                  </b>
                  <small>
                    {music.artist}
                    {music.uses ? ` · ${music.uses} moment${music.uses > 1 ? "s" : ""}` : ""}
                  </small>
                </button>
                <button type="button" className="onvm-music__use" onClick={() => onPick(music)}>
                  Utiliser
                </button>
              </div>
            );
          })}
        </div>

        <button type="button" className="onvm-music__import" onClick={() => fileRef.current?.click()} disabled={uploading}>
          <FiUpload aria-hidden="true" /> {uploading ? "Import du son…" : "Importer mon propre son"}
        </button>
        <input ref={fileRef} type="file" accept="audio/*" hidden onChange={importSound} />
      </div>
    </div>
  );
}
