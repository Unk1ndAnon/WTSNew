import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

const WATCHLIST_KEY = 'tstream_watchlist_v1';

const configEl = document.getElementById('wx-firebase-config');
let firebaseConfig = null;
if (configEl && configEl.textContent) {
  try {
    firebaseConfig = JSON.parse(configEl.textContent);
  } catch {
    firebaseConfig = null;
  }
}

if (firebaseConfig && firebaseConfig.projectId && firebaseConfig.apiKey && firebaseConfig.firestoreDatabaseId) {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  const auth = getAuth(app);

  const handleFirestoreError = (error, operationType, path) => {
    const errInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email,
        emailVerified: auth.currentUser?.emailVerified,
        isAnonymous: auth.currentUser?.isAnonymous,
        tenantId: auth.currentUser?.tenantId,
        providerInfo:
          auth.currentUser?.providerData?.map((provider) => ({
            providerId: provider.providerId,
            email: provider.email,
          })) || [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  };

  async function testConnection() {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
  testConnection();

  let currentUser = null;
  let cloudItems = [];
  let authReady = false;

  const normalizePoster = (raw) => {
    const val = String(raw || '').trim();
    if (/^https:\/\/image\.tmdb\.org\/t\/p\/.+/.test(val)) return val.slice(0, 300);
    return '/img/noposter.png';
  };

  const normalizeHref = (raw, mediaType, tmdbId) => {
    const val = String(raw || '').trim();
    if (/^\/(movies|tv)\/[0-9]+\/.*\.html$/.test(val)) return val.slice(0, 300);
    return `/${mediaType === 'tv' ? 'tv' : 'movies'}/${tmdbId}/title.html`;
  };

  const getLocalWatchlist = () => {
    try {
      const raw = window.localStorage.getItem(WATCHLIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const emitWatchlistUpdate = () => {
    window.dispatchEvent(new CustomEvent('wx:watchlist-changed'));
  };

  const updateAuthUI = () => {
    const headerBtn = document.getElementById('wx-auth-btn');
    const headerLabel = document.getElementById('wx-auth-btn-label');
    const barText = document.getElementById('wx-watchlist-auth-text');
    const barBtn = document.getElementById('wx-watchlist-auth-btn');

    if (currentUser) {
      const name = (currentUser.displayName || currentUser.email || 'Account').split(' ')[0];
      if (headerLabel) headerLabel.textContent = name;
      if (headerBtn) {
        headerBtn.classList.add('is-signed-in');
        headerBtn.setAttribute('aria-label', `Signed in as ${currentUser.displayName || 'User'}. Click to sign out.`);
        headerBtn.title = `Signed in as ${currentUser.displayName || currentUser.email || ''} (Click to sign out)`;
      }
      if (barText) {
        barText.textContent = `Synced to cloud as ${currentUser.displayName || currentUser.email || 'Google User'}`;
      }
      if (barBtn) {
        const span = barBtn.querySelector('span');
        if (span) span.textContent = 'Sign Out';
        barBtn.classList.remove('wx-btn-primary');
        barBtn.classList.add('wx-btn-glass', 'glass-elevated');
      }
    } else {
      if (headerLabel) headerLabel.textContent = 'Sign In';
      if (headerBtn) {
        headerBtn.classList.remove('is-signed-in');
        headerBtn.setAttribute('aria-label', 'Sign in with Google to sync My List');
        headerBtn.title = 'Sign in with Google';
      }
      if (barText) {
        barText.textContent = 'Sign in with Google to sync your list across devices';
      }
      if (barBtn) {
        const span = barBtn.querySelector('span');
        if (span) span.textContent = 'Sign In';
        barBtn.classList.remove('wx-btn-glass', 'glass-elevated');
        barBtn.classList.add('wx-btn-primary');
      }
    }
    window.dispatchEvent(new CustomEvent('wx:auth-changed', { detail: { user: currentUser, ready: authReady } }));
  };

  async function ensureUserProfile(user) {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const displayName = String(user.displayName || 'Viewer').trim().slice(0, 120) || 'Viewer';
    const photoURL = String(user.photoURL || '').trim().slice(0, 500);

    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName,
          photoURL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existing = snap.data() || {};
        if (existing.displayName !== displayName || existing.photoURL !== photoURL) {
          await updateDoc(userRef, {
            displayName,
            photoURL,
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  async function fetchCloudWatchlist(uid) {
    const listPath = `users/${uid}/watchlist`;
    try {
      const q = query(collection(db, 'users', uid, 'watchlist'), orderBy('updatedAt', 'desc'), limit(200));
      const snap = await getDocs(q);
      const items = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        items.push({
          id: Number(d.tmdbId),
          type: d.mediaType === 'tv' ? 'tv' : 'movie',
          title: String(d.title || 'Title'),
          year: String(d.year || ''),
          rating: String(d.rating || 'N/A'),
          poster: String(d.poster || '/img/noposter.png'),
          href: String(d.href || '/'),
        });
      });
      return items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, listPath);
    }
  }

  async function writeCloudItem(uid, item) {
    const tmdbId = Math.trunc(Number(item.id));
    if (!Number.isFinite(tmdbId) || tmdbId < 1) return;
    const mediaType = item.type === 'tv' ? 'tv' : 'movie';
    const itemKey = `${mediaType}_${tmdbId}`;
    const itemPath = `users/${uid}/watchlist/${itemKey}`;
    const itemRef = doc(db, 'users', uid, 'watchlist', itemKey);

    try {
      await setDoc(itemRef, {
        ownerId: uid,
        tmdbId,
        mediaType,
        title: String(item.title || 'Title').trim().slice(0, 200) || 'Title',
        year: String(item.year || '').trim().slice(0, 10),
        rating: String(item.rating || 'N/A').trim().slice(0, 10),
        poster: normalizePoster(item.poster),
        href: normalizeHref(item.href, mediaType, tmdbId),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, itemPath);
    }
  }

  async function removeCloudItem(uid, id, type) {
    const tmdbId = Math.trunc(Number(id));
    const mediaType = type === 'tv' ? 'tv' : 'movie';
    const itemKey = `${mediaType}_${tmdbId}`;
    const itemPath = `users/${uid}/watchlist/${itemKey}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'watchlist', itemKey));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, itemPath);
    }
  }

  onAuthStateChanged(auth, async (user) => {
    currentUser = user || null;
    authReady = true;
    updateAuthUI();

    if (!user) {
      cloudItems = [];
      emitWatchlistUpdate();
      return;
    }

    try {
      await ensureUserProfile(user);
      let loaded = await fetchCloudWatchlist(user.uid);
      const localItems = getLocalWatchlist();
      const missingLocal = localItems
        .filter((l) => !loaded.some((c) => Number(c.id) === Number(l.id) && c.type === (l.type === 'tv' ? 'tv' : 'movie')))
        .slice(0, 20);

      for (const item of missingLocal) {
        await writeCloudItem(user.uid, item);
      }
      if (missingLocal.length > 0) {
        loaded = await fetchCloudWatchlist(user.uid);
      }
      cloudItems = loaded;
      emitWatchlistUpdate();
    } catch (error) {
      console.error(error);
    }
  });

  const handleAuthAction = async () => {
    if (currentUser) {
      await signOut(auth);
      return { signedIn: false };
    }
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
    return { signedIn: true };
  };

  window.wxCloudWatchlist = {
    isSignedIn: () => Boolean(currentUser),
    getUser: () => currentUser,
    getItems: () => [...cloudItems],
    async addItem(item) {
      if (!currentUser) return;
      const existsIdx = cloudItems.findIndex((x) => Number(x.id) === Number(item.id) && x.type === item.type);
      if (existsIdx === -1) cloudItems.unshift(item);
      emitWatchlistUpdate();
      await writeCloudItem(currentUser.uid, item);
    },
    async removeItem(id, type) {
      if (!currentUser) return;
      cloudItems = cloudItems.filter((x) => !(Number(x.id) === Number(id) && x.type === type));
      emitWatchlistUpdate();
      await removeCloudItem(currentUser.uid, id, type);
    },
    toggleAuth: handleAuthAction,
  };

  document.addEventListener('click', (event) => {
    const authTrigger = event.target.closest('#wx-auth-btn, #wx-watchlist-auth-btn');
    if (!authTrigger) return;
    handleAuthAction().catch((err) => {
      console.error('Auth error:', err);
    });
  });
}
