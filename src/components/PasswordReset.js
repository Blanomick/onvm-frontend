import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FiArrowLeft, FiCheck, FiEye, FiEyeOff, FiLock, FiMail } from "react-icons/fi";
import "./Auth.css";

const apiUrl = (process.env.REACT_APP_API_URL || "").trim().replace(/\/+$/, "");

async function post(path, body) {
  const response = await fetch(`${apiUrl}/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Une erreur est survenue.");
  return data;
}

function Shell({ title, sub, children }) {
  return (
    <main className="onvm-auth onvm-auth--simple">
      <section className="onvm-auth__hero">
        <div className="onvm-auth__brand">
          <img src="/onvm-logo.png" alt="" width="40" height="40" />
          <span>ONVM</span>
        </div>
      </section>
      <section className="onvm-auth__panel">
        <div className="onvm-auth__card">
          <Link to="/auth" className="onvm-auth__back">
            <FiArrowLeft aria-hidden="true" /> Retour à la connexion
          </Link>
          <h2>{title}</h2>
          <p className="onvm-auth__sub">{sub}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

// « Mot de passe oublié » : demande du lien par e-mail
export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setError("Indique ton adresse e-mail.");
      return;
    }
    setError("");
    setState("sending");
    try {
      await post("forgot-password", { email: email.trim() });
      setState("sent");
    } catch (submitError) {
      setError(submitError.message);
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <Shell title="Regarde tes e-mails" sub={`Si un compte existe pour ${email.trim()}, tu vas recevoir un lien pour choisir un nouveau mot de passe. Il est valable 1 heure.`}>
        <div className="onvm-auth__done">
          <FiCheck aria-hidden="true" />
          <p>Pense à vérifier tes spams si tu ne vois rien d’ici quelques minutes.</p>
        </div>
        <button type="button" className="onvm-auth__submit" onClick={() => setState("idle")}>
          Renvoyer le lien
        </button>
      </Shell>
    );
  }

  return (
    <Shell title="Mot de passe oublié ?" sub="Indique l’e-mail de ton compte : on t’envoie un lien pour en choisir un nouveau.">
      <form className="onvm-auth__form" onSubmit={submit} noValidate>
        <div className="onvm-auth__field">
          <label htmlFor="onvm-forgot-email">Adresse e-mail</label>
          <div className="onvm-auth__input">
            <FiMail aria-hidden="true" />
            <input
              id="onvm-forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              placeholder="ton@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={state === "sending"}
            />
          </div>
        </div>
        {error && <p className="onvm-auth__error" role="alert">{error}</p>}
        <button className="onvm-auth__submit" type="submit" disabled={state === "sending"}>
          {state === "sending" && <span className="onvm-auth__spinner" aria-hidden="true" />}
          {state === "sending" ? "Envoi…" : "Envoyer le lien"}
        </button>
      </form>
    </Shell>
  );
}

// Lien reçu par e-mail : choisir le nouveau mot de passe
export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const mismatch = confirm && password !== confirm;

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Le mot de passe doit faire au moins 8 caractères.");
      return;
    }
    if (password !== confirm) {
      setError("Les deux mots de passe sont différents.");
      return;
    }
    setError("");
    setState("sending");
    try {
      await post("reset-password", { token, password });
      setState("done");
      setTimeout(() => navigate("/auth", { replace: true }), 2500);
    } catch (submitError) {
      setError(submitError.message);
      setState("idle");
    }
  };

  if (!token) {
    return (
      <Shell title="Lien incomplet" sub="Ce lien ne contient pas de code. Refais une demande de réinitialisation.">
        <Link to="/mot-de-passe-oublie" className="onvm-auth__submit">Refaire une demande</Link>
      </Shell>
    );
  }

  if (state === "done") {
    return (
      <Shell title="C’est fait !" sub="Ton mot de passe a été changé. Tu vas être redirigé vers la connexion.">
        <div className="onvm-auth__done">
          <FiCheck aria-hidden="true" />
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Nouveau mot de passe" sub="Choisis un mot de passe d’au moins 8 caractères.">
      <form className="onvm-auth__form" onSubmit={submit} noValidate>
        <div className="onvm-auth__field">
          <label htmlFor="onvm-new-password">Nouveau mot de passe</label>
          <div className="onvm-auth__input">
            <FiLock aria-hidden="true" />
            <input
              id="onvm-new-password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder="8 caractères ou plus"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={state === "sending"}
            />
            <button
              type="button"
              className="onvm-auth__visibility"
              aria-label={show ? "Masquer" : "Afficher"}
              onClick={() => setShow((value) => !value)}
            >
              {show ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="onvm-auth__field">
          <label htmlFor="onvm-new-confirm">Confirmer</label>
          <div className={`onvm-auth__input ${mismatch ? "is-invalid" : ""}`}>
            <FiLock aria-hidden="true" />
            <input
              id="onvm-new-confirm"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Saisis-le à nouveau"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              disabled={state === "sending"}
            />
            {confirm && !mismatch && <FiCheck className="onvm-auth__ok" aria-label="Identiques" />}
          </div>
        </div>
        {error && <p className="onvm-auth__error" role="alert">{error}</p>}
        <button className="onvm-auth__submit" type="submit" disabled={state === "sending"}>
          {state === "sending" && <span className="onvm-auth__spinner" aria-hidden="true" />}
          {state === "sending" ? "Enregistrement…" : "Changer mon mot de passe"}
        </button>
      </form>
    </Shell>
  );
}
