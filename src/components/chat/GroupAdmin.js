import { useBackClose } from "../../utils/backButton";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ProfileAvatar from "../ProfileAvatar";
import { showToast } from "../../utils/toast";
import "./GroupAdmin.css";

const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");
const headers = () => {
  const t = localStorage.getItem("token");
  return { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) };
};
async function call(path, method = "POST", body) {
  const r = await fetch(`${API}/api/group-admin${path}`, { method, headers: headers(), body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.error || "Action impossible.");
  return d;
}

export const ROLE_BADGE = { admin: "👑 Admin", mod: "🛡️ Modo" };

// Menu d'un membre (selon mon rôle)
export function MemberSheet({ groupId, member, myRole, onClose, onChanged, onRemove }) {
  useBackClose(() => onClose?.());
  const [muteOpen, setMuteOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const close = () => { setClosing(true); window.setTimeout(onClose, 200); };
  const admin = myRole === "admin";
  const run = async (fn, ok) => {
    try { await fn(); showToast(ok, "success"); onChanged?.(); close(); } catch (e) { showToast(e.message, "error"); }
  };
  const muted = member.muted_until && new Date(member.muted_until) > new Date();
  const canMute = admin ? member.role !== "admin" : member.role === "member";

  return createPortal(
    <div className={`ga-sheet ${closing ? "is-closing" : ""}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="ga-sheet__panel">
        <div className="ga-sheet__grab" />
        <div className="ga-sheet__who">
          <ProfileAvatar src={member.profilePicture} name={member.username} size={46} />
          <div><b>{member.username}</b><small>{ROLE_BADGE[member.role] || "Membre"}{muted ? " · 🔇 en sourdine" : ""}</small></div>
        </div>
        {admin && member.role !== "admin" && (
          <button type="button" className="ga-act" onClick={() => run(() => call(`/${groupId}/members/${member.id}/role`, "POST", { role: "admin" }), `👑 ${member.username} est maintenant admin`)}>
            <span>👑</span>Nommer admin
          </button>
        )}
        {admin && member.role !== "mod" && (
          <button type="button" className="ga-act" onClick={() => run(() => call(`/${groupId}/members/${member.id}/role`, "POST", { role: "mod" }), `🛡️ ${member.username} est maintenant modérateur`)}>
            <span>🛡️</span>Nommer modérateur
          </button>
        )}
        {admin && member.role !== "member" && (
          <button type="button" className="ga-act" onClick={() => run(() => call(`/${groupId}/members/${member.id}/role`, "POST", { role: "member" }), `${member.username} redevient membre`)}>
            <span>↩️</span>Retirer son rôle
          </button>
        )}
        {canMute && (muted ? (
          <button type="button" className="ga-act" onClick={() => run(() => call(`/${groupId}/members/${member.id}/mute`, "POST", { minutes: 0 }), `🔊 ${member.username} peut de nouveau écrire`)}>
            <span>🔊</span>Enlever la sourdine
          </button>
        ) : (
          <>
            <button type="button" className="ga-act" onClick={() => setMuteOpen((v) => !v)}><span>🔇</span>Mettre en sourdine</button>
            {muteOpen && (
              <div className="ga-durs">
                {[[60, "1 h"], [1440, "24 h"], [10080, "7 jours"]].map(([m, l]) => (
                  <button key={m} type="button" onClick={() => run(() => call(`/${groupId}/members/${member.id}/mute`, "POST", { minutes: m }), `🔇 ${member.username} en sourdine (${l})`)}>{l}</button>
                ))}
              </div>
            )}
          </>
        ))}
        {admin && (
          <button type="button" className="ga-act" onClick={() => { close(); onRemove?.(member); }}><span>🤫</span>Retirer du cercle (en silence)</button>
        )}
        {admin && (
          <button type="button" className="ga-act is-red" onClick={() => {
            if (!window.confirm(`Bannir ${member.username} ? Il ne pourra plus revenir, même avec le lien.`)) return;
            run(() => call(`/${groupId}/members/${member.id}/ban`), `⛔ ${member.username} est banni du cercle`);
          }}><span>⛔</span>Bannir : ne pourra plus revenir</button>
        )}
      </div>
    </div>,
    document.body
  );
}

// Réglages réservés aux admins
export function AdminSettings({ group, onChanged }) {
  const [rules, setRules] = useState((group.rules || []).join("\n"));
  const [welcomeText, setWelcomeText] = useState(group.welcome_text || "Bienvenue {prénom} dans le cercle 💜");
  const [bans, setBans] = useState(null);
  const [open, setOpen] = useState("");

  useEffect(() => { setRules((group.rules || []).join("\n")); }, [group.rules]);

  const save = async (patch, ok) => {
    try { await call(`/${group.id}/settings`, "PUT", patch); if (ok) showToast(ok, "success"); onChanged?.(); } catch (e) { showToast(e.message, "error"); }
  };
  const loadBans = () => call(`/${group.id}/bans`, "GET").then((d) => setBans(d.list || [])).catch(() => setBans([]));

  const Toggle = ({ on, onClick }) => (
    <button type="button" role="switch" aria-checked={on} className={`ga-tg ${on ? "is-on" : ""}`} onClick={onClick}><i /></button>
  );

  return (
    <section className="ga-settings">
      <div className="ga-sec">QUI PEUT ÉCRIRE</div>
      <div className="ga-grp">
        <div className="ga-rw"><span className="ga-e">📣</span><span>Mode annonce<small>Seuls les admins écrivent, les autres lisent et réagissent</small></span>
          <Toggle on={group.announce_only} onClick={() => save({ announce_only: !group.announce_only }, !group.announce_only ? "📣 Mode annonce activé" : "💬 Tout le monde peut écrire")} /></div>
        {group.announce_only && (
          <div className="ga-rw"><span className="ga-e">🛡️</span><span>Les modérateurs aussi<small>Peuvent écrire en mode annonce</small></span>
            <Toggle on={group.mods_can_post} onClick={() => save({ mods_can_post: !group.mods_can_post })} /></div>
        )}
      </div>

      <div className="ga-sec">ACCUEIL</div>
      <div className="ga-grp">
        <button type="button" className="ga-rw is-btn" onClick={() => setOpen(open === "rules" ? "" : "rules")}>
          <span className="ga-e">📜</span><span>Règles du cercle<small>{group.rules?.length ? `${group.rules.length} règle(s) à accepter en entrant` : "Aucune règle pour l’instant"}</small></span><span className="ga-chev">{open === "rules" ? "▴" : "›"}</span>
        </button>
        {open === "rules" && (
          <div className="ga-edit">
            <textarea rows={5} value={rules} onChange={(e) => setRules(e.target.value)} placeholder={"Une règle par ligne\nRespect pour tout le monde\nPas de pub"} />
            <small>Quand tu changes les règles, tous les membres doivent les relire et les accepter.</small>
            <button type="button" onClick={() => save({ rules: rules.split("\n").map((r) => r.trim()).filter(Boolean) }, "📜 Règles enregistrées").then(() => setOpen(""))}>Enregistrer les règles</button>
          </div>
        )}
        <div className="ga-rw"><span className="ga-e">👋</span><span>Message de bienvenue<small>Envoyé tout seul quand quelqu’un rejoint</small></span>
          <Toggle on={group.welcome_enabled} onClick={() => save({ welcome_enabled: !group.welcome_enabled, welcome_text: welcomeText })} /></div>
        {group.welcome_enabled && (
          <div className="ga-edit">
            <input value={welcomeText} maxLength={300} onChange={(e) => setWelcomeText(e.target.value)} />
            <small>{"{prénom}"} est remplacé par le nom du nouveau membre.</small>
            <button type="button" onClick={() => save({ welcome_text: welcomeText }, "👋 Message de bienvenue enregistré")}>Enregistrer</button>
          </div>
        )}
      </div>

      <div className="ga-sec">SÉCURITÉ</div>
      <div className="ga-grp">
        <button type="button" className="ga-rw is-btn" onClick={() => { const n = open === "bans" ? "" : "bans"; setOpen(n); if (n) loadBans(); }}>
          <span className="ga-e">⛔</span><span>Personnes bannies<small>Elles ne peuvent plus rejoindre, même avec le lien</small></span><span className="ga-chev">{open === "bans" ? "▴" : "›"}</span>
        </button>
        {open === "bans" && (bans == null ? <div className="ga-edit"><small>Chargement…</small></div> : !bans.length ? <div className="ga-edit"><small>Personne n’est banni.</small></div> : bans.map((b) => (
          <div key={b.id} className="ga-rw">
            <ProfileAvatar src={b.profilePicture} name={b.username} size={34} />
            <span>{b.username}</span>
            <button type="button" className="ga-unban" onClick={async () => { try { await call(`/${group.id}/bans/${b.id}`, "DELETE"); setBans((l) => l.filter((x) => x.id !== b.id)); showToast(`${b.username} peut de nouveau rejoindre`, "success"); } catch (e) { showToast(e.message, "error"); } }}>Débannir</button>
          </div>
        )))}
      </div>
      <p className="ga-note">📌 Pour épingler, appuie longtemps sur un message (3 au maximum).</p>
    </section>
  );
}
