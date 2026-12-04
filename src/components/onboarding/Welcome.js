import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiBell, FiCheck, FiMapPin, FiSearch, FiUserPlus, FiZap } from "react-icons/fi";
import { enableNativePush, enableWebPush, isNativeApp } from "../../utils/push";
import { showToast } from "../../utils/toast";
import "./Welcome.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function avatar(url) {
  if (!url || /default-profile/i.test(url)) return "/default-profile.svg";
  return /^https?:\/\//.test(url) ? url : `${apiUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

function fold(text) {
  return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Accueil des nouveaux : zone → personnes à suivre → notifications
export default function Welcome({ user }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [communes, setCommunes] = useState([]);
  const [query, setQuery] = useState("");
  const [commune, setCommune] = useState(null);
  const [people, setPeople] = useState(null);
  const [followed, setFollowed] = useState({});
  const [notif, setNotif] = useState("idle");

  useEffect(() => {
    fetch(`${apiUrl}/api/discover/communes`)
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => setCommunes(Array.isArray(list) ? list : []))
      .catch(() => setCommunes([]));
  }, []);

  useEffect(() => {
    if (step !== 1) return;
    setPeople(null);
    const params = new URLSearchParams();
    if (user?.id) params.set("userId", user.id);
    if (commune) params.set("commune", commune);
    fetch(`${apiUrl}/api/discover/suggestions?${params}`, { headers: authHeaders() })
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => setPeople(Array.isArray(list) ? list : []))
      .catch(() => setPeople([]));
  }, [step, commune, user?.id]);

  const pickCommune = async (name) => {
    setCommune(name);
    try {
      const saved = JSON.parse(localStorage.getItem("user") || "null");
      if (saved) localStorage.setItem("user", JSON.stringify({ ...saved, commune: name }));
    } catch {
      // ignore
    }
    fetch(`${apiUrl}/api/discover/commune`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ commune: name }),
    }).catch(() => undefined);
    setStep(1);
  };

  const follow = async (person) => {
    if (followed[person.id]) return;
    setFollowed((current) => ({ ...current, [person.id]: true }));
    try {
      const response = await fetch(`${apiUrl}/api/users/follow`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ followerId: user.id, followingId: person.id }),
      });
      if (!response.ok && response.status !== 400) throw new Error();
    } catch {
      setFollowed((current) => ({ ...current, [person.id]: false }));
      showToast("Abonnement impossible, réessaie.", "error");
    }
  };

  const enableNotifications = async () => {
    setNotif("asking");
    try {
      const result = isNativeApp() ? await enableNativePush() : await enableWebPush(true);
      setNotif(result === "granted" ? "granted" : "denied");
      if (result === "granted") showToast("Notifications activées", "success");
    } catch {
      setNotif("denied");
    }
  };

  const finish = () => {
    try {
      localStorage.setItem("onvm_onboarded", "1");
    } catch {
      // ignore
    }
    navigate("/autour", { replace: true });
  };

  const followCount = Object.values(followed).filter(Boolean).length;
  const visibleCommunes = communes.filter((name) => fold(name).includes(fold(query)));

  return (
    <main className="onvm-welcome">
      <header className="onvm-welcome__top">
        <div className="onvm-welcome__dots" aria-label={`Étape ${step + 1} sur 3`}>
          {[0, 1, 2].map((index) => (
            <span key={index} className={index <= step ? "is-on" : ""} />
          ))}
        </div>
        <button type="button" className="onvm-welcome__skip" onClick={() => (step < 2 ? setStep(step + 1) : finish())}>
          Passer
        </button>
      </header>

      {step === 0 && (
        <section className="onvm-welcome__step">
          <span className="onvm-welcome__icon" aria-hidden="true">
            <FiMapPin />
          </span>
          <h1>Bienvenue{user?.username ? `, ${user.username}` : ""} !</h1>
          <p>Où es-tu ? On te montrera ce qui se passe près de chez toi.</p>

          <label className="onvm-welcome__search">
            <FiSearch aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cherche ta ville ou ta commune"
              aria-label="Cherche ta ville ou ta commune"
            />
          </label>
          <div className="onvm-welcome__chips">
            {visibleCommunes.map((name) => (
              <button
                key={name}
                type="button"
                className={commune === name ? "is-active" : ""}
                onClick={() => pickCommune(name)}
              >
                {name}
              </button>
            ))}
            {communes.length === 0 && <span className="onvm-skeleton" style={{ width: "100%", height: 90 }} />}
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="onvm-welcome__step">
          <span className="onvm-welcome__icon" aria-hidden="true">
            <FiUserPlus />
          </span>
          <h1>Suis quelques personnes</h1>
          <p>Leurs moments, lives et publications apparaîtront chez toi. Commence par 3.</p>

          <ul className="onvm-welcome__people">
            {!people &&
              [0, 1, 2].map((index) => (
                <li key={index}>
                  <span className="onvm-skeleton" style={{ width: "100%", height: 52 }} />
                </li>
              ))}
            {(people || []).map((person) => (
              <li key={person.id}>
                <img src={avatar(person.profilePicture)} alt="" data-avatar="true" />
                <span>
                  <strong>{person.username}</strong>
                  <small>
                    {person.commune ? `${person.commune} · ` : ""}
                    {person.followers} abonné{person.followers > 1 ? "s" : ""}
                  </small>
                </span>
                <button
                  type="button"
                  className={followed[person.id] ? "is-done" : ""}
                  aria-pressed={Boolean(followed[person.id])}
                  onClick={() => follow(person)}
                >
                  {followed[person.id] ? (
                    <>
                      <FiCheck aria-hidden="true" /> Suivi
                    </>
                  ) : (
                    "Suivre"
                  )}
                </button>
              </li>
            ))}
            {people && people.length === 0 && <p className="onvm-welcome__muted">Tu es parmi les premiers ici : invite tes amis avec ton QR code !</p>}
          </ul>

          <button type="button" className="onvm-welcome__cta" onClick={() => setStep(2)}>
            {followCount >= 3 ? "Continuer" : `Continuer (${followCount}/3)`}
          </button>
        </section>
      )}

      {step === 2 && (
        <section className="onvm-welcome__step">
          <span className="onvm-welcome__icon is-accent" aria-hidden="true">
            <FiZap />
          </span>
          <h1>Ne rate pas le moment</h1>
          <p>
            Chaque jour, à une heure surprise, tout le monde reçoit le même défi et a 10 minutes pour poster. Active les
            notifications pour être prévenu, ainsi que pour tes messages et tes appels.
          </p>

          <div className="onvm-welcome__preview" aria-hidden="true">
            <FiBell />
            <span>
              <strong>⚡ C’est le moment !</strong>
              Ce que tu manges, maintenant — tu as 10 minutes.
            </span>
          </div>

          {notif !== "granted" ? (
            <button type="button" className="onvm-welcome__cta" onClick={enableNotifications} disabled={notif === "asking"}>
              {notif === "asking" ? "…" : "Activer les notifications"}
            </button>
          ) : (
            <p className="onvm-welcome__ok">
              <FiCheck aria-hidden="true" /> Notifications activées
            </p>
          )}
          {notif === "denied" && (
            <p className="onvm-welcome__muted">
              Les notifications sont bloquées. Tu pourras les autoriser plus tard dans les réglages du téléphone.
            </p>
          )}
          <button type="button" className={notif === "granted" ? "onvm-welcome__cta" : "onvm-welcome__ghost"} onClick={finish}>
            C’est parti
          </button>
        </section>
      )}
    </main>
  );
}
