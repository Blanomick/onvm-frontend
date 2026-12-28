import React, { useEffect, useState } from "react";
import { FiBookmark, FiCheck, FiPlus } from "react-icons/fi";
import Sheet, { Row } from "./Sheet";
import { plus } from "../../utils/profilePlus";
import { showToast } from "../../utils/toast";
import { postThumb } from "./thumb";

const Tick = ({ on }) => <em className={`p2-tick ${on ? "is-on" : ""}`}>{on && <FiCheck />}</em>;

// Après un toucher sur 🔖 : la publication est gardée, on choisit où la ranger
export default function SaveSheet({ postId, onRemove, onClose }) {
  const [list, setList] = useState(null);
  const [picked, setPicked] = useState([]);
  const [name, setName] = useState(null); // null = champ fermé
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    plus(`/collections?publicationId=${postId}`)
      .then((d) => {
        if (stopped) return;
        setList(d.collections);
        setPicked(d.collections.filter((c) => c.has).map((c) => c.id));
      })
      .catch((e) => !stopped && setError(e.message));
    return () => { stopped = true; };
  }, [postId]);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const c = await plus("/collections", "POST", { name });
      setList((l) => [...(l || []), c]);
      setPicked((p) => [...p, c.id]);
      setName(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const done = async () => {
    if (!list) { onClose?.(); return; }
    setBusy(true);
    try {
      await plus(`/saves/${postId}`, "PUT", { collections: picked });
      if (picked.length) showToast("Rangée 🔖", "success");
      onClose?.();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Gardé"
      onClose={onClose}
      right={<button type="button" className="p2-textbtn" onClick={() => { onRemove?.(); onClose?.(); }}>Retirer</button>}
    >
      <div className="p2-scroll">
        <div className="p2-row is-still"><i><FiBookmark /></i><span><b>Tout</b><small>Toujours rangé ici</small></span><Tick on /></div>
        {!list && !error && <p className="p2-note">Chargement de tes collections…</p>}
        {(list || []).map((c) => {
          const cover = c.covers[0] && postThumb({ media: [c.covers[0]] });
          return (
            <Row
              key={c.id}
              icon={cover ? <img src={cover.image} alt="" /> : <FiBookmark />}
              note={`${c.count} publication${c.count > 1 ? "s" : ""}`}
              end={<Tick on={picked.includes(c.id)} />}
              onClick={() => toggle(c.id)}
            >
              {c.name}
            </Row>
          );
        })}
        {name === null ? (
          <Row icon={<FiPlus />} onClick={() => setName("")} disabled={!list}>Nouvelle collection</Row>
        ) : (
          <form className="p2-new" onSubmit={(e) => { e.preventDefault(); create(); }}>
            <input autoFocus value={name} maxLength={40} placeholder="Recettes, Business…" aria-label="Nom de la collection" onChange={(e) => setName(e.target.value)} />
            <button type="submit" disabled={!name.trim() || busy}>Créer</button>
          </form>
        )}
      </div>
      {error && <p className="p2-error" role="alert">{error}</p>}
      <button type="button" className="p2-main" onClick={done} disabled={busy}>Terminé</button>
    </Sheet>
  );
}
