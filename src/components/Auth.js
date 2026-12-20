import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import './Auth.css';
import {
  FiArrowRight,
  FiCheck,
  FiCompass,
  FiEye,
  FiEyeOff,
  FiGift,
  FiLock,
  FiMail,
  FiPhone,
  FiUser,
  FiUsers,
  FiZap,
} from "react-icons/fi";
const apiUrl = (process.env.REACT_APP_API_URL || '').trim().replace(/\/+$/, '');
const googleClientId = (process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim();
// Google refuse sa connexion dans les applis (WebView) : bouton sur le site seulement
const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('onvm-google-gsi');
    if (existing) {
      existing.addEventListener('load', resolve);
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.id = 'onvm-google-gsi';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

const Auth = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  // Inscription avec son numéro (par défaut, comme WhatsApp) ou son e-mail
  const [method, setMethod] = useState('phone');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    // Lien de parrainage : /auth?ref=CODE → on ouvre l'inscription avec le code
    const ref = params.get('ref') || localStorage.getItem('onvm_ref');
    if (ref) {
      try { localStorage.setItem('onvm_ref', ref); } catch { /* rien */ }
      setReferralCode(ref);
      if (params.get('ref')) setIsLogin(false);
    }
    if (params.get('session') === 'expired') {
      setError('Ta session a expiré. Reconnecte-toi pour continuer.');
    }
  }, [location.search]);

  // Bouton « Continuer avec Google »
  const googleRef = useRef(null);
  const googleEnabled = Boolean(googleClientId) && !isNativeApp();

  useEffect(() => {
    if (!googleEnabled || !googleRef.current) return undefined;
    let cancelled = false;

    const handleCredential = async ({ credential }) => {
      if (!credential || submittingRef.current) return;
      submittingRef.current = true;
      setIsSubmitting(true);
      setError('');
      try {
        const response = await fetch(`${apiUrl}/api/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential }),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.user || !result?.token) {
          throw new Error(result?.message || 'Connexion Google impossible.');
        }
        localStorage.setItem('user', JSON.stringify(result.user));
        localStorage.setItem('token', result.token);
        onLogin(result.user);
        navigate(result.created ? '/bienvenue' : '/autour', { replace: true });
      } catch (googleError) {
        setError(googleError.message);
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    };

    loadGoogleScript()
      .then(() => {
        if (cancelled || !googleRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleCredential,
          ux_mode: 'popup',
        });
        googleRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          locale: 'fr',
          width: Math.min(380, googleRef.current.offsetWidth || 320),
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [googleEnabled, isLogin, navigate, onLogin]);

  const changeMode = (loginMode) => {
    if (submittingRef.current) return;

    setIsLogin(loginMode);
    setError('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submittingRef.current) return;
    setError('');

    if (!apiUrl) {
      setError("L’adresse du serveur n’est pas configurée.");
      return;
    }

    const contactMissing = isLogin
      ? !email.trim()
      : method === 'phone' ? !phone.trim() : !email.trim();
    if (contactMissing || !password || (!isLogin && !username.trim())) {
      setError('Merci de remplir tous les champs obligatoires.');
      return;
    }

    if (!isLogin && password !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch(
        `${apiUrl}/api/auth/${isLogin ? 'login' : 'register'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(isLogin
            ? { identifier: email.trim(), email: email.trim(), password }
            : {
                ...(method === 'email' ? { email: email.trim() } : {}),
                ...(phone.trim() ? { phone: phone.trim() } : {}),
                password,
                username: username.trim(),
                referral_code: referralCode.trim(),
              }),
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || `Le serveur a rencontré une erreur (${response.status}).`
        );
      }

      if (!result?.user || !result?.token) {
        throw new Error(
          'La réponse du serveur est incomplète. Merci de réessayer.'
        );
      }

      if (typeof onLogin !== 'function') {
        throw new Error("La connexion n’est pas correctement configurée.");
      }

      localStorage.setItem('user', JSON.stringify(result.user));
      localStorage.setItem('token', result.token);

      onLogin(result.user);
      // Nouveau compte : petit accueil en 3 écrans
      navigate(isLogin ? '/autour' : '/bienvenue', { replace: true });
    } catch (err) {
      if (err.name === 'AbortError') {
        setError(
          'Le serveur met trop de temps à répondre. Réessaie dans un instant.'
        );
      } else if (err instanceof TypeError) {
        setError(
          'Impossible de joindre le serveur. Vérifie ta connexion et réessaie.'
        );
      } else {
        setError(err.message || 'Une erreur est survenue. Réessaie.');
      }
    } finally {
      window.clearTimeout(timeout);
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Solidité du mot de passe (inscription)
  const strength = (() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return Math.min(4, Math.max(1, score));
  })();
  const strengthLabel = ["", "Faible", "Moyen", "Bon", "Excellent"][strength];
  const mismatch = !isLogin && confirmPassword && password !== confirmPassword;

  return (
    <main className="onvm-auth">
      <section className="onvm-auth__hero" aria-label="Présentation d’ONVM">
        <div className="onvm-auth__brand">
          <img src="/onvm-logo.png" alt="" width="40" height="40" />
          <span>ONVM</span>
        </div>

        <div className="onvm-auth__pitch">
          <h1>
            Vis le moment,
            <br />
            avec les tiens.
          </h1>
          <p>Le réseau de la vraie vie, autour de toi, au moment présent.</p>
        </div>

        <div className="onvm-auth__moment" aria-hidden="true">
          <div className="onvm-auth__moment-head">
            <span>
              <FiZap /> Le moment du jour
            </span>
            <b>04:32</b>
          </div>
          <strong>Ce que tu manges, maintenant</strong>
          <div className="onvm-auth__tiles">
            <i />
            <i />
            <i />
          </div>
        </div>

        <ul className="onvm-auth__points">
          <li>
            <FiZap aria-hidden="true" />
            <span>
              <strong>Le moment du jour</strong>
              Un défi à heure surprise, sans filtre.
            </span>
          </li>
          <li>
            <FiCompass aria-hidden="true" />
            <span>
              <strong>Autour de moi</strong>
              Ce qui se passe près de toi, en direct.
            </span>
          </li>
          <li>
            <FiUsers aria-hidden="true" />
            <span>
              <strong>Tes cercles</strong>
              Tes vrais groupes : famille, amis, équipe.
            </span>
          </li>
        </ul>
      </section>

      <section
        className="onvm-auth__panel"
        aria-label={isLogin ? "Connexion à ONVM" : "Inscription sur ONVM"}
        aria-busy={isSubmitting}
      >
        <div className="onvm-auth__card">
          <h2>{isLogin ? "Content de te revoir" : "Crée ton compte"}</h2>
          <p className="onvm-auth__sub">
            {isLogin
              ? "Connecte-toi pour retrouver tes cercles."
              : "Ça prend moins d’une minute."}
          </p>

          <div className="onvm-auth__modes" role="group" aria-label="Choisir un formulaire">
            <span className={`onvm-auth__modes-thumb ${isLogin ? "" : "is-right"}`} aria-hidden="true" />
            <button
              type="button"
              className={isLogin ? "is-active" : ""}
              aria-pressed={isLogin}
              disabled={isSubmitting}
              onClick={() => changeMode(true)}
            >
              Connexion
            </button>
            <button
              type="button"
              className={!isLogin ? "is-active" : ""}
              aria-pressed={!isLogin}
              disabled={isSubmitting}
              onClick={() => changeMode(false)}
            >
              Inscription
            </button>
          </div>

          <form className="onvm-auth__form" onSubmit={handleSubmit} noValidate>
            {!isLogin && (
              <div className="onvm-auth__field">
                <label htmlFor="onvm-username">Nom d’utilisateur</label>
                <div className="onvm-auth__input">
                  <FiUser aria-hidden="true" />
                  <input
                    id="onvm-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Comment doit-on t’appeler ?"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    disabled={isSubmitting}
                    required
                  />
                </div>
              </div>
            )}

            {isLogin ? (
              <div className="onvm-auth__field">
                <label htmlFor="onvm-email">Numéro, e-mail ou nom d’utilisateur</label>
                <div className="onvm-auth__input">
                  <FiUser aria-hidden="true" />
                  <input
                    id="onvm-email"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="07 07 12 34 56 ou ton@email.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={isSubmitting}
                    required
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="onvm-auth__method" role="tablist" aria-label="S’inscrire avec">
                  <button type="button" role="tab" aria-selected={method === 'phone'} className={method === 'phone' ? 'is-on' : ''} onClick={() => setMethod('phone')}>
                    <FiPhone aria-hidden="true" /> Mon numéro
                  </button>
                  <button type="button" role="tab" aria-selected={method === 'email'} className={method === 'email' ? 'is-on' : ''} onClick={() => setMethod('email')}>
                    <FiMail aria-hidden="true" /> Mon e-mail
                  </button>
                </div>

                {method === 'email' && (
                  <div className="onvm-auth__field">
                    <label htmlFor="onvm-email">Adresse e-mail</label>
                    <div className="onvm-auth__input">
                      <FiMail aria-hidden="true" />
                      <input
                        id="onvm-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="ton@email.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        disabled={isSubmitting}
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="onvm-auth__field">
                  <label htmlFor="onvm-phone">
                    Numéro de téléphone{method === 'email' ? ' (facultatif)' : ''}
                  </label>
                  <div className="onvm-auth__input">
                    <FiPhone aria-hidden="true" />
                    <input
                      id="onvm-phone"
                      name="tel"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="07 07 12 34 56"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      disabled={isSubmitting}
                      required={method === 'phone'}
                    />
                  </div>
                  <small className="onvm-auth__hint">
                    Tes proches qui ont ton numéro pourront te trouver et t’écrire, comme sur WhatsApp.
                  </small>
                </div>
              </>
            )}

            <div className="onvm-auth__field">
              <label htmlFor="onvm-password">Mot de passe</label>
              <div className="onvm-auth__input">
                <FiLock aria-hidden="true" />
                <input
                  id="onvm-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  placeholder={isLogin ? "Ton mot de passe" : "8 caractères ou plus"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting}
                  required
                />
                <button
                  type="button"
                  className="onvm-auth__visibility"
                  aria-label={showPassword ? "Masquer les mots de passe" : "Afficher les mots de passe"}
                  aria-pressed={showPassword}
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
                </button>
              </div>
              {isLogin && (
                <Link to="/mot-de-passe-oublie" className="onvm-auth__forgot">
                  Mot de passe oublié ?
                </Link>
              )}
              {!isLogin && password && (
                <div className={`onvm-auth__strength is-${strength}`} aria-live="polite">
                  <span><i /><i /><i /><i /></span>
                  <small>Mot de passe : {strengthLabel}</small>
                </div>
              )}
            </div>

            {!isLogin && (
              <>
                <div className="onvm-auth__field">
                  <label htmlFor="onvm-confirm-password">Confirmer le mot de passe</label>
                  <div className={`onvm-auth__input ${mismatch ? "is-invalid" : ""}`}>
                    <FiLock aria-hidden="true" />
                    <input
                      id="onvm-confirm-password"
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Saisis-le à nouveau"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      disabled={isSubmitting}
                      aria-invalid={mismatch ? "true" : "false"}
                      required
                    />
                    {confirmPassword && !mismatch && <FiCheck className="onvm-auth__ok" aria-label="Identiques" />}
                  </div>
                  {mismatch && <small className="onvm-auth__hint is-error">Les deux mots de passe sont différents.</small>}
                </div>

                <div className="onvm-auth__field">
                  <label htmlFor="onvm-referral">
                    Code de parrainage <span>facultatif</span>
                  </label>
                  <div className="onvm-auth__input">
                    <FiGift aria-hidden="true" />
                    <input
                      id="onvm-referral"
                      name="referralCode"
                      type="text"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="Le code de la personne qui t’invite"
                      value={referralCode}
                      onChange={(event) => setReferralCode(event.target.value)}
                      disabled={isSubmitting}
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <p className="onvm-auth__error" role="alert">
                {error}
              </p>
            )}

            <button className="onvm-auth__submit" type="submit" disabled={isSubmitting}>
              {isSubmitting && <span className="onvm-auth__spinner" aria-hidden="true" />}
              {isSubmitting
                ? isLogin
                  ? "Connexion en cours…"
                  : "Création du compte…"
                : isLogin
                ? "Se connecter"
                : "Créer mon compte"}
              {!isSubmitting && <FiArrowRight aria-hidden="true" />}
            </button>

            {googleEnabled && (
              <>
                <div className="onvm-auth__or">ou</div>
                <div className="onvm-auth__google" ref={googleRef} />
              </>
            )}

            {!isLogin && (
              <p className="onvm-auth__legal">
                En créant un compte, tu acceptes notre{" "}
                <a href="https://onvme.netlify.app/privacy.html" target="_blank" rel="noopener noreferrer">
                  politique de confidentialité
                </a>
                .
              </p>
            )}

            <p className="onvm-auth__switch">
              {isLogin ? "Pas encore de compte ?" : "Tu as déjà un compte ?"}{" "}
              <button type="button" disabled={isSubmitting} onClick={() => changeMode(!isLogin)}>
                {isLogin ? "Créer un compte" : "Se connecter"}
              </button>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
};

export default Auth;