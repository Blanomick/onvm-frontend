import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import './Profile.css';
import { FaVideo  , FaComment, FaShare, FaRetweet, FaWallet, FaLock } from 'react-icons/fa'; // Ajout de l'icône de portefeuille
import Cropper from 'react-cropper';
import SmartVideo from './SmartVideo';
import 'cropperjs/dist/cropper.css';
import BottomNav from './BottomNav';
import { FaHome, FaSearch, FaPlus, FaBell, FaUser  , FaUsers} from 'react-icons/fa';
import axios from 'axios'; // ✅ nécessaire pour handleComment
import { FiSettings, FiShare2, FiGrid, FiList, FiZap, FiPlay, FiAlignLeft } from 'react-icons/fi';
import { getShareLink } from '../utils/share';
import { BsQrCode } from 'react-icons/bs';
import ShareSheet from './ShareSheet';
import './discover/Discover.css';
import { useTranslation } from 'react-i18next';
import BioText from "./BioText";
import { updateSavedUser } from '../utils/currentUser';
import {
  FiArrowLeft,
  FiCamera,
  FiEdit2,
  FiMessageCircle,
} from 'react-icons/fi';
const apiUrl = process.env.REACT_APP_API_URL;

const normalizeMedia = (media, kind = 'image') => {
  try {
    const parsed = typeof media === 'string' ? JSON.parse(media) : media;
    if (Array.isArray(parsed)) {
      return parsed.map(item => ({
        url: item.url || item,
        kind: item.kind || kind,
        type: kind,
        mp4Url: item.mp4Url || null,
        thumbnail: item.thumbnail || null,
      }));
    }
    return [{ url: parsed.url || parsed, kind: parsed.kind || kind, type: kind, mp4Url: parsed.mp4Url || null, thumbnail: parsed.thumbnail || null }];
  } catch (e) {
    return [];
  }
};


const resolveMediaUrl = (url) => {
  if (typeof url !== 'string' || !url.trim()) return '';

  const cleaned = url.trim().replace(/\\/g, '/');

  if (/^https?:\/\//i.test(cleaned)) {
    return /^http:\/\/(?!localhost|127\.)/i.test(cleaned) ? cleaned.replace(/^http:/i, 'https:') : cleaned;
  }

  const base = (apiUrl || '').replace(/\/+$/, '');
  return `${base}/${cleaned.replace(/^\/+/, '')}`;
};



const Profile = ({ currentUser }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  // Nouveau design : grille / liste, moments du jour
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('onvm_profile_view') || 'grid';
    } catch {
      return 'grid';
    }
  });
  const [momentsInfo, setMomentsInfo] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let stopped = false;
    const token = localStorage.getItem('token');
    setMomentsInfo(null);
    fetch(`${process.env.REACT_APP_API_URL || ''}/api/moments/user/${id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => !stopped && setMomentsInfo(data))
      .catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, [id]);

  const changeView = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('onvm_profile_view', mode);
    } catch {
      // ignore
    }
  };
  const [profileUser, setProfileUser] = useState(null);

  const [profileImageFailed, setProfileImageFailed] = useState(false);

useEffect(() => {
  setProfileImageFailed(false);
}, [profileUser?.profilePicture]);
   const [ bio, setBio] = useState('Bienvenue sur mon profil!'); 
  const [followerCount, setFollowerCount] = useState(0);
  const [posts, setPosts] = useState([]);
  const [retweets, setRetweets] = useState([]);
  const [isOwner, setIsOwner] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [newProfileImage, setNewProfileImage] = useState(null);
  const [cropper, setCropper] = useState(null);
  const [comments, setComments] = useState({});
  const [activeComments, setActiveComments] = useState({});
  const [newComment, setNewComment] = useState('');
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [extraData, setExtraData] = useState(null); // Ajoutez cet état pour stocker les données supplémentaires
  const [response, setResponse] = useState(null);
  const [activeTab, setActiveTab] = useState('publications'); // Onglet actif : 'publications' ou 'retweets'
 
  const [likes, setLikes] = useState({});
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const fileInputRef = React.useRef(null);
  const [animateFollower, setAnimateFollower] = useState(false);
const [commentContent, setCommentContent] = useState('');
const [audioBlob, setAudioBlob] = useState(null);
const [media, setMedia] = useState(null);
const { t } = useTranslation();





  // Portefeuille - Handle withdrawal action
  const handleWithdraw = () => {
    if (balance === 0) {
      alert("Votre portefeuille est vide.");
    } else {
      alert("Fonction de retrait indisponible pour l'instant.");
    }
  };

  const fetchProfileData = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/users/${id}`);
      if (!res.ok) throw new Error('Erreur lors de la récupération des données utilisateur.');
      const data = await res.json();

      setProfileUser(data);
      setBio(data.bio || 'Bienvenue sur mon profil!');
      setIsOwner(currentUser && currentUser.id === parseInt(id)); // Utilisation de setIsOwner
      setResponse(data); // Met à jour response avec les données reçues

      const [followerResponse, postsResponse, retweetsResponse, isFollowingResponse] = await Promise.all([
        fetch(`${apiUrl}/api/users/${id}/followers`),
        fetch(`${apiUrl}/api/users/${id}/publications`),
        fetch(`${apiUrl}/api/users/${id}/retweets`),
        fetch(`${apiUrl}/api/users/${id}/is-following?followerId=${currentUser ? currentUser.id : null}`)
      ]);

      const [followerData, postsData, retweetsData, isFollowingData] = await Promise.all([
        followerResponse.json(),
        postsResponse.json(),
        retweetsResponse.json(),
        isFollowingResponse.json()
      ]);

     
      const newCount = followerData.totalFollowers || 0;
      if (newCount !== followerCount) {
        setAnimateFollower(true);
        setTimeout(() => setAnimateFollower(false), 500);
      }
      setFollowerCount(newCount);

     console.log('[DEBUG] Publications reçues dans Profile.js :');
(postsData.publications || []).forEach((post, i) => {
  console.log(`- [${i}] ID: ${post.id}, media: ${post.media}, mediatype: ${post.mediatype}`);
});


console.log('[DEBUG] Retweets reçus dans Profile.js :');
retweetsData.forEach((retweet, i) => {
  console.log(`- [${i}] ID: ${retweet.id}, media: ${retweet.media}, mediatype: ${retweet.mediatype}`);
});

      
    setPosts((postsData.publications || []).map(p => ({
  ...p,
  media: normalizeMedia(p.media, p.mediatype),
})));

setRetweets((retweetsData || []).map(r => ({
  ...r,
  media: normalizeMedia(r.media, r.mediatype),
})));

      setIsFollowing(isFollowingData.isFollowing);
      

      setFollowerCount(followerData.totalFollowers || 0);


const likesMap = {};
[...(postsData.publications || []), ...(retweetsData || [])].forEach(post => {
  likesMap[post.id] = post.likes || 0;
});




setLikes(likesMap);

    } catch (error) {
      console.error('[ERREUR] Erreur lors de la récupération du profil:', error);
    }
  }, [currentUser, id, followerCount]); // Dépendances pour stabiliser la fonction


  // Fonction `fetchWalletData` enveloppée avec `useCallback`
  const fetchWalletData = useCallback(async () => {
    try {
      const responseBalance = await fetch(`${apiUrl}/api/wallet/${currentUser.id}/balance`);

      if (!responseBalance.ok) {
        throw new Error(`Erreur ${responseBalance.status} lors de la récupération du solde`);
      }

      const balanceData = await responseBalance.json();
      setBalance(balanceData.balance || 0);
      console.log(`[INFO] Solde récupéré: ${balanceData.balance || 0}`);

      const responseTransactions = await fetch(`${apiUrl}/api/wallet/${currentUser.id}/history`);

      if (!responseTransactions.ok) {
        throw new Error(`Erreur ${responseTransactions.status} lors de la récupération des transactions`);
      }

      const transactionsData = await responseTransactions.json();
      setTransactions(transactionsData.transactions || []);
      console.log(`[INFO] Historique des transactions récupéré:`, transactionsData.transactions || []);

    } catch (error) {
      console.error('[ERREUR] Erreur lors de la récupération des données de portefeuille :', error);
    }
  }, [currentUser.id,]);



  // Choix d'une nouvelle photo de profil
  const [photoSaving, setPhotoSaving] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (file.type && !file.type.startsWith('image/')) {
      alert('Choisis une image (JPG, PNG, WEBP…).');
      return;
    }

    // Les photos HEIC d'iPhone ne s'affichent pas dans tous les navigateurs
    const reader = new FileReader();
    reader.onload = () => {
      const probe = new Image();
      probe.onload = () => setNewProfileImage(reader.result);
      probe.onerror = () =>
        alert("Ce format d'image n'est pas lisible ici. Choisis une photo JPG ou PNG.");
      probe.src = reader.result;
    };
    reader.onerror = () => alert('Impossible de lire cette image.');
    reader.readAsDataURL(file);
  };

  // Enregistre la photo recadrée (640 × 640, JPG léger)
  const handleProfileImageSave = async () => {
    if (!newProfileImage || !cropper || photoSaving) return;

    const canvas = cropper.getCroppedCanvas({
      width: 640,
      height: 640,
      fillColor: '#fff',
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
    });

    if (!canvas) {
      alert("Impossible de préparer l'image. Réessaie avec une autre photo.");
      return;
    }

    setPhotoSaving(true);

    canvas.toBlob(
      async (blob) => {
        try {
          if (!blob) throw new Error("Impossible de préparer l'image.");

          const formData = new FormData();
          formData.append('profilePicture', blob, 'profile-picture.jpg');

          const token = localStorage.getItem('token');
          const response = await fetch(`${apiUrl}/api/users/${id}/profile-picture`, {
            method: 'PUT',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
          });
          const data = await response.json().catch(() => ({}));

          if (!response.ok) {
            throw new Error(data.message || `Erreur ${response.status}`);
          }

          // Met à jour l'avatar partout dans l'appli
          try {
            const saved = JSON.parse(localStorage.getItem('user') || 'null');
            if (saved && String(saved.id) === String(id)) {
              updateSavedUser({ profilePicture: data.profilePicture });
            }
          } catch {
            // ignore
          }
          setProfileImageFailed(false);

          setProfileUser((previous) =>
            previous ? { ...previous, profilePicture: data.profilePicture } : previous
          );
          setNewProfileImage(null);
          setCropper(null);
          fetchProfileData();
        } catch (error) {
          console.error('[ERREUR] Photo de profil :', error);
          alert(`La photo n'a pas pu être enregistrée : ${error.message}`);
        } finally {
          setPhotoSaving(false);
        }
      },
      'image/jpeg',
      0.9
    );
  };

  

  // Fonction pour gérer les retweets
  const handleRetweet = async (postId) => {
    try {
      // Remplace l'URL par celle de ton API pour le retweet
      const response = await fetch(`${apiUrl}/api/publications/${postId}/retweet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id })
      });
      if (response.ok) {
        alert("Publication retweetée avec succès !");
        fetchProfileData(); // Actualise les données de profil
      } else {
        alert("Erreur lors du retweet de la publication.");
      }
    } catch (error) {
      console.error('[ERREUR] Erreur lors du retweet :', error);
    }
  };


  const handleLike = async (postId) => {
  if (!currentUser || !currentUser.id) {
    console.error('[ERREUR] Utilisateur non connecté ou ID manquant.');
    alert("Vous devez être connecté pour aimer une publication.");
    return;
  }

  try {
    const response = await fetch(`${apiUrl}/api/publications/${postId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id })
    });

    if (response.ok) {
      const updatedLikes = await response.json();
      setLikes((prev) => ({ ...prev, [postId]: updatedLikes.count }));
    } else {
      alert("Erreur lors du like.");
    }
  } catch (error) {
    console.error('[ERREUR] Erreur lors du like :', error);
  }
};

const handleDeletePost = async (postId) => {
  const confirmDelete = window.confirm("Êtes-vous sûr de vouloir supprimer cette publication ?");
  if (!confirmDelete) return;

  try {
    const token = localStorage.getItem('token');
    const response = await fetch(`${apiUrl}/api/publications/${postId}?userId=${currentUser.id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (response.ok) {
      alert('✅ Publication supprimée avec succès.');
      setPosts((prevPosts) => prevPosts.filter((post) => post.id !== postId));
    } else {
      const error = await response.json();
      console.error('[ERREUR] Réponse serveur:', error);
      alert("❌ Une erreur est survenue lors de la suppression.");
    }
  } catch (error) {
    console.error('[ERREUR] Erreur lors de la suppression de la publication :', error);
    alert("❌ Impossible de supprimer la publication pour le moment.");
  }
};


 
  

  const handleDeleteRetweet = async (publicationId) => {
    try {
      const response = await fetch(
        `${apiUrl}/api/users/retweets/${publicationId}/${currentUser.id}`,
        {
          method: 'DELETE',
        }
      );
  
      if (response.ok) {
        alert('Retweet supprimé avec succès!');
        setRetweets((prevRetweets) =>
          prevRetweets.filter((retweet) => retweet.id !== publicationId)
        );
      } else {
        alert("Erreur lors de la suppression du retweet.");
      }
    } catch (error) {
      console.error('[ERREUR] Erreur lors de la suppression du retweet :', error);
    }
  };
  

  // Handle follow/unfollow action

  const handleFollow = async () => {
    try {
      const url = isFollowing ? '/unfollow' : '/follow';
      const response = await fetch(`${apiUrl}/api/users${url}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ followerId: currentUser.id, followingId: profileUser.id })
      });
  
      if (response.ok) {
        // 🔁 Recharge immédiatement le nombre de followers depuis le serveur
        const followersRes = await fetch(`${apiUrl}/api/users/${profileUser.id}/followers`);
        const followersData = await followersRes.json();
        setFollowerCount(followersData.totalFollowers || 0); // ✅ mise à jour réelle
  
        setIsFollowing(!isFollowing);
      } else {
        const err = await response.json();
        console.error("[ERREUR] Suivi échoué :", err.message);
      }
    } catch (error) {
      console.error('[ERREUR] Erreur lors de l’action de suivi/désabonnement :', error);
    }
  };
  
const handleMessageClick = async () => {
  try {
    const res = await fetch(`${apiUrl}/api/conversations/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender_id: currentUser.id,
        receiver_id: profileUser.id,
      }),
    });

    const convo = await res.json();
    navigate(`/chat/${convo.id}`);
  } catch (err) {
    console.error("[ERREUR] Ouverture conversation :", err);
    alert("Erreur lors de l'ouverture du message.");
  }
};



  const handleProfilePictureClick = () => {
    setShowProfileMenu(!showProfileMenu);
  };
  
  const handleViewProfilePicture = () => {
  if (!profileUser?.profilePicture) {
    alert('Aucune photo de profil.');
    return;
  }

  const imageUrl = resolveMediaUrl(profileUser.profilePicture);

  if (imageUrl) {
    window.open(imageUrl, '_blank', 'noopener,noreferrer');
  }
};
  const handleOpenFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };
  

  // Handle comments for a post
const handleComment = async (publicationId) => {
  const formData = new FormData();

  if (!commentContent && !audioBlob && !media) {
    alert("Veuillez ajouter du texte, une image, une vidéo ou un fichier audio.");
    return;
  }

  formData.append('userId', currentUser.id);

  if (commentContent) formData.append('comment', commentContent);

  // ✅ Toujours utiliser "media" comme champ pour le fichier, peu importe le type
  if (audioBlob) {
    formData.append('media', audioBlob, 'comment_audio.ogg');
  } else if (media) {
    formData.append('media', media);
  }

  try {
    await axios.post(`${apiUrl}/api/publications/${publicationId}/comment`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    setCommentContent('');
    setAudioBlob(null);
    setMedia(null);
    fetchProfileData();

  } catch (err) {
    console.error("[ERREUR] Erreur lors de l'ajout du commentaire:", err);
  }
};



  // Share a post
  // Partage : publication (lien unique) ou profil (QR code + lien unique)
  const [shareTarget, setShareTarget] = useState(null);
  const handleShare = (postId) => setShareTarget({ type: 'p', id: postId });
  const handleShareProfile = () => setShareTarget({ type: 'u', id: profileUser?.id });

  // Fetch comments for a post
  const fetchComments = async (postId) => {
    try {
      const response = await fetch(`${apiUrl}/api/publications/${postId}/comments`);
      const data = await response.json();
      setComments((prevComments) => ({
        ...prevComments,
        [postId]: data,
      }));
      setActiveComments((prev) => ({
        ...prev,
        [postId]: !prev[postId],
      }));
    } catch (error) {
      console.error('[ERREUR] Erreur lors de la récupération des commentaires:', error);
    }
  };

  const fetchExtraProfileData = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/users/${id}/extra-data`);
      if (!res.ok) throw new Error("Erreur lors de la récupération des données supplémentaires");

      const data = await res.json();
      setExtraData(data);
      console.log(data);
    } catch (error) {
      console.error("[ERREUR] Erreur lors de la récupération des données supplémentaires:", error);
    }
  }, [id]);


  // Appelez ensuite les fonctions dans `useEffect` pour charger les données supplémentaires
  useEffect(() => {
    if (currentUser) {
      // Récupérer les données de profil de l'utilisateur
      fetchProfileData();

      // Récupérer les données supplémentaires
      fetchExtraProfileData();

      // Récupérer les données du portefeuille
      fetchWalletData();
    }
  }, [currentUser, fetchProfileData, fetchExtraProfileData, fetchWalletData]); // Cela appelle les fonctions quand `currentUser` change

  useEffect(() => {
    if (response) {
      console.log("Réponse utilisateur :", response);
    }
  }, [response]);
  



 


console.log("🧪 Profil :", profileUser);
console.log("🧪 Publications :", posts);
console.log("🧪 Retweets :", retweets);



  // Ouvre une publication (lien unique) depuis la grille
  const openPost = async (postId) => {
    try {
      const url = await getShareLink('p', postId);
      navigate(new URL(url).pathname);
    } catch {
      alert('Impossible d’ouvrir cette publication.');
    }
  };

  const postThumb = (post) => {
    const items = Array.isArray(post.media) ? post.media : post.media ? [post.media] : [];
    const first = items.find((item) => item && (item.url || typeof item === 'string'));
    const url = first ? resolveMediaUrl(first.url || first) : '';
    const isVideo = Boolean(first) && (/video/i.test(first.kind || first.type || post.mediatype || '') || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url));
    let image = url;
    if (isVideo) {
      image = /\/video\/upload\//.test(url)
        ? url.replace('/video/upload/', '/video/upload/so_0,w_480,c_limit/').replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg')
        : '';
    }
    return { image, isVideo, url };
  };

  return (
   <div className="profile-container onvm-profile">
      {profileUser ? (

        <>

 <div className="onvm-profile-toolbar">
  <button
    type="button"
    className="onvm-profile-icon-button"
    onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/autour'))}
    aria-label="Retour"
  >
    <FiArrowLeft size={22} />
  </button>

  <span className="onvm-profile-toolbar-title">{profileUser.username || 'Profil'}</span>

  {isOwner && (
    <button
      type="button"
      className="onvm-profile-icon-button"
      onClick={() => navigate('/settings')}
      aria-label="Paramètres du compte"
    >
      <FiSettings size={21} />
    </button>
  )}
  {!isOwner && <span className="onvm-profile-icon-spacer" aria-hidden="true" />}
</div>

<section className="onvm-profile-identity">
  <div className="onvm-profile-cover" aria-hidden="true" />
  <div className="onvm-profile-avatar-area">
    <button
      type="button"
      className="onvm-profile-avatar-button"
      onClick={
        isOwner
          ? handleProfilePictureClick
          : handleViewProfilePicture
      }
      aria-label={
        isOwner
          ? 'Gérer ma photo de profil'
          : 'Voir la photo de profil'
      }
      aria-expanded={isOwner ? showProfileMenu : undefined}
    >
      {profileUser.profilePicture &&
      !/default-profile\.(png|svg)/i.test(profileUser.profilePicture) &&
      !profileImageFailed ? (
        <img
          src={resolveMediaUrl(profileUser.profilePicture)}
          alt={profileUser.username || 'Membre ONVM'}
          onError={() => setProfileImageFailed(true)}
        />
      ) : (
        <img
          src="/default-profile.svg"
          alt={profileUser.username || 'Membre ONVM'}
          data-avatar="true"
        />
      )}

      {isOwner && (
        <span className="onvm-profile-camera" aria-hidden="true">
          <FiCamera size={15} />
        </span>
      )}
    </button>

    {isOwner && (
      <>
        <input
          type="file"
          ref={fileInputRef}
          hidden
          accept="image/jpeg,image/png,image/webp,image/gif,image/*"
          onChange={(event) => {
            handleFileChange(event);
            setShowProfileMenu(false);
            event.target.value = '';
          }}
        />

        {showProfileMenu && (
          <div className="onvm-profile-photo-menu">
            <button
              type="button"
              onClick={() => {
                handleViewProfilePicture();
                setShowProfileMenu(false);
              }}
            >
              Voir la photo
            </button>

            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(false);
                handleOpenFilePicker();
              }}
            >
              Changer la photo
            </button>

            <button
              type="button"
              onClick={() => setShowProfileMenu(false)}
            >
              Fermer
            </button>
          </div>
        )}
      </>
    )}
  </div>

  <h1 className="onvm-profile-name">
    {profileUser.username || 'Membre ONVM'}
  </h1>

  {profileUser.commune && (
    <button
      type="button"
      className="onvm-profile-commune"
      onClick={() => navigate('/pres-de-moi')}
      title="Voir ce qui se passe près de chez toi"
    >
      📍 {profileUser.commune}
    </button>
  )}
  {momentsInfo && (momentsInfo.streak > 0 || momentsInfo.total > 0) && (
    <div className="onvm-profile-badges">
      {momentsInfo.streak > 0 && (
        <span className="onvm-profile-badge is-accent">
          <FiZap aria-hidden="true" /> Série {momentsInfo.streak} jour{momentsInfo.streak > 1 ? 's' : ''}
        </span>
      )}
      <span className="onvm-profile-badge">
        {momentsInfo.total} moment{momentsInfo.total > 1 ? 's' : ''} du jour
      </span>
    </div>
  )}
  <p className="onvm-profile-bio">
  {profileUser.bio ? (
    <BioText value={profileUser.bio} />
  ) : isOwner ? (
    "Quelques mots sur toi, ce qui t’anime, ce que tu partages."
  ) : (
    "Cette personne n’a pas encore ajouté de biographie."
  )}
</p>

  <div className="onvm-profile-statistics">
    <div>
      <strong>{posts.length}</strong>
      <span>Publications</span>
    </div>

    <div>
      <strong>{followerCount}</strong>
      <span>Abonnés</span>
    </div>

    <div>
      <strong>{profileUser.followingCount || 0}</strong>
      <span>Abonnements</span>
    </div>
  </div>

  <div className="onvm-profile-buttons">
    {isOwner ? (
      <button
        type="button"
        className="onvm-profile-edit"
        onClick={() => navigate(`/edit-bio/${profileUser.id}`)}
      >
        <FiEdit2 size={16} />
        <span>Modifier le profil</span>
      </button>
    ) : (
      <>
        <button
          type="button"
          className={`onvm-profile-follow ${
            isFollowing ? 'is-following' : ''
          }`}
          onClick={handleFollow}
        >
          <span>{isFollowing ? 'Se désabonner' : 'Suivre'}</span>
        </button>

        <button
          type="button"
          className="onvm-profile-message"
          onClick={handleMessageClick}
        >
          <FiMessageCircle size={17} />
          <span>Message</span>
        </button>
      </>
    )}

    <button
      type="button"
      className="onvm-profile-message onvm-profile-share"
      onClick={handleShareProfile}
      aria-label={isOwner ? 'Mon QR code et mon lien' : 'Partager ce profil'}
      title={isOwner ? 'Mon QR code et mon lien' : 'Partager ce profil'}
    >
      {isOwner ? <BsQrCode size={17} /> : <FiShare2 size={17} />}
    </button>
  </div>
</section>

{shareTarget && profileUser && (
  <ShareSheet
    type={shareTarget.type}
    id={shareTarget.id}
    title={
      shareTarget.type === 'u'
        ? `${profileUser.username || 'Membre ONVM'} sur ONVM`
        : `Publication de ${profileUser.username || 'ONVM'}`
    }
    text={
      shareTarget.type === 'u'
        ? isOwner
          ? 'Retrouve-moi sur ONVM 👇'
          : `Suis ${profileUser.username || 'ce membre'} sur ONVM`
        : 'Regarde cette publication sur ONVM'
    }
    name={shareTarget.type === 'u' ? profileUser.username || '' : ''}
    showQr={shareTarget.type === 'u'}
    currentUser={currentUser}
    onClose={() => setShareTarget(null)}
  />
)}

{isOwner && newProfileImage && (
  <section
    className="onvm-profile-crop"
    aria-labelledby="onvm-crop-title"
  >
    <div className="onvm-profile-crop-heading">
      <h2 id="onvm-crop-title">Ajuster la photo</h2>

      <button
        type="button"
        onClick={() => {
          setNewProfileImage(null);
          setCropper(null);
        }}
      >
        Annuler
      </button>
    </div>

    <Cropper
      style={{ height: 320, width: '100%' }}
      src={newProfileImage}
      aspectRatio={1}
      initialAspectRatio={1}
      viewMode={1}
      guides={false}
      minCropBoxHeight={40}
      minCropBoxWidth={40}
      background={false}
      responsive
      autoCropArea={1}
      checkOrientation={false}
      onInitialized={(instance) => setCropper(instance)}
    />

    <button
      type="button"
      className="onvm-profile-save-photo"
      onClick={handleProfileImageSave}
      disabled={photoSaving}
    >
      {photoSaving ? 'Enregistrement…' : 'Enregistrer la photo'}
    </button>
  </section>
)}

{isOwner && transactions.length > 0 && (
  <details className="onvm-profile-transactions">
    <summary>Historique de mon portefeuille</summary>

    <ul>
      {transactions.map((transaction, index) => (
        <li key={transaction.id || index}>
          <span>{transaction.type}</span>
          <strong>{transaction.amount}</strong>
        </li>
      ))}
    </ul>
  </details>
)}
  
  
  
          <div className="profile-grid">
            <div className="tabs">
              <button
                className={`tab-button ${activeTab === 'publications' ? 'active' : ''}`}
                onClick={() => setActiveTab('publications')}
              >
                Publications
              </button>
              {isOwner && (
                <button
                  className={`tab-button ${activeTab === 'moments' ? 'active' : ''}`}
                  onClick={() => setActiveTab('moments')}
                >
                  Mes moments
                </button>
              )}
              <button
                className={`tab-button ${activeTab === 'retweets' ? 'active' : ''}`}
                onClick={() => setActiveTab('retweets')}
              >
                Republications
              </button>
              {activeTab === 'publications' && posts.length > 0 && (
                <span className="onvm-profile-view-toggle" role="group" aria-label="Affichage">
                  <button
                    type="button"
                    className={viewMode === 'grid' ? 'is-active' : ''}
                    aria-pressed={viewMode === 'grid'}
                    aria-label="Grille"
                    onClick={() => changeView('grid')}
                  >
                    <FiGrid />
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'list' ? 'is-active' : ''}
                    aria-pressed={viewMode === 'list'}
                    aria-label="Liste"
                    onClick={() => changeView('list')}
                  >
                    <FiList />
                  </button>
                </span>
              )}
            </div>

            {activeTab === 'publications' && viewMode === 'grid' && posts.length > 0 && (
              <div className="onvm-profile-grid">
                {posts.map((post) => {
                  const thumb = postThumb(post);
                  return (
                    <div key={post.id} className="onvm-profile-tile-wrap">
                    <button
                      type="button"
                      className="onvm-profile-tile"
                      onClick={() => openPost(post.id)}
                      aria-label={post.content ? `Publication : ${String(post.content).slice(0, 60)}` : 'Publication'}
                    >
                      {thumb.image ? (
                        <img src={thumb.image} alt="" loading="lazy" />
                      ) : thumb.isVideo ? (
                        <video src={thumb.url} muted playsInline preload="metadata" />
                      ) : (
                        <span className="onvm-profile-tile-text">
                          <FiAlignLeft aria-hidden="true" />
                          {String(post.content || '').slice(0, 90)}
                        </span>
                      )}
                      {thumb.isVideo && (
                        <span className="onvm-profile-tile-badge" aria-hidden="true">
                          <FiPlay />
                        </span>
                      )}
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        className="onvm-profile-tile-delete"
                        onClick={() => handleDeletePost(post.id)}
                        aria-label="Supprimer cette publication"
                        title="Supprimer cette publication"
                      >
                        ✕
                      </button>
                    )}
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === 'moments' && isOwner && (
              <div className="onvm-profile-moments">
                {!momentsInfo?.recent && <p className="onvm-profile-empty">Chargement…</p>}
                {momentsInfo?.recent?.length === 0 && (
                  <div className="onvm-profile-empty">
                    <p>Tes moments du jour apparaîtront ici, comme un journal de ta vie.</p>
                    <button type="button" onClick={() => navigate('/moment')}>
                      <FiZap aria-hidden="true" /> Voir le moment du jour
                    </button>
                  </div>
                )}
                {momentsInfo?.recent?.length > 0 && (
                  <div className="onvm-profile-grid">
                    {momentsInfo.recent.map((moment) => (
                      <figure key={moment.id} className="onvm-profile-tile is-moment">
                        <img src={moment.mediaUrl} alt={moment.prompt} loading="lazy" />
                        <figcaption>
                          {new Date(`${moment.day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            )}
  
            {activeTab === 'publications' && (viewMode === 'list' || posts.length === 0) && (
              <>
                


                {posts.length > 0 ? (
  posts.map((post) => (
    <div key={post.id} className="publication">
     
     <div className="user-info">
  <img
    src={post.profilePicture ? resolveMediaUrl(post.profilePicture) : '/default-profile.png'}
    alt="Profil"
    className="profile-picture-comment"
  />
  <div className="user-details">
    <strong className="username">@{post.username}</strong>
  </div>
</div>


      <p>{post.content}</p>

  {Array.isArray(post.media) && post.media.map((mediaItem, index) => {
  if (mediaItem.kind === 'image') {
    return (
      <img
        key={index}
        src={resolveMediaUrl(mediaItem.url)}
        alt={`publication-${index}`}
        className="post-media"
      />
    );
  }
  if (mediaItem.kind === 'video') {
    return (
      <SmartVideo
        key={index}
        media={{ ...mediaItem, url: resolveMediaUrl(mediaItem.url) }}
        controls
        preload="metadata"
        className="post-media"
      />
    );
  }
  if (mediaItem.kind === 'audio') {
    return (
      <audio
        key={index}
        src={resolveMediaUrl(mediaItem.url)}
        controls
      />
    );
  }
  return null;
})}


     <div className="post-actions">
  <button onClick={() => fetchComments(post.id)}>
    <FaComment /> {comments[post.id]?.length || 0}
  </button>
  <button onClick={() => handleShare(post.id)}>
    <FaShare />
  </button>
  <button onClick={() => handleRetweet(post.id)}>
    <FaRetweet />
  </button>
  <button onClick={() => handleLike(post.id)}>
    ❤️ {likes[post.id] || 0}
  </button>

  {isOwner && (
    <button onClick={() => handleDeletePost(post.id)} title="Supprimer cette publication">
      ✖
    </button>
  )}
</div>


      {activeComments[post.id] && (
        <div className="comments-section">
          {comments[post.id]?.map((comment, index) => (
            <div key={index} className="comment">
             <img
  src={comment.profilePicture ? resolveMediaUrl(comment.profilePicture) : '/default-profile.png'}
  alt="Profil"
  className="profile-picture-comment"
/>

              <strong>{comment.username}</strong>
              <p>{comment.comment}</p>
            </div>
          ))}
          <div className="add-comment-section">
            <input
              type="text"
              value={commentContent}
              onChange={(e) => setCommentContent(e.target.value)}
              placeholder="Ajouter un commentaire..."
            />
            <button onClick={() => handleComment(post.id)}>Envoyer</button>
          </div>
        </div>
      )}
    </div>
  ))
) : (
  <p>Aucune publication pour le moment.</p>
)}


              </>
            )}
  
  {activeTab === 'retweets' && (
  <div className="retweets-section">
    <h3>Republications</h3>
   
{retweets.length > 0 ? (
  retweets.map((retweet) => (
    <div key={retweet.id} className="profile-post">

      {/* Auteur de la publication originale */}
      <div className="post-header">
       <img
  src={
    retweet.profilePicture
      ? resolveMediaUrl(retweet.profilePicture)
      : '/images/default-profile.png'
  }
  alt="Profil"
  className="profile-picture-comment"
/>

        <strong>{retweet.username}</strong>
      </div>

      {/* Contenu de la publication retweetée */}
 <p>{retweet.content}</p>

{Array.isArray(retweet.media) && retweet.media.map((mediaItem, index) => {
  if (mediaItem.kind === 'image') {
    return (
      <img
        key={index}
        src={resolveMediaUrl(mediaItem.url)}
        alt={`retweet-${index}`}
        className="post-media"
      />
    );
  }
  if (mediaItem.kind === 'video') {
    return (
      <SmartVideo
        key={index}
        media={{ ...mediaItem, url: resolveMediaUrl(mediaItem.url) }}
        controls
        preload="metadata"
        className="post-media"
      />
    );
  }
  if (mediaItem.kind === 'audio') {
    return (
      <audio
        key={index}
        src={resolveMediaUrl(mediaItem.url)}
        controls
      />
    );
  }
  return null;
})}




      {/* Bouton de suppression */}
     {isOwner && (
  <button
    type="button"
    className="delete-button"
    onClick={() => handleDeleteRetweet(retweet.id)}
    aria-label="Retirer cette republication"
  >
    ✖
  </button>
)}

      {/* Actions */}
      <div className="post-actions">
        <button onClick={() => fetchComments(retweet.id)}>
          <FaComment /> {comments[retweet.id]?.length || 0} Commentaires
        </button>
        <button onClick={() => handleShare(retweet.id)}>
          <FaShare /> Partager
        </button>
        <button onClick={() => handleRetweet(retweet.id)}>
          <FaRetweet /> Retweeter
        </button>
        <button onClick={() => handleLike(retweet.id)}>
          ❤️ {likes[retweet.id] || 0}
        </button>
      </div>

      {/* Commentaires */}
      {activeComments[retweet.id] && (
        <div className="comments-section">
          {comments[retweet.id]?.map((comment, index) => (
            <div key={index} className="comment">
             <img
  src={comment.profilePicture ? resolveMediaUrl(comment.profilePicture) : '/default-profile.png'}
  alt="Profil"
  className="profile-picture-comment"
/>

              <strong>{comment.username}</strong>
              <p>{comment.comment}</p>
            </div>
          ))}
          <div className="add-comment-section">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Ajouter un commentaire..."
            />
            <button onClick={() => handleComment(retweet.id, newComment)}>Envoyer</button>
          </div>
        </div>
      )}
    </div>
  ))
) : (
  <p>Aucun retweet pour le moment.</p>
)}


  </div>
)}

{/* Fin de la condition activeTab === 'retweets' */}
</div>

{/* Fin du profil utilisateur */}
</>
) : (
  <p>Chargement...</p>
)}


 
{/* Navigation en bas de page */}


<BottomNav />

{/* Icône utilisée uniquement pour éviter le warning ESLint */}
<div style={{ display: 'none' }}>
  <FaUsers />
</div>


</div>
);
};

export default Profile;