import React, { useCallback, useEffect, useState } from "react";
import { FiArchive, FiChevronRight, FiLock, FiMoreHorizontal, FiPlus } from "react-icons/fi";
import Sheet, { Row } from "./Sheet";
import PostsOverlay from "./PostsOverlay";
import { plus } from "../../utils/profilePlus";
import { showToast } from "../../utils/toast";
import { postThumb } from "./thumb";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const many = (n) => `${n} publication${n > 1 ? "s" : ""}`;

function Covers({ list }) {
  const cells = [0, 1, 2].map((i) => list[i]);
  return (
    <span className="p2-covers">
      {cells.map((c, i) => {
        const t = c && c.url ? postThumb({ media: [c] }) : null;
        return <i key={i}>{t ? <img src={t.image} alt="" loading="lazy" /> : c?.text ? <em>{c.text}</em> : null}</i>;
      })}
    </span>
  );
}

// Onglet « Gardés » : tout, mes collections, et mes archives
export default function SavedTab({ user, onShare, onArchiveMenu, version }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // { key, title, posts, collection }
  const [naming, setNaming] = useState(null); // { id?, name }
  const [options, setOptions] = useState(false);

  const load = useCallback(() => {
    plus("/collections").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load, version]);

  const show = useCallback(async (key, title, collection) => {
    setOpen({ key, title, collection, posts: null });
    try {
      let posts;
      if (key === "all") {
        const token = localStorage.getItem("token");
        const r = await fetch(`${API}/api/publications/saved?userId=${user.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!r.ok) throw new Error("Impossible de charger tes enregistrements.");
        posts = await r.json();
      } else if (key === "archived") posts = await plus("/me/archived");
      else posts = (await plus(`/collections/${key}/posts`)).posts;
      setOpen((o) => (o?.key === key ? { ...o, posts } : o));
    } catch (e) {
      showToast(e.message, "error");
      setOpen(null);
    }
  }, [user.id]);

  // une archive vient d'être remise, supprimée… : on recharge la liste ouverte
  const openKey = open?.key;
  useEffect(() => {
    if (version && openKey === "archived") show("archived", "Archives");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const saveName = async (e) => {
    e.preventDefault();
    try {
      if (naming.id) {
        const r = await plus(`/collections/${naming.id}`, "PUT", { name: naming.name });
        setOpen((o) => o && { ...o, title: r.name });
      } else await plus("/collections", "POST", { name: naming.name });
      setNaming(null);
      load();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const remove = async () => {
    if (!window.confirm(`Supprimer la collection « ${open.title} » ? Les publications restent dans « Tout ».`)) return;
    try {
      await plus(`/collections/${open.collection}`, "DELETE");
      setOptions(false);
      setOpen(null);
      load();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="p2-saved">
      <p className="p2-priv"><FiLock /> Visible seulement par toi</p>
      {error && <p className="p2-error" role="alert">{error}</p>}
      {!data && !error && <p className="p2-note">Chargement…</p>}
      {data && (
        <>
          <div className="p2-cols">
            <button type="button" onClick={() => show("all", "Tout")}>
              <Covers list={data.all.covers} /><b>Tout</b><small>{many(data.all.count)}</small>
            </button>
            {data.collections.map((c) => (
              <button key={c.id} type="button" onClick={() => show(String(c.id), c.name, c.id)}>
                <Covers list={c.covers} /><b>{c.name}</b><small>{many(c.count)}</small>
              </button>
            ))}
            <button type="button" className="is-new" onClick={() => setNaming({ name: "" })}>
              <span className="p2-covers"><FiPlus /></span><b>Nouvelle collection</b>
            </button>
          </div>
          {data.all.count === 0 && <p className="p2-note">Touche 🔖 sous une publication ou une vidéo pour la garder ici.</p>}
          {data.archived > 0 && (
            <Row icon={<FiArchive />} note={many(data.archived)} end={<FiChevronRight />} onClick={() => show("archived", "Archives")}>Mes archives</Row>
          )}
        </>
      )}

      {open && (
        <PostsOverlay
          title={open.title}
          posts={open.posts}
          empty={open.collection ? "Cette collection est vide. Touche 🔖 sous une publication pour la ranger ici." : "Rien ici pour l’instant."}
          onShare={open.key === "archived" ? undefined : onShare}
          onMenu={open.key === "archived" ? onArchiveMenu : undefined}
          right={open.collection && (
            <button type="button" className="p2-round" onClick={() => setOptions(true)} aria-label="Options de la collection"><FiMoreHorizontal /></button>
          )}
          onClose={() => { setOpen(null); load(); }}
        />
      )}
      {options && open && (
        <Sheet title={open.title} onClose={() => setOptions(false)}>
          <Row icon="✏️" onClick={() => { setOptions(false); setNaming({ id: open.collection, name: open.title }); }}>Renommer</Row>
          <Row icon="🗑️" danger note="Les publications restent dans « Tout »" onClick={remove}>Supprimer la collection</Row>
        </Sheet>
      )}
      {naming && (
        <Sheet title={naming.id ? "Renommer" : "Nouvelle collection"} onClose={() => setNaming(null)}>
          <form className="p2-new" onSubmit={saveName}>
            <input autoFocus value={naming.name} maxLength={40} placeholder="Recettes, Business…" aria-label="Nom de la collection" onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
            <button type="submit" disabled={!naming.name.trim()}>{naming.id ? "Renommer" : "Créer"}</button>
          </form>
        </Sheet>
      )}
    </div>
  );
}
