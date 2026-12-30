      import React, { useState, useEffect } from 'react';
import { BackButtonHost } from "./utils/backButton";
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Auth from './components/Auth';
import Profile from './components/profile';
import Publication from './components/Publication';
import AdminAuth from './components/AdminAuth';
import Admin from './components/Admin';
import Search from './components/Search';
import Contacts from './components/Contacts';
import NotifSettings from './components/NotifSettings';
import AdminNotifications from './components/AdminNotifications';
import Notifications from './components/Notifications';
import Settings from './components/Settings';
import Communities from './components/Communities';
import CreateCommunity from './components/CreateCommunity';
import MainNavigation from './components/MainNavigation';
import LivesHome from './components/live/LivesHome';
import LiveRoom from './components/live/LiveRoom';
import EditBio from './components/EditBio';
import Download from './components/Download';
import LanguageSettings from './components/LanguageSettings';
import Chat from './components/Chat';
import NamePrompt from './components/NamePrompt';
import Conversations, { MessageRequests } from './components/Conversations';
import CreateStory from './components/story/CreateStory';
import CreatePublication from './components/CreatePublication';
import Videos from './components/Videos';
import SharedLink, { AFTER_LOGIN_KEY } from './components/SharedLink';
import Trends from './components/discover/Trends';
import HashtagFeed from './components/discover/HashtagFeed';
import Nearby from './components/discover/Nearby';
import Moment from './components/moment/Moment';
import Around from './components/around/Around';
import Welcome from './components/onboarding/Welcome';
import { ForgotPassword, ResetPassword } from './components/PasswordReset';
import { useNavigate } from 'react-router-dom';
import { disablePush } from './utils/push';
import StoryPage from './components/StoryPage';
import Invitation from './components/Invitation'; // adapte le chemin si nécessaire
import Logout from './components/Logout';
import CreateGroup from './components/CreateGroup';
import { CallProvider } from "./components/calls";
import { USER_EVENT, syncSavedUser } from './utils/currentUser';
import { startPresence } from './utils/presence';
import CallDiag from './components/CallDiag';
import PetitForfait from './components/PetitForfait';
import NouchiDico from './components/NouchiDico';
import Programmes from './components/Programmes';
import PremiumPage from './components/PremiumPage';
import PremiumAdmin from './components/PremiumAdmin';
import { PremiumHost } from './utils/premium';
import NotifReminder from './components/NotifReminder';
import { BurstHost } from './utils/animoji';
import DataWarnToast from './components/DataWarnToast';
import { startUsageMeter } from './utils/dataSaver';
import SavedPosts from './components/SavedPosts';
import ShareSettings from './components/ShareSettings';
import BadgesAdmin from './components/BadgesAdmin';
import JoinCircle from './components/chat/JoinCircle';
import { MessagingProvider } from "./components/MessagingProvider";
// Photo/vidéo partagée vers ONVM (Snapchat, galerie…) : ouvre le moment du jour
function SharedIntentHandler({ user }) {
  const navigate = useNavigate();
  React.useEffect(() => {
    if (!user) return undefined;
    const go = () => {
      if (localStorage.getItem('onvm_shared') && window.location.pathname !== '/moment') {
        navigate('/moment');
      }
    };
    go();
    window.addEventListener('onvm:shared', go);
    return () => window.removeEventListener('onvm:shared', go);
  }, [user, navigate]);
  return null;
}

// Après connexion depuis un lien partagé : on revient sur ce lien
function AfterLoginRedirect({ user }) {
  const navigate = useNavigate();
  React.useEffect(() => {
    if (!user) return;
    let target = null;
    try {
      target = sessionStorage.getItem(AFTER_LOGIN_KEY) || localStorage.getItem(AFTER_LOGIN_KEY);
      sessionStorage.removeItem(AFTER_LOGIN_KEY);
      localStorage.removeItem(AFTER_LOGIN_KEY);
    } catch {
      target = null;
    }
    if (target && /^\/(p|u|c)\/[A-Za-z0-9]+$/.test(target)) {
      // laisse la page de connexion finir sa propre redirection
      setTimeout(() => navigate(target, { replace: true }), 50);
    }
  }, [user, navigate]);
  return null;
}

function readSavedUser() {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const token = localStorage.getItem("token");

    return user?.id && token ? user : null;
  } catch {
    return null;
  }
}
const App = () => {
  const [user, setUser] = useState(readSavedUser); // Stocke l'utilisateur connecté
  const [isAdmin, setIsAdmin] = useState(false); // Indique si l'utilisateur est administrateur
const [language, setLanguage] = useState(localStorage.getItem('language') || 'fr');
const currentUser = user;

  // Photo de profil, nom… mis à jour partout dès qu'ils changent
  useEffect(() => {
    const onUpdate = (event) => {
      setUser((previous) => (previous && event.detail?.id === previous.id ? { ...previous, ...event.detail } : previous));
    };
    window.addEventListener(USER_EVENT, onUpdate);
    syncSavedUser(process.env.REACT_APP_API_URL);
    const onVisible = () => {
      if (document.visibilityState === "visible") syncSavedUser(process.env.REACT_APP_API_URL);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(USER_EVENT, onUpdate);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Point vert « en ligne » pour les autres
  useEffect(() => (user?.id ? startPresence() : undefined), [user?.id]);
  useEffect(() => { startUsageMeter(); }, []);


 const handleLogout = () => {
  disablePush();
  localStorage.removeItem("user");
  localStorage.removeItem("token");

  setUser(null);
  setIsAdmin(false);
};



  // Fonction pour gérer la connexion de l'utilisateur et administrateur
 const handleLogin = (userData, isAdminFlag = false) => {
  localStorage.setItem("user", JSON.stringify(userData));
  setUser(userData);
  setIsAdmin(isAdminFlag);
};

  return (
  <Router>
    <MessagingProvider currentUser={user}>
    <CallProvider currentUser={currentUser}>
      <div>



        <BackButtonHost />
        <AfterLoginRedirect user={user} />
        <DataWarnToast />
        <PremiumHost />
        <NotifReminder user={user} />
        <NamePrompt user={user} onUpdated={setUser} />
        <BurstHost />
        <SharedIntentHandler user={user} />
        <Routes>

          {/* Liens de partage uniques (publics, même sans compte) */}
          <Route path="/p/:code" element={<SharedLink kind="p" user={user} />} />
          <Route path="/u/:code" element={<SharedLink kind="u" user={user} />} />
          <Route path="/c/:code" element={<JoinCircle user={user} />} />

          {/* Hashtags et tendances (publics) */}
          <Route path="/tendances" element={<Trends />} />
          <Route path="/hashtag/:tag" element={<HashtagFeed user={user} />} />
          <Route
            path="/pres-de-moi"
            element={user ? <Nearby user={user} /> : <Navigate to="/auth" replace />}
          />

          <Route path="/create-publication" element={<CreatePublication currentUser={currentUser} />} />
           
           <Route path="/story/:id" element={<StoryPage />} />


         <Route
  path="/chat/:id"
element={currentUser ? <Chat currentUser={currentUser} /> : <Navigate to="/auth" />}

/>

<Route path="/diag-appels" element={<CallDiag />} />
<Route path="/petit-forfait" element={<PetitForfait />} />
<Route path="/dico-nouchi" element={<NouchiDico />} />
<Route path="/programmes" element={<Programmes />} />
<Route path="/premium" element={<PremiumPage />} />
<Route path="/admin-premium" element={<PremiumAdmin />} />
<Route path="/partage-publications" element={user ? <ShareSettings /> : <Navigate to="/auth" />} />
<Route path="/enregistres" element={<SavedPosts user={user} />} />
<Route path="/admin-badges" element={<BadgesAdmin />} />
<Route path="/create-story" element={<CreateStory currentUser={user} />} />

   <Route
  path="/conversations"
  element={user ? <Conversations currentUser={user} /> : <Navigate to="/auth" />}
/>
<Route
  path="/cercles"
  element={user ? <Conversations currentUser={user} /> : <Navigate to="/auth" />}
/>
<Route path="/demandes" element={user ? <MessageRequests /> : <Navigate to="/auth" />} />
<Route path="/moment" element={user ? <Moment /> : <Navigate to="/auth" />} />
<Route path="/autour" element={user ? <Around user={user} /> : <Navigate to="/auth" />} />
<Route path="/bienvenue" element={user ? <Welcome user={user} /> : <Navigate to="/auth" />} />
<Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
<Route path="/reset-password" element={<ResetPassword />} />


<Route
  path="/profile"
  element={user ? <Navigate to={`/profile/${user.id}`} /> : <Navigate to="/auth" />}
/>

{/* 🔥 CHAT GROUPE */}
  <Route path="/chat/group/:groupId" element={<Chat currentUser={currentUser} />} />

<Route
  path="/notifications"
  element={<Notifications user={user} />}
/>


         <Route path="/settings/language" element={<LanguageSettings setLanguage={setLanguage} />} />

<Route
  path="/invite"
  element={user ? <Invitation currentUser={user} /> : <Navigate to="/auth" />}
/>
{/* 👇 AJOUTER CE BLOC */}
<Route
  path="/settings/invitation"
  element={<Navigate to="/invite" replace />}


/>

<Route path="/logout" element={<Logout onLogout={handleLogout} />} />
            {/* Route de téléchargement (publique, avant Auth) */}
          <Route path="/download" element={<Download />} />

          {/* Route par défaut vers Auth si l'utilisateur n'est pas connecté */}
          <Route
            path="/"
           element={currentUser ? <Navigate to="/autour" /> : <Auth onLogin={handleLogin} />}

          />
          

          {/* Route d'authentification utilisateur */}
          <Route path="/auth" element={<Auth onLogin={handleLogin} />} />

          {/* Route pour le composant principal de navigation */}
          <Route
            path="/main"
            element={user ? <MainNavigation /> : <Navigate to="/auth" />}
          />

         <Route path="/edit-bio/:id" element={<EditBio currentUser={user} />} />
          <Route path="/groups/create" element={<CreateGroup />} />

          {/* Affichage du profil d'un utilisateur spécifique */}
          <Route
            path="/profile/:id"
            element={user ? <Profile currentUser={user} /> : <Navigate to="/auth" />}
          />

          {/* Page de publication */}
       <Route
  path="/publication"
  element={
    user ? (
      <Publication user={user} />
    ) : (
      <Navigate to="/auth" />
    )
  }
/>

          {/* Fil vidéo façon TikTok / Reels */}
          <Route
            path="/videos"
            element={user ? <Videos user={user} /> : <Navigate to="/auth" />}
          />

          {/* Page d'authentification pour les administrateurs */}
          <Route
            path="/admin-auth"
            element={<AdminAuth onLogin={handleLogin} />}
          />

          {/* Page d'administration */}
          <Route
            path="/admin"
            element={user && isAdmin ? <Admin /> : <Navigate to="/auth" />}
          />

          {/* Page de recherche */}
          <Route path="/contacts" element={user ? <Contacts user={user} /> : <Navigate to="/auth" />} />
          <Route path="/notifications/reglages" element={user ? <NotifSettings /> : <Navigate to="/auth" />} />
          <Route path="/admin-notifications" element={user ? <AdminNotifications /> : <Navigate to="/auth" />} />
          <Route
            path="/search"
            element={user ? <Search user={user} /> : <Navigate to="/auth" />}
          />

          {/* Page des notifications */}
          <Route
            path="/notifications"
            element={user ? <Notifications user={user} /> : <Navigate to="/auth" />}
          />

          {/* Page des paramètres */}
         <Route
  path="/settings"
  element={user ? <Settings currentUser={user} /> : <Navigate to="/auth" />}
/>


          {/* Page de communauté */}
          <Route
            path="/community"
            element={user ? <Communities userId={user?.id} /> : <Navigate to="/auth" />}
          />

          {/* Page de création de communauté */}
          <Route
            path="/create-community"
            element={user ? <CreateCommunity userId={user?.id} /> : <Navigate to="/auth" />}
          />

          {/* Page de discussion d'une communauté spécifique */}
          <Route
            path="/community/:communityId"
            element={user ? <Communities userId={user?.id} /> : <Navigate to="/auth" />}
          />

          {/* Page de Live */}
          <Route path="/live" element={<Navigate to="/lives" replace />} />
          <Route path="/lives" element={user ? <LivesHome /> : <Navigate to="/auth" />} />
          <Route
            path="/lives/new"
            element={user ? <LiveRoom mode="host" currentUser={user} /> : <Navigate to="/auth" />}
          />
          <Route
            path="/lives/:liveId"
            element={user ? <LiveRoom mode="watch" currentUser={user} /> : <Navigate to="/auth" />}
          />
             </Routes>
      </div>
    </CallProvider>
 
 
  </MessagingProvider>
  </Router>
);
};

export default App;

