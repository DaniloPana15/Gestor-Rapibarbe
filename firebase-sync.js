import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

function isLocalOnlyMode() {
  return typeof window !== 'undefined' && Boolean(window.LOCAL_ONLY_MODE);
}

const COLLECTION_NAMES = ['clients', 'movs', 'inv', 'orders', 'tasks', 'invoices', 'accounts', 'expenses', 'trash'];
const FIREBASE_UID_KEY = 'rapibarbe_fb_uid_v1';
const FIREBASE_LAST_PROFILE_KEY = 'rapibarbe_fb_last_profile_v1';
const FIREBASE_EXPLICIT_SIGNOUT_KEY = 'rapibarbe_fb_logged_out_v1';
const FIREBASE_BOOTSTRAP_KEY = 'rapibarbe_fb_bootstrapped_v1';
const DELTA_SYNC_PREFIX = 'rapibarbe_last_delta_sync_';
const PENDING_DELETES_PREFIX = 'rapibarbe_pending_deletes_';
const LAST_SYNCED_IDS_PREFIX = 'rapibarbe_last_synced_ids_';
const PENDING_DOCS_PREFIX = 'rapibarbe_pending_docs_';
const MAX_BATCH_OPS = 380;
const BASE_RETRY_DELAY_MS = 2000;
const REAL_NET_CHECK_TIMEOUT_MS = 3500;

let firebaseConfig = null;
let app = null;
let auth = null;
let firestoreDb = null;
let initPromise = null;
let currentUser = null;
let offlineCachedProfile = null;
let workspaceReady = false;
let unsubscribers = [];
let metaUnsubscriber = null;
let collectionUnsubscribers = [];
let hasReconciledSession = false;
let isPushingBatch = false;
let queuedPushAfterFinish = false;
let pushDebounceTimer = null;
let retryPushTimer = null;
let retryDelayMs = BASE_RETRY_DELAY_MS;
let suppressSnapshotApply = false;
let lastQuotaErrorLink = '';
let remoteApplyDebounceTimer = null;
let lastAppliedRemoteRev = 0;
let permanentErrorRetryCount = 0;
let syncListenMode = 'full';
let isDeltaPulling = false;
let pendingFullCompleteCallback = null;
let lastRealOnlineState = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
let lastRealOnlineCheckedAt = 0;
let inFlightNetCheckPromise = null;
let inFlightResumePromise = null;
let lastResumeRunAt = 0;
const MAX_PERMANENT_ERROR_RETRIES = 2;

function saveLastConnectedProfile(user) {
  if (!user || !user.uid) return;
  try {
    const profile = {
      uid: String(user.uid).trim(),
      email: String(user.email || '').trim(),
      displayName: String(user.displayName || '').trim(),
      emailVerified: Boolean(user.emailVerified !== false),
      savedAt: Date.now()
    };
    localStorage.setItem(FIREBASE_LAST_PROFILE_KEY, JSON.stringify(profile));
    localStorage.setItem(FIREBASE_UID_KEY, profile.uid);
    localStorage.removeItem(FIREBASE_EXPLICIT_SIGNOUT_KEY);
  } catch (e) {}
}

function getLastConnectedProfile() {
  try {
    if (localStorage.getItem(FIREBASE_EXPLICIT_SIGNOUT_KEY) === '1') return null;
    const raw = localStorage.getItem(FIREBASE_LAST_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.uid && String(parsed.uid).trim()) {
      return {
        uid: String(parsed.uid).trim(),
        email: String(parsed.email || '').trim(),
        displayName: String(parsed.displayName || '').trim(),
        emailVerified: parsed.emailVerified !== false,
        savedAt: Number(parsed.savedAt) || 0
      };
    }
  } catch (e) {}
  return null;
}

function clearLastConnectedProfile(markExplicitSignOut = false) {
  try {
    localStorage.removeItem(FIREBASE_LAST_PROFILE_KEY);
    if (markExplicitSignOut) {
      localStorage.setItem(FIREBASE_EXPLICIT_SIGNOUT_KEY, '1');
    }
  } catch (e) {}
}

async function tryHydrateCurrentUserFromAuth() {
  if (currentUser && currentUser.emailVerified) return currentUser;
  if (!auth) return currentUser;
  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
  } catch (e) {}
  if (auth.currentUser) {
    currentUser = auth.currentUser;
    if (currentUser.emailVerified) {
      offlineCachedProfile = null;
      saveLastConnectedProfile(currentUser);
      ensurePersistentSyncQueuesLoaded(currentUser.uid);
    }
  }
  return currentUser;
}

function getMyDeviceId() {
  if (typeof window.getDeviceId === 'function') {
    return window.getDeviceId();
  }
  return localStorage.getItem('rapibarbe_device_id_v1') || 'WEB';
}

const initialLoaded = {
  meta: false,
  clients: false,
  movs: false,
  inv: false,
  orders: false,
  tasks: false,
  invoices: false,
  accounts: false,
  expenses: false,
  trash: false
};

const remoteDocs = {
  meta: null,
  clients: new Map(),
  movs: new Map(),
  inv: new Map(),
  orders: new Map(),
  tasks: new Map(),
  invoices: new Map(),
  accounts: new Map(),
  expenses: new Map(),
  trash: new Map()
};

const lastSyncedIds = {
  clients: new Set(),
  movs: new Set(),
  inv: new Set(),
  orders: new Set(),
  tasks: new Set(),
  invoices: new Set(),
  accounts: new Set(),
  expenses: new Set(),
  trash: new Set()
};

const pendingDeletes = {
  clients: new Map(),
  movs: new Map(),
  inv: new Map(),
  orders: new Map(),
  tasks: new Map(),
  invoices: new Map(),
  accounts: new Map(),
  expenses: new Map(),
  trash: new Map()
};

const pendingChangedDocs = new Map();
let loadedQueueScopeUid = '';

function getStorageScopeUid(explicitUid = '') {
  if (explicitUid) return String(explicitUid).trim();
  if (currentUser && currentUser.uid) return currentUser.uid;
  try {
    const storedUid = localStorage.getItem(FIREBASE_UID_KEY);
    if (storedUid && storedUid.trim()) return storedUid.trim();
  } catch (e) {}
  return 'default';
}

function saveLastSyncedIdsToStorage(explicitUid = '') {
  const scopeUid = getStorageScopeUid(explicitUid);
  const serialized = {};
  for (const col of COLLECTION_NAMES) {
    serialized[col] = Array.from(lastSyncedIds[col]);
  }
  try {
    localStorage.setItem(`${LAST_SYNCED_IDS_PREFIX}${scopeUid}`, JSON.stringify(serialized));
  } catch (e) {}
}

function savePendingDeletesToStorage(explicitUid = '') {
  const scopeUid = getStorageScopeUid(explicitUid);
  const serialized = {};
  for (const col of COLLECTION_NAMES) {
    if (pendingDeletes[col].size > 0) {
      serialized[col] = Object.fromEntries(pendingDeletes[col].entries());
    }
  }
  try {
    if (Object.keys(serialized).length > 0) {
      localStorage.setItem(`${PENDING_DELETES_PREFIX}${scopeUid}`, JSON.stringify(serialized));
    } else {
      localStorage.removeItem(`${PENDING_DELETES_PREFIX}${scopeUid}`);
    }
  } catch (e) {}
}

function savePendingChangedDocsToStorage(explicitUid = '') {
  const scopeUid = getStorageScopeUid(explicitUid);
  try {
    if (pendingChangedDocs.size > 0) {
      localStorage.setItem(`${PENDING_DOCS_PREFIX}${scopeUid}`, JSON.stringify(Object.fromEntries(pendingChangedDocs.entries())));
    } else {
      localStorage.removeItem(`${PENDING_DOCS_PREFIX}${scopeUid}`);
    }
  } catch (e) {}
}

function ensurePersistentSyncQueuesLoaded(explicitUid = '') {
  const scopeUid = getStorageScopeUid(explicitUid);
  if (loadedQueueScopeUid === scopeUid) return;

  // Migrate any 'default' scope queues recorded prior to auth hydration
  if (scopeUid !== 'default') {
    try {
      const defDeletesRaw = localStorage.getItem(`${PENDING_DELETES_PREFIX}default`);
      if (defDeletesRaw) {
        const defDeletes = JSON.parse(defDeletesRaw);
        for (const col of COLLECTION_NAMES) {
          const entries = defDeletes && defDeletes[col] ? Object.entries(defDeletes[col]) : [];
          for (const [docId, ts] of entries) {
            if (!pendingDeletes[col].has(docId)) {
              pendingDeletes[col].set(docId, Number(ts) || Date.now());
            }
          }
        }
        localStorage.removeItem(`${PENDING_DELETES_PREFIX}default`);
      }
      const defDocsRaw = localStorage.getItem(`${PENDING_DOCS_PREFIX}default`);
      if (defDocsRaw) {
        const defDocs = JSON.parse(defDocsRaw);
        for (const [k, v] of Object.entries(defDocs || {})) {
          if (!pendingChangedDocs.has(k)) pendingChangedDocs.set(k, v);
        }
        localStorage.removeItem(`${PENDING_DOCS_PREFIX}default`);
      }
    } catch (e) {}
  }

  for (const col of COLLECTION_NAMES) {
    lastSyncedIds[col].clear();
    pendingDeletes[col].clear();
  }
  pendingChangedDocs.clear();

  try {
    const rawIds = localStorage.getItem(`${LAST_SYNCED_IDS_PREFIX}${scopeUid}`);
    if (rawIds) {
      const parsedIds = JSON.parse(rawIds);
      for (const col of COLLECTION_NAMES) {
        const list = Array.isArray(parsedIds && parsedIds[col]) ? parsedIds[col] : [];
        for (const id of list) {
          if (id) lastSyncedIds[col].add(String(id));
        }
      }
    }
  } catch (e) {}

  try {
    const rawDeletes = localStorage.getItem(`${PENDING_DELETES_PREFIX}${scopeUid}`);
    if (rawDeletes) {
      const parsedDeletes = JSON.parse(rawDeletes);
      for (const col of COLLECTION_NAMES) {
        const entries = parsedDeletes && parsedDeletes[col] && typeof parsedDeletes[col] === 'object'
          ? Object.entries(parsedDeletes[col])
          : [];
        for (const [docId, ts] of entries) {
          if (docId) pendingDeletes[col].set(String(docId), Number(ts) || Date.now());
        }
      }
    }
  } catch (e) {}

  try {
    const rawDocs = localStorage.getItem(`${PENDING_DOCS_PREFIX}${scopeUid}`);
    if (rawDocs) {
      const parsedDocs = JSON.parse(rawDocs);
      for (const [k, v] of Object.entries(parsedDocs || {})) {
        if (k && v && typeof v === 'object') pendingChangedDocs.set(k, v);
      }
    }
  } catch (e) {}

  loadedQueueScopeUid = scopeUid;
}

export function queuePendingDelete(colName, docId, deletedAt = Date.now()) {
  if (isLocalOnlyMode()) return false;
  if (!COLLECTION_NAMES.includes(colName)) return false;
  const cleanId = toSafeDocId(docId, colName.slice(0, 3).toUpperCase());
  if (!cleanId) return false;
  ensurePersistentSyncQueuesLoaded();
  pendingDeletes[colName].set(cleanId, Number(deletedAt) || Date.now());
  pendingChangedDocs.delete(`${colName}::${cleanId}`);
  savePendingDeletesToStorage();
  savePendingChangedDocsToStorage();
  notifyAppUi();
  return true;
}

export function getPendingDeletesCount() {
  if (isLocalOnlyMode()) return 0;
  ensurePersistentSyncQueuesLoaded();
  let total = 0;
  for (const col of COLLECTION_NAMES) {
    total += pendingDeletes[col].size;
  }
  return total;
}

export function hasPendingDeletes() {
  if (isLocalOnlyMode()) return false;
  return getPendingDeletesCount() > 0;
}

function getRecordTs(colName, item) {
  if (!item || typeof item !== 'object') return 0;
  if (colName === 'trash') {
    return Number(item.deletedAt) || Number(item.expiresAt) || 0;
  }
  return Number(item.updatedAt) || Number(item.createdAt) || 0;
}

function getHumanRecordLabel(colName, item) {
  if (!item || typeof item !== 'object') return 'Registro';
  if (colName === 'clients') return String(item.barberia || item.barbero || 'Cliente').trim();
  if (colName === 'inv') return String(item.producto || item.codigo || 'Producto').trim();
  if (colName === 'movs') {
    const who = String(item.barberia || item.tipo || 'Operación').trim();
    return Number(item.monto) > 0 ? `${who} ($${Number(item.monto).toLocaleString('es-AR')})` : who;
  }
  if (colName === 'orders') return `Pedido ${String(item.cliente || '').replace('|', ' · ').trim()}`.trim();
  if (colName === 'tasks') return String(item.titulo || 'Tarea').trim();
  if (colName === 'invoices') return `Factura ${String(item.numero || item.empresa || '').trim()}`.trim();
  if (colName === 'accounts') return `Cuenta ${String(item.nombre || item.id || '').trim()}`.trim();
  if (colName === 'expenses') {
    const cat = String(item.categoria || 'Gasto').trim();
    return Number(item.monto) > 0 ? `${cat} ($${Number(item.monto).toLocaleString('es-AR')})` : cat;
  }
  if (colName === 'trash') return String(item.title || 'Papelera').trim();
  return 'Registro';
}

export function syncLocalDiff(localDb) {
  if (isLocalOnlyMode()) return 0;
  if (!localDb || typeof localDb !== 'object') return 0;
  ensurePersistentSyncQueuesLoaded();
  const nowTs = Date.now();
  let detectedDeletes = 0;
  let changedDocsCount = 0;

  for (const col of COLLECTION_NAMES) {
    const arr = Array.isArray(localDb[col]) ? localDb[col] : [];
    const presentIds = new Set();

    for (const item of arr) {
      const docId = getLocalItemDocId(col, item);
      if (!docId) continue;
      presentIds.add(docId);

      // Si se restauró desde papelera o se re-creó con el mismo ID, limpiar pendingDelete
      if (pendingDeletes[col].has(docId)) {
        pendingDeletes[col].delete(docId);
      }

      const remoteDoc = remoteDocs[col].get(docId);
      const localTs = getRecordTs(col, item);
      const remoteTs = getRecordTs(col, remoteDoc);
      const key = `${col}::${docId}`;
      if (!remoteDoc || localTs > remoteTs) {
        pendingChangedDocs.set(key, {
          col,
          docId,
          updatedAt: localTs || nowTs,
          label: getHumanRecordLabel(col, item)
        });
        changedDocsCount++;
      }
    }

    // Cualquier ID previamente confirmado en la nube que ya no esté en localDb -> pendingDelete persistente
    for (const knownId of lastSyncedIds[col]) {
      if (!presentIds.has(knownId)) {
        if (!pendingDeletes[col].has(knownId)) {
          pendingDeletes[col].set(knownId, nowTs);
          detectedDeletes++;
        }
        pendingChangedDocs.delete(`${col}::${knownId}`);
      }
    }
  }

  savePendingDeletesToStorage();
  savePendingChangedDocsToStorage();
  return detectedDeletes + changedDocsCount;
}

export function getPendingChangesCount() {
  if (isLocalOnlyMode()) return 0;
  ensurePersistentSyncQueuesLoaded();
  const localDb = getLocalDbSnapshot();
  const deleteCount = getPendingDeletesCount();
  const mediaEntries = typeof window.getDirtyMediaEntriesForFirebase === 'function'
    ? window.getDirtyMediaEntriesForFirebase()
    : [];
  let dirtyDocCount = pendingChangedDocs.size;

  if (dirtyDocCount === 0 && localDb) {
    const uid = getStorageScopeUid();
    for (const col of COLLECTION_NAMES) {
      const remoteMap = remoteDocs[col];
      if (!remoteMap || remoteMap.size === 0) continue;
      const arr = Array.isArray(localDb[col]) ? localDb[col] : [];
      for (const item of arr) {
        const docId = getLocalItemDocId(col, item);
        if (!docId) continue;
        const remoteDoc = remoteMap.get(docId);
        if (!remoteDoc) {
          dirtyDocCount++;
        } else if (col !== 'trash') {
          const serialized = serializeEntity(col, item, uid, docId);
          const cleanRemote = stripTsFieldsForComparison(remoteDoc);
          if (serialized && !stableEqual(serialized, cleanRemote)) {
            dirtyDocCount++;
          }
        }
      }
    }
  }

  const total = deleteCount + dirtyDocCount + mediaEntries.length;
  if (total === 0 && typeof window.hasPendingFirebaseOrMediaSync === 'function' && window.hasPendingFirebaseOrMediaSync()) {
    return 1;
  }
  return total;
}

function snapshotKnownIdsFromDb(targetDb) {
  if (!targetDb) return;
  ensurePersistentSyncQueuesLoaded();
  for (const col of COLLECTION_NAMES) {
    lastSyncedIds[col].clear();
    const arr = Array.isArray(targetDb[col]) ? targetDb[col] : [];
    for (const item of arr) {
      const id = getLocalItemDocId(col, item);
      if (id) lastSyncedIds[col].add(id);
    }
  }
  saveLastSyncedIdsToStorage();
}

function notifyAppUi() {
  if (typeof window.onFirebaseSyncStateChange === 'function') {
    window.onFirebaseSyncStateChange(getPublicStatus());
  }
}

function classifyFirestoreError(error) {
  const rawMsg = error instanceof Error ? error.message : String(error || '');
  const code = error && error.code ? String(error.code).toLowerCase() : '';
  const lower = (code + ' ' + rawMsg).toLowerCase();

  if (lower.includes('email_verified') || lower.includes('email not verified') || lower.includes('email-not-verified')) {
    return {
      kind: 'auth',
      code: 'email_verified',
      userMessage: 'email_verified: Tu cuenta Google no tiene el correo verificado para sincronizar.'
    };
  }
  if (lower.includes('unauthorized-domain') || lower.includes('unauthorized_domain') || lower.includes('auth/domain')) {
    const host = (typeof window !== 'undefined' && window.location && window.location.hostname) ? window.location.hostname : 'este dominio';
    return {
      kind: 'auth',
      code: 'auth/domain',
      userMessage: `auth/domain: El dominio "${host}" no está autorizado en Firebase Auth.`
    };
  }
  if (lower.includes('resource-exhausted') || lower.includes('resource_exhausted') || lower.includes('quota exceeded') || lower.includes('free daily')) {
    return {
      kind: 'quota',
      code: 'resource-exhausted',
      userMessage: 'resource-exhausted: Se alcanzó el límite diario gratuito de Firebase Firestore. Se reinicia mañana.'
    };
  }
  if (lower.includes('permission-denied') || lower.includes('permission_denied') || lower.includes('missing or insufficient permissions')) {
    return {
      kind: 'permission',
      code: 'permission-denied',
      userMessage: `permission-denied: Permiso denegado por las reglas de Firestore (${rawMsg.slice(0, 140)}).`
    };
  }
  if (lower.includes('invalid-argument') || lower.includes('invalid_argument') || lower.includes('validation') || lower.includes('nested entity')) {
    return {
      kind: 'schema',
      code: 'invalid-argument',
      userMessage: `invalid-argument: Documento con formato inválido (${rawMsg.slice(0, 140)}).`
    };
  }
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    lower.includes('unavailable') ||
    lower.includes('the client is offline') ||
    lower.includes('client is offline') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('offline')
  ) {
    return {
      kind: 'offline',
      code: code || 'unavailable',
      userMessage: 'Sin conexión con Firestore · Guardado local seguro'
    };
  }
  return {
    kind: 'network',
    code: code || 'network',
    userMessage: rawMsg || 'Error de conexión con Firebase.'
  };
}

export function handleFirestoreError(error, operationType, path, options = {}) {
  const errMsg = error instanceof Error ? error.message : String(error || 'Unknown Firestore error');
  const classified = classifyFirestoreError(error);
  const isOffline = classified.kind === 'offline';
  const user = auth ? auth.currentUser : null;
  const errInfo = {
    error: errMsg,
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo: (user && Array.isArray(user.providerData))
        ? user.providerData.map(provider => ({
          providerId: provider.providerId || null,
          email: provider.email || null
        }))
        : []
    },
    operationType,
    path: path || null
  };

  if (isOffline) {
    console.warn(`Firestore offline (${classified.code}) en ${operationType} ${path || ''}: trabajando en modo local seguro.`);
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }

  if (classified.kind === 'quota' || classified.kind === 'permission' || classified.kind === 'auth') {
    if (retryPushTimer) {
      clearTimeout(retryPushTimer);
      retryPushTimer = null;
    }
    if (pushDebounceTimer) {
      clearTimeout(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    if (pendingFullCompleteCallback) {
      const cb = pendingFullCompleteCallback;
      pendingFullCompleteCallback = null;
      try { cb(false); } catch (e) {}
    }
  }
  if (classified.kind === 'quota' && firebaseConfig) {
    if (errMsg.includes('Free daily read units per project') || errMsg.includes('Free daily')) {
      lastQuotaErrorLink = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
    }
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'quota',
        code: classified.code,
        message: classified.userMessage,
        upgradeLink: lastQuotaErrorLink
      });
    }
  } else if (typeof window.onFirebaseRuntimeError === 'function') {
    window.onFirebaseRuntimeError({
      kind: classified.kind,
      code: classified.code,
      message: classified.userMessage,
      upgradeLink: ''
    });
  }

  if (options && options.rethrow === false) {
    return errInfo;
  }
  throw new Error(JSON.stringify(errInfo));
}

export async function checkRealInternetConnection(timeoutMs = REAL_NET_CHECK_TIMEOUT_MS, forceProbe = false) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    lastRealOnlineState = false;
    lastRealOnlineCheckedAt = Date.now();
    return false;
  }
  const now = Date.now();
  if (!forceProbe && inFlightNetCheckPromise) {
    return inFlightNetCheckPromise;
  }
  if (!forceProbe && lastRealOnlineCheckedAt > 0 && (now - lastRealOnlineCheckedAt) < 1200) {
    return lastRealOnlineState;
  }

  const runProbe = async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => {
      try { controller.abort(); } catch (e) {}
    }, Math.max(1000, Number(timeoutMs) || REAL_NET_CHECK_TIMEOUT_MS)) : null;

    try {
      await fetch(`https://www.gstatic.com/generate_204?netcheck=${Date.now()}`, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {})
      });
      lastRealOnlineState = true;
      lastRealOnlineCheckedAt = Date.now();
      return true;
    } catch (err) {
      lastRealOnlineState = false;
      lastRealOnlineCheckedAt = Date.now();
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      inFlightNetCheckPromise = null;
    }
  };

  inFlightNetCheckPromise = runProbe();
  return inFlightNetCheckPromise;
}

export function isReallyOnline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  return lastRealOnlineState;
}

export function resetRetryBackoff() {
  retryDelayMs = BASE_RETRY_DELAY_MS;
  permanentErrorRetryCount = 0;
  if (retryPushTimer) {
    clearTimeout(retryPushTimer);
    retryPushTimer = null;
  }
}

async function testConnection() {
  if (!firestoreDb || !auth || !auth.currentUser) return false;
  const realOnline = await checkRealInternetConnection();
  if (!realOnline) return false;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
    return true;
  } catch (error) {
    const classified = classifyFirestoreError(error);
    if (classified.kind === 'offline') {
      console.warn('Firestore sin conexión en este momento; trabajando en modo offline local.');
      if (typeof window.onFirebaseRuntimeError === 'function') {
        window.onFirebaseRuntimeError({
          kind: 'offline',
          code: classified.code,
          message: classified.userMessage,
          upgradeLink: ''
        });
      }
      return false;
    }
    if (classified.kind === 'permission') {
      // El backend respondió (permiso evaluado en servidor)
      return true;
    }
    return false;
  }
}

function toSafeDocId(rawId, fallbackPrefix = 'DOC') {
  const raw = String(rawId || '').trim();
  let cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (!cleaned) {
    cleaned = `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  }
  if (cleaned.length > 120) {
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
    }
    cleaned = `${cleaned.slice(0, 108)}_${Math.abs(hash).toString(36)}`;
  }
  return cleaned;
}

export function mediaKeyToDocId(mediaKey) {
  const key = String(mediaKey || '').trim();
  if (key.startsWith('INV::')) return 'INV__' + toSafeDocId(key.slice(5).toUpperCase(), 'PROD');
  if (key.startsWith('TSK::')) return 'TSK__' + toSafeDocId(key.slice(5), 'TSK');
  if (key.startsWith('FAC::')) return 'FAC__' + toSafeDocId(key.slice(5), 'FAC');
  return toSafeDocId(key, 'MED');
}

function strClamp(val, maxLen, fallback = '') {
  const s = val === undefined || val === null ? fallback : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function numNonNeg(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function optFiniteNum(val, min = -100000000, max = 100000000) {
  if (val === undefined || val === null || val === '') return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  if (n < min) return min;
  if (n > max) return max;
  return Math.round(n * 100) / 100;
}

function normalizeHttpUrlSafe(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s"'<>]/.test(trimmed)) return '';
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href.length <= 2048 ? parsed.href : '';
  } catch (e) {
    return '';
  }
}

function extractIdTimestamp(idStr, fallback = 0) {
  const m = String(idStr || '').match(/(\d{12,14})/);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

function sanitizeJsonValue(val, depth = 0, maxKeys = 60) {
  if (depth > 5) return null;
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.toISOString() : '';
  if (typeof val === 'string') return strClamp(val, 4000);
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean') return val;
  if (Array.isArray(val)) {
    return val.slice(0, 200).map(item => sanitizeJsonValue(item, depth + 1, 60));
  }
  if (typeof val === 'object') {
    const out = {};
    const keys = Object.keys(val).slice(0, maxKeys);
    for (const k of keys) {
      if (val[k] === undefined || typeof val[k] === 'function') continue;
      out[strClamp(k, 128)] = sanitizeJsonValue(val[k], depth + 1, 60);
    }
    return out;
  }
  return strClamp(String(val), 4000);
}

function sanitizeLineItems(items, maxItems = 200) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, maxItems).map(it => {
    if (!it || typeof it !== 'object') return { producto: strClamp(it || 'Producto', 200), qty: 1, precio: 0 };
    const cleanQty = Math.max(1, Math.round(numNonNeg(it.qty, 1)));
    const clean = {
      codigo: strClamp(it.codigo || '', 128),
      producto: strClamp(String(it.producto || it.name || 'Producto').trim() || 'Producto', 220),
      qty: cleanQty,
      precio: numNonNeg(it.precio, 0)
    };
    if (it.promoTag) clean.promoTag = strClamp(it.promoTag, 80);
    return clean;
  });
}

function sanitizeInvoiceItems(items, maxItems = 200) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, maxItems).map(it => {
    if (!it || typeof it !== 'object') {
      return {
        productId: '',
        codigo: '',
        producto: strClamp(it || 'PRODUCTO', 220),
        qty: 1,
        costoUnitario: 0,
        precioVenta: 0,
        subtotal: 0
      };
    }
    const qty = Math.max(1, Math.round(numNonNeg(it.qty ?? it.cantidad, 1)));
    const costoUnitario = numNonNeg(it.costoUnitario ?? it.costo, 0);
    const precioVenta = numNonNeg(it.precioVenta ?? it.ventaSugerida ?? it.venta, 0);
    const subtotal = numNonNeg(it.subtotal, qty * costoUnitario);
    return {
      productId: strClamp(it.productId || it.id || '', 128),
      codigo: strClamp(it.codigo || '', 128).toUpperCase(),
      producto: strClamp(String(it.producto || it.nombre || 'PRODUCTO').trim() || 'PRODUCTO', 220).toUpperCase(),
      qty,
      costoUnitario,
      precioVenta,
      subtotal
    };
  });
}

function sanitizeComboComponents(components) {
  if (!Array.isArray(components)) return [];
  return components.slice(0, 100).map(c => ({
    codigo: strClamp(c && c.codigo ? c.codigo : '', 128).toUpperCase(),
    producto: strClamp(c && c.producto ? c.producto : '', 220).toUpperCase(),
    qty: Math.max(1, Math.round(numNonNeg(c && c.qty, 1)))
  }));
}

function sanitizeMediaItemsMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return out;
  const entries = Object.entries(rawMap).slice(0, 2000);
  for (const [k, v] of entries) {
    const cleanKey = strClamp(String(k || '').trim(), 160);
    if (!cleanKey || !v || typeof v !== 'object') continue;
    const item = { r: numNonNeg(v.r, 0) };
    if (v.d) item.d = 1;
    out[cleanKey] = item;
  }
  return out;
}

function stripTsFieldsForComparison(obj) {
  const copy = { ...obj };
  delete copy.fsCreatedAt;
  delete copy.fsUpdatedAt;
  delete copy.ownerId;
  return copy;
}

function stableEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!stableEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    if (keysA[i] !== keysB[i]) return false;
    if (!stableEqual(a[keysA[i]], b[keysB[i]])) return false;
  }
  return true;
}

function normalizeClientTierSafe(rawCat) {
  const clean = String(rawCat || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  if (clean === 'DIAMOND' || clean === 'DIAMANTE') return 'DIAMOND';
  if (clean === 'ORO' || clean === 'GOLD') return 'ORO';
  if (clean === 'PLATA' || clean === 'SILVER') return 'PLATA';
  return 'COBRE';
}

function normalizeOpTypeSafe(tipo) {
  const t = String(tipo || '').trim().toUpperCase();
  if (t === 'VENTA FIADA' || t === 'VENTA A CREDITO' || t === 'VENTA A CRÉDITO') return 'VENTA A CREDITO';
  if (t === 'VENTA CONTADO') return 'VENTA CONTADO';
  if (t === 'ABONO / PAGO' || t === 'ABONO' || t === 'PAGO') return 'ABONO / PAGO';
  if (t === 'PEDIDO') return 'PEDIDO';
  if (t === 'PAGO FACTURA') return 'PAGO FACTURA';
  return 'VENTA CONTADO';
}

function normalizeTaskCategorySafe(cat) {
  const clean = String(cat || '').trim().toUpperCase();
  if (['GENERAL', 'COMPRAS', 'LOGISTICA', 'STOCK', 'CONTENIDO', 'ADMIN'].includes(clean)) return clean;
  return 'GENERAL';
}

function normalizeOrderStatusSafe(estado) {
  const clean = String(estado || '').trim().toUpperCase();
  if (['PENDIENTE', 'PREPARADO', 'ENTREGADO'].includes(clean)) return clean;
  return 'PENDIENTE';
}

function normalizeInvoiceBrandSafe(emp) {
  const clean = String(emp || '').trim().toUpperCase();
  if (['WMARK', 'VGR', 'MOSKU', 'OTRA'].includes(clean)) return clean;
  return 'OTRA';
}

function serializeEntity(colName, item, uid, docId) {
  const safeUid = toSafeDocId(uid, 'USR');
  if (colName === 'clients') {
    const cleanId = toSafeDocId(docId || item.id, 'CLI');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const barberiaVal = strClamp(String(item.barberia ?? '').trim() || 'SIN NOMBRE', 160);
    return {
      id: cleanId,
      barberia: barberiaVal,
      barbero: strClamp(item.barbero || '', 160),
      zona: strClamp(item.zona || '', 120),
      ruta: strClamp(item.ruta || 'A DEFINIR', 80),
      telefono: strClamp(item.telefono || item.tel || '', 64),
      categoria: normalizeClientTierSafe(item.categoria),
      direccion: strClamp(item.direccion || '', 240),
      deudaBase: numNonNeg(item.deudaBase, 0),
      notas: strClamp(item.notas || '', 1000),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
  }
  if (colName === 'movs') {
    const cleanId = toSafeDocId(docId || item.id, 'MOV');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const out = {
      id: cleanId,
      fecha: strClamp(item.fecha || '', 32),
      tipo: normalizeOpTypeSafe(item.tipo),
      barberia: strClamp(item.barberia || '', 180),
      barbero: strClamp(item.barbero || '', 160),
      zona: strClamp(item.zona || '', 120),
      monto: numNonNeg(item.monto, 0),
      medio: strClamp(item.medio || 'EFECTIVO', 64),
      detalle: strClamp(item.detalle || '', 2000),
      obs: strClamp(item.obs !== undefined ? item.obs : (item.nota || ''), 2000),
      items: sanitizeLineItems(item.items, 200),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
    if (item.invoiceId) out.invoiceId = strClamp(item.invoiceId, 128);
    if (item.invoiceNumero) out.invoiceNumero = strClamp(item.invoiceNumero, 120);
    if (item.isBaseDebtAdjust !== undefined) out.isBaseDebtAdjust = Boolean(item.isBaseDebtAdjust);
    const costoTotal = optFiniteNum(item.costoTotal, 0, 1000000000);
    const gananciaEstimada = optFiniteNum(item.gananciaEstimada, -100000000, 100000000);
    const porcentajeGanancia = optFiniteNum(item.porcentajeGanancia, -1000, 100000);
    if (costoTotal !== undefined) out.costoTotal = costoTotal;
    if (gananciaEstimada !== undefined) out.gananciaEstimada = gananciaEstimada;
    if (porcentajeGanancia !== undefined) out.porcentajeGanancia = porcentajeGanancia;
    return out;
  }
  if (colName === 'inv') {
    const cleanId = toSafeDocId(docId || item.id || item.codigo, 'PROD');
    const codigo = strClamp(String(item.codigo || cleanId || 'ART').trim() || 'ART', 128);
    const rawStockNum = Number(item.stock);
    let stockNum = Number.isFinite(rawStockNum) ? Math.round(rawStockNum) : 0;
    if (stockNum < -100000) stockNum = -100000;
    if (stockNum > 10000000) stockNum = 10000000;
    const thumbRaw = typeof item.thumb === 'string' && item.thumb.length <= 4500 ? item.thumb : '';
    const photoUrlRaw = normalizeHttpUrlSafe(item.photoUrl);
    const prodName = strClamp(String(item.producto ?? '').trim() || 'ARTICULO', 220);
    const cleanAliases = Array.isArray(item.aliases)
      ? item.aliases.slice(0, 40).map(a => strClamp(a, 120)).filter(Boolean)
      : [];
    const out = {
      id: cleanId,
      codigo,
      producto: prodName,
      stock: stockNum,
      costo: numNonNeg(item.costo, 0),
      venta: numNonNeg(item.venta, 0),
      hasPhoto: Boolean(item.hasPhoto),
      thumb: thumbRaw,
      isCombo: Boolean(item.isCombo || (Array.isArray(item.components) && item.components.length > 0)),
      components: sanitizeComboComponents(item.components),
      updatedAt: numNonNeg(item.updatedAt, 0),
      ownerId: safeUid
    };
    if (cleanAliases.length > 0) out.aliases = cleanAliases;
    if (photoUrlRaw) out.photoUrl = photoUrlRaw;
    return out;
  }
  if (colName === 'orders') {
    const cleanId = toSafeDocId(docId || item.id, 'ORD');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const out = {
      id: cleanId,
      fecha: strClamp(item.fecha || '', 32),
      cliente: strClamp(item.cliente || '', 200),
      zona: strClamp(item.zona || '', 120),
      ruta: strClamp(item.ruta || 'A DEFINIR', 80),
      marca: strClamp(item.marca || 'AUTO', 40),
      items: sanitizeLineItems(item.items, 200),
      detalleManual: strClamp(item.detalleManual || '', 2000),
      totalEstimado: numNonNeg(item.totalEstimado, 0),
      sena: numNonNeg(item.sena, 0),
      estado: normalizeOrderStatusSafe(item.estado),
      stockDeducted: Boolean(item.stockDeducted),
      notas: strClamp(item.notas || '', 2000),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
    const costoTotal = optFiniteNum(item.costoTotal, 0, 1000000000);
    const gananciaEstimada = optFiniteNum(item.gananciaEstimada, -100000000, 100000000);
    const porcentajeGanancia = optFiniteNum(item.porcentajeGanancia, -1000, 100000);
    if (costoTotal !== undefined) out.costoTotal = costoTotal;
    if (gananciaEstimada !== undefined) out.gananciaEstimada = gananciaEstimada;
    if (porcentajeGanancia !== undefined) out.porcentajeGanancia = porcentajeGanancia;
    return out;
  }
  if (colName === 'tasks') {
    const cleanId = toSafeDocId(docId || item.id, 'TSK');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const tags = Array.isArray(item.tags)
      ? item.tags.slice(0, 20).map(t => strClamp(t, 60)).filter(Boolean)
      : [];
    const rawImgCount = Number(item.imageCount);
    const imgCount = Math.min(15, Math.max(0, Number.isFinite(rawImgCount) ? Math.round(rawImgCount) : 0));
    const descRaw = item.desc !== undefined ? item.desc : (item.notas || '');
    const fechaInicio = strClamp(item.fechaInicio || '', 32);
    const horaInicio = strClamp(item.horaInicio || '', 16);
    const fechaFin = strClamp(item.fechaFin || item.fecha || '', 32);
    const horaFin = strClamp(item.horaFin || '', 16);
    const fecha = strClamp(item.fecha || fechaFin || fechaInicio || '', 32);
    const rawRec = Number(item.recordatorioMinutos);
    const recordatorioMinutos = Number.isFinite(rawRec) ? Math.min(43200, Math.max(0, Math.round(rawRec))) : 0;
    return {
      id: cleanId,
      fecha,
      fechaInicio,
      horaInicio,
      fechaFin,
      horaFin,
      recordatorioMinutos,
      categoria: normalizeTaskCategorySafe(item.categoria),
      tags,
      titulo: strClamp(String(item.titulo ?? '').trim() || 'Sin título', 240),
      desc: strClamp(descRaw || '', 4000),
      hasImages: Boolean(item.hasImages),
      imageCount: imgCount,
      done: Boolean(item.done),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
  }
  if (colName === 'invoices') {
    const cleanId = toSafeDocId(docId || item.id, 'FAC');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const monto = numNonNeg(item.monto, 0);
    const condicion = String(item.condicion || '').toUpperCase() === 'CREDITO' ? 'CREDITO' : 'CONTADO';
    const montoPagado = condicion === 'CONTADO' ? monto : Math.min(monto, numNonNeg(item.montoPagado, 0));
    const estado = (condicion === 'CONTADO' || (monto > 0 && montoPagado >= monto)) ? 'PAGADA' : 'PENDIENTE';
    const cleanInvoice = {
      id: cleanId,
      empresa: normalizeInvoiceBrandSafe(item.empresa),
      fecha: strClamp(item.fecha || '', 32),
      numero: strClamp(item.numero || '', 120),
      cliente: strClamp(item.cliente || '', 200),
      condicion,
      montoPagado,
      estado,
      detalle: strClamp(item.detalle || '', 2000),
      monto,
      notas: strClamp(item.notas || '', 2000),
      direccion: strClamp(item.direccion || '', 240),
      hasFile: Boolean(item.hasFile),
      fileName: strClamp(item.fileName || '', 255),
      fileType: strClamp(item.fileType || '', 128),
      fileSize: numNonNeg(item.fileSize, 0),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
    if (Array.isArray(item.items)) {
      cleanInvoice.items = sanitizeInvoiceItems(item.items, 200);
    }
    return cleanInvoice;
  }
  if (colName === 'accounts') {
    const cleanId = toSafeDocId(docId || item.id, 'ACC');
    const rawTipo = String(item.tipo || '').trim().toUpperCase();
    const tipo = ['DIGITAL', 'BANCO', 'EFECTIVO'].includes(rawTipo) ? rawTipo : 'DIGITAL';
    const rawSaldo = Number(item.saldoInicial);
    let saldoInicial = Number.isFinite(rawSaldo) ? Math.round(rawSaldo * 100) / 100 : 0;
    if (saldoInicial < -1000000000) saldoInicial = -1000000000;
    if (saldoInicial > 1000000000) saldoInicial = 1000000000;
    const titular = strClamp(String(item.titular || '').trim(), 100);
    const rawLogo = String(item.logo || '').trim();
    let logo = '';
    if (rawLogo && rawLogo.length <= 150000) {
      if (/^https?:\/\//i.test(rawLogo)) {
        logo = rawLogo;
      } else if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawLogo)) {
        logo = rawLogo;
      }
    }
    const cleanAcc = {
      id: cleanId,
      nombre: strClamp(String(item.nombre || 'Cuenta').trim() || 'Cuenta', 80),
      tipo,
      titular,
      logo,
      saldoInicial,
      updatedAt: numNonNeg(item.updatedAt, 0),
      ownerId: safeUid
    };
    return cleanAcc;
  }
  if (colName === 'expenses') {
    const cleanId = toSafeDocId(docId || item.id, 'EXP');
    const cAt = numNonNeg(item.createdAt, extractIdTimestamp(cleanId, 0));
    const rawAmbito = String(item.ambito || '').trim().toUpperCase();
    const ambito = rawAmbito === 'HOGAR' ? 'HOGAR' : 'EMPRENDIMIENTO';
    const fechaClean = strClamp(String(item.fecha || '').trim() || new Date().toISOString().slice(0, 10), 32);
    const montoClean = Math.min(1000000000, numNonNeg(item.monto, 0));
    return {
      id: cleanId,
      fecha: fechaClean,
      ambito,
      categoria: strClamp(String(item.categoria || 'Otro').trim() || 'Otro', 80),
      accountId: strClamp(String(item.accountId || 'ACC_EFECTIVO').trim() || 'ACC_EFECTIVO', 128),
      monto: montoClean,
      detalle: strClamp(String(item.detalle || '').trim(), 500),
      createdAt: cAt,
      updatedAt: numNonNeg(item.updatedAt, cAt),
      ownerId: safeUid
    };
  }
  if (colName === 'trash') {
    const cleanId = toSafeDocId(docId || item.trashId, 'TRASH');
    const delAt = numNonNeg(item.deletedAt, extractIdTimestamp(cleanId, 0));
    const expAt = Math.max(delAt, numNonNeg(item.expiresAt, delAt + 86400000));
    const allowedTypes = ['CLIENT', 'PRODUCT', 'TASK', 'MOVEMENT', 'ORDER', 'INVOICE'];
    const rawType = String(item.type || '').toUpperCase();
    const cleanType = allowedTypes.includes(rawType) ? rawType : 'CLIENT';
    const rawData = item.data && typeof item.data === 'object' ? sanitizeJsonValue(item.data, 1, 60) : {};
    const rawMeta = item.meta && typeof item.meta === 'object' ? sanitizeJsonValue(item.meta, 1, 30) : {};
    return {
      trashId: cleanId,
      type: cleanType,
      title: strClamp(String(item.title ?? '').trim() || 'Elemento borrado', 240),
      subtitle: strClamp(item.subtitle || '', 300),
      deletedAt: delAt,
      expiresAt: expAt,
      data: (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) ? rawData : {},
      meta: (rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)) ? rawMeta : {},
      ownerId: safeUid
    };
  }
  return null;
}

function generateFixedInvId() {
  return `PROD_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function getLocalItemDocId(colName, item) {
  if (!item || typeof item !== 'object') return '';
  if (colName === 'inv') {
    if (item.id && String(item.id).trim()) {
      return toSafeDocId(item.id, 'PROD');
    }
    const cleanCode = String(item.codigo || '').trim().toUpperCase();
    if (cleanCode && remoteDocs.inv && remoteDocs.inv.size > 0) {
      for (const [remoteId, rDoc] of remoteDocs.inv.entries()) {
        if (String(rDoc && rDoc.codigo || '').trim().toUpperCase() === cleanCode) {
          item.id = remoteId;
          return toSafeDocId(remoteId, 'PROD');
        }
      }
    }
    const assigned = typeof window.generateFixedProductId === 'function'
      ? window.generateFixedProductId()
      : generateFixedInvId();
    item.id = assigned;
    return toSafeDocId(assigned, 'PROD');
  }
  if (colName === 'trash') return toSafeDocId(item.trashId, 'TRASH');
  return toSafeDocId(item.id, colName.slice(0, 3).toUpperCase());
}

function serializeMediaDoc(mediaKey, payload, uid) {
  const mediaId = mediaKeyToDocId(mediaKey);
  const kindType = mediaKey.startsWith('INV::') ? 'INV' : (mediaKey.startsWith('TSK::') ? 'TSK' : 'FAC');
  const targetId = mediaKey.includes('::') ? mediaKey.split('::').slice(1).join('::') : mediaKey;
  return {
    id: mediaId,
    mediaKey: strClamp(mediaKey, 160),
    kindType,
    targetId: strClamp(targetId, 128),
    fullDataUrl: strClamp(payload.fullDataUrl || '', 750000),
    thumbDataUrl: strClamp(payload.thumbDataUrl || '', 20000),
    images: Array.isArray(payload.images) ? payload.images.slice(0, 15).map(s => strClamp(s, 120000)) : [],
    fileName: strClamp(payload.fileName || '', 255),
    fileType: strClamp(payload.fileType || '', 128),
    fileSize: numNonNeg(payload.fileSize, 0),
    fileKind: strClamp(payload.kind || payload.fileKind || '', 40),
    dataUrl: strClamp(payload.dataUrl || '', 750000),
    previewText: strClamp(payload.previewText || '', 20000),
    previewTableHtml: strClamp(payload.previewTableHtml || '', 30000),
    updatedAt: numNonNeg(payload.updatedAt, Date.now()),
    ownerId: toSafeDocId(uid, 'USR')
  };
}

async function ensureWorkspaceDoc(user, rev = 0) {
  if (!firestoreDb || !user || !user.uid) return false;
  const uid = toSafeDocId(user.uid, 'USR');
  const userPath = `users/${uid}`;
  if (!user.emailVerified) {
    const err = new Error('email_verified: El correo de Google no está verificado.');
    err.code = 'auth/email-not-verified';
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'auth',
        code: 'email_verified',
        message: 'email_verified: Tu cuenta Google no tiene correo verificado para sincronizar.',
        upgradeLink: ''
      });
    }
    throw err;
  }

  const userRef = doc(firestoreDb, 'users', uid);
  const deviceId = typeof window.getDeviceId === 'function' ? window.getDeviceId() : 'WEB';
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: uid,
        email: strClamp(user.email || '', 254),
        displayName: strClamp(user.displayName || 'Rapibarbe', 160),
        rev: numNonNeg(rev, Date.now()),
        deviceId: strClamp(deviceId, 128),
        fsCreatedAt: serverTimestamp(),
        fsUpdatedAt: serverTimestamp()
      });
    } else if (rev > 0) {
      await updateDoc(userRef, {
        email: strClamp(user.email || '', 254),
        displayName: strClamp(user.displayName || 'Rapibarbe', 160),
        rev: numNonNeg(rev, Date.now()),
        deviceId: strClamp(deviceId, 128),
        fsUpdatedAt: serverTimestamp()
      });
    }
    workspaceReady = true;
    return true;
  } catch (error) {
    const classified = classifyFirestoreError(error);
    if (classified.kind === 'offline') {
      workspaceReady = false;
      console.warn('ensureWorkspaceDoc diferido por falta de conexión con Firestore; operando en modo offline local.');
      if (typeof window.onFirebaseRuntimeError === 'function') {
        window.onFirebaseRuntimeError({
          kind: 'offline',
          code: classified.code,
          message: classified.userMessage,
          upgradeLink: ''
        });
      }
      return false;
    }
    console.error('ensureWorkspaceDoc failed:', classified.code, error);
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: classified.kind,
        code: classified.code,
        message: `${classified.code}: ${classified.userMessage}`,
        upgradeLink: ''
      });
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
    return false;
  }
}

function getLocalDbSnapshot() {
  if (typeof window.getRapibarbeDbSnapshot === 'function') {
    return window.getRapibarbeDbSnapshot();
  }
  return null;
}

function hasAnyRecordsInDb(targetDb) {
  if (!targetDb) return false;
  return COLLECTION_NAMES.some(col => Array.isArray(targetDb[col]) && targetDb[col].length > 0);
}

function hasAnyRecordsInRemote() {
  return COLLECTION_NAMES.some(col => remoteDocs[col].size > 0);
}

function sortCollectionDocsForApp(colName, arr) {
  if (colName === 'movs') {
    return arr.sort((a, b) => {
      const diff = (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      if (diff !== 0) return diff;
      return String(a.fecha || '').localeCompare(String(b.fecha || ''));
    });
  }
  if (colName === 'trash') {
    return arr.sort((a, b) => (Number(b.deletedAt) || 0) - (Number(a.deletedAt) || 0));
  }
  return arr.sort((a, b) => {
    const tA = Number(a.createdAt) || Number(a.updatedAt) || 0;
    const tB = Number(b.createdAt) || Number(b.updatedAt) || 0;
    return tB - tA;
  });
}

function buildRemoteDbObject() {
  const out = {};
  for (const col of COLLECTION_NAMES) {
    const list = [];
    remoteDocs[col].forEach((docData) => {
      list.push(stripTsFieldsForComparison(docData));
    });
    out[col] = sortCollectionDocsForApp(col, list);
  }
  const meta = remoteDocs.meta || {};
  out._sync = {
    rev: Number(meta.rev) || 0,
    deviceId: meta.deviceId || '',
    updatedAt: meta.updatedAtIso || ''
  };
  out._media = {
    version: 1,
    shards: [],
    items: (meta.mediaItems && typeof meta.mediaItems === 'object') ? { ...meta.mediaItems } : {}
  };
  return out;
}

function getDeltaSyncKey(uid) {
  return `${DELTA_SYNC_PREFIX}${uid}`;
}

function getLastDeltaSync(uid) {
  if (!uid) return 0;
  try {
    const raw = Number(localStorage.getItem(getDeltaSyncKey(uid)));
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  } catch (e) {
    return 0;
  }
}

function setLastDeltaSync(uid, ts) {
  if (!uid) return 0;
  const n = Math.floor(Number(ts) || 0);
  if (!Number.isFinite(n) || n <= 0) return getLastDeltaSync(uid);
  const prev = getLastDeltaSync(uid);
  const next = Math.max(prev, n);
  try {
    localStorage.setItem(getDeltaSyncKey(uid), String(next));
  } catch (e) {}
  return next;
}

function clearLastDeltaSync(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(getDeltaSyncKey(uid));
  } catch (e) {}
}

function computeMaxSyncedTimestampFromRemoteOrDb(localDb = null) {
  let maxTs = 0;
  for (const colName of COLLECTION_NAMES) {
    const tsField = colName === 'trash' ? 'deletedAt' : 'updatedAt';
    remoteDocs[colName].forEach((docData) => {
      const val = Number(docData && docData[tsField]) || Number(docData && docData.createdAt) || 0;
      if (Number.isFinite(val) && val > maxTs) maxTs = val;
    });
    if (localDb && Array.isArray(localDb[colName])) {
      for (const item of localDb[colName]) {
        const val = Number(item && item[tsField]) || Number(item && item.createdAt) || 0;
        if (Number.isFinite(val) && val > maxTs) maxTs = val;
      }
    }
  }
  return maxTs;
}

function seedRemoteMirrorFromLocalDb(localDb, uid) {
  if (!localDb || !uid) return;
  ensurePersistentSyncQueuesLoaded(uid);
  const hasSavedSyncedIds = COLLECTION_NAMES.some(col => lastSyncedIds[col].size > 0);
  if (hasSavedSyncedIds) {
    reconcileLocalDeletesAgainstSeed(localDb);
  }

  for (const colName of COLLECTION_NAMES) {
    const map = remoteDocs[colName];
    map.clear();
    const arr = Array.isArray(localDb[colName]) ? localDb[colName] : [];
    for (const item of arr) {
      const docId = getLocalItemDocId(colName, item);
      if (!docId) continue;
      const serialized = serializeEntity(colName, item, uid, docId);
      if (serialized) {
        map.set(docId, serialized);
        if (!hasSavedSyncedIds) {
          lastSyncedIds[colName].add(docId);
        }
      }
    }
  }
  if (!hasSavedSyncedIds) {
    saveLastSyncedIdsToStorage(uid);
  }
}

function reconcileLocalDeletesAgainstSeed(localDb) {
  if (!localDb) return;
  const nowTs = Date.now();
  let changed = false;
  for (const colName of COLLECTION_NAMES) {
    const arr = Array.isArray(localDb[colName]) ? localDb[colName] : [];
    const presentIds = new Set(arr.map(it => getLocalItemDocId(colName, it)).filter(Boolean));
    for (const knownId of lastSyncedIds[colName]) {
      if (!presentIds.has(knownId) && !pendingDeletes[colName].has(knownId)) {
        pendingDeletes[colName].set(knownId, nowTs);
        changed = true;
      }
    }
  }
  if (changed) savePendingDeletesToStorage();
}

function pruneRemoteDocFromTrashEntry(trashEntry) {
  if (!trashEntry || typeof trashEntry !== 'object') return;
  const typeToCol = {
    CLIENT: 'clients',
    PRODUCT: 'inv',
    TASK: 'tasks',
    MOVEMENT: 'movs',
    ORDER: 'orders',
    INVOICE: 'invoices'
  };
  const targetCol = typeToCol[String(trashEntry.type || '').toUpperCase()];
  if (!targetCol || !trashEntry.data || typeof trashEntry.data !== 'object') return;
  const targetId = getLocalItemDocId(targetCol, trashEntry.data);
  if (!targetId) return;
  const existing = remoteDocs[targetCol].get(targetId);
  if (!existing) return;
  const existingTs = Number(existing.updatedAt) || Number(existing.createdAt) || 0;
  const deletedAt = Number(trashEntry.deletedAt) || 0;
  if (deletedAt >= existingTs) {
    remoteDocs[targetCol].delete(targetId);
  }
}

function detachCollectionListenersOnly() {
  collectionUnsubscribers.forEach(unsub => {
    try { unsub(); } catch (e) {}
  });
  collectionUnsubscribers = [];
  unsubscribers = metaUnsubscriber ? [metaUnsubscriber] : [];
  syncListenMode = 'delta';
}

function clearSubscriptions() {
  if (remoteApplyDebounceTimer) {
    clearTimeout(remoteApplyDebounceTimer);
    remoteApplyDebounceTimer = null;
  }
  lastAppliedRemoteRev = 0;
  unsubscribers.forEach(unsub => {
    try { unsub(); } catch (e) {}
  });
  unsubscribers = [];
  metaUnsubscriber = null;
  collectionUnsubscribers = [];
  syncListenMode = 'full';
  isDeltaPulling = false;
  if (pendingFullCompleteCallback) {
    const cb = pendingFullCompleteCallback;
    pendingFullCompleteCallback = null;
    try { cb(false); } catch (e) {}
  }
  hasReconciledSession = false;
  workspaceReady = false;
  for (const k of Object.keys(initialLoaded)) initialLoaded[k] = false;
  remoteDocs.meta = null;
  for (const col of COLLECTION_NAMES) {
    remoteDocs[col].clear();
  }
}

function allInitialSnapshotsReady() {
  return Object.values(initialLoaded).every(Boolean);
}

function hasPendingLocalWork(localDb = null) {
  const targetDb = localDb || getLocalDbSnapshot();
  if (hasPendingDeletes()) return true;
  if (pendingChangedDocs.size > 0) return true;
  if (typeof window.hasPendingFirebaseOrMediaSync === 'function' && window.hasPendingFirebaseOrMediaSync()) {
    return true;
  }
  const localRev = Number(targetDb && targetDb._sync && targetDb._sync.rev) || 0;
  const remoteRev = Number(remoteDocs.meta && remoteDocs.meta.rev) || 0;
  return localRev > remoteRev && remoteRev >= 0;
}

function scheduleDebouncedRemoteApply(revToApply, delayMs = 350) {
  if (remoteApplyDebounceTimer) {
    clearTimeout(remoteApplyDebounceTimer);
  }
  remoteApplyDebounceTimer = setTimeout(async () => {
    remoteApplyDebounceTimer = null;
    if (!hasReconciledSession || suppressSnapshotApply || isPushingBatch) return;

    // Menos redibujados: evitar pisar si el usuario está tipeando en un input o con modal abierto
    if (typeof window.isUserActivelyEditing === 'function' && window.isUserActivelyEditing()) {
      scheduleDebouncedRemoteApply(revToApply, 750);
      return;
    }

    lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, revToApply);
    if (syncListenMode === 'delta' && currentUser && currentUser.emailVerified) {
      if (hasPendingLocalWork()) {
        await pullIncrementalDeltas(currentUser.uid, getLastDeltaSync(currentUser.uid), {
          targetRev: revToApply,
          applyUi: false
        });
        const localDb = getLocalDbSnapshot();
        reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
        await pushLocalDbToFirestore(true);
        await applyRemoteToLocalApp({ showConflictToast: false });
        return;
      }
      await pullIncrementalDeltas(currentUser.uid, getLastDeltaSync(currentUser.uid), {
        targetRev: revToApply,
        applyUi: true
      });
    } else {
      if (hasPendingLocalWork()) {
        const localDb = getLocalDbSnapshot();
        reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
        await pushLocalDbToFirestore(true);
      }
      await applyRemoteToLocalApp({ showConflictToast: true });
    }
  }, delayMs);
}

async function pullIncrementalDeltas(uid, sinceTs, opts = {}) {
  if (!firestoreDb || !uid || isDeltaPulling) return { changedCount: 0, maxTs: Number(sinceTs) || 0 };
  isDeltaPulling = true;
  const baseSince = Math.max(0, Math.floor(Number(sinceTs) || 0));
  let maxSeenTs = baseSince;
  let changedCount = 0;

  try {
    for (const colName of COLLECTION_NAMES) {
      const colPath = `users/${uid}/${colName}`;
      const tsField = colName === 'trash' ? 'deletedAt' : 'updatedAt';
      const colRef = collection(firestoreDb, 'users', uid, colName);
      let snap = null;

      try {
        const deltaQ = query(colRef, where('ownerId', '==', uid), where(tsField, '>', baseSince));
        snap = await getDocs(deltaQ);
      } catch (err) {
        const code = err && err.code ? String(err.code).toLowerCase() : '';
        const msg = err && err.message ? String(err.message).toLowerCase() : '';
        if (code.includes('failed-precondition') || msg.includes('requires an index')) {
          console.warn('Índice compuesto requerido para consulta incremental en', colPath, '- usando lectura de respaldo:', err.message);
          snap = await getDocs(query(colRef, where('ownerId', '==', uid)));
        } else {
          handleFirestoreError(err, OperationType.LIST, colPath);
          throw err;
        }
      }

      if (snap) {
        snap.forEach((d) => {
          const data = d.data();
          remoteDocs[colName].set(d.id, data);
          changedCount++;
          const docTs = Number(data && data[tsField]) || Number(data && data.createdAt) || 0;
          if (Number.isFinite(docTs) && docTs > maxSeenTs) {
            maxSeenTs = docTs;
          }
          if (colName === 'trash') {
            pruneRemoteDocFromTrashEntry(data);
          }
        });
      }
    }

    if (maxSeenTs > baseSince) {
      setLastDeltaSync(uid, maxSeenTs);
    }

    const targetRev = Number(opts.targetRev) || Number(remoteDocs.meta && remoteDocs.meta.rev) || 0;
    if (targetRev > 0) {
      lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, targetRev);
    }

    if (opts.applyUi !== false) {
      if (targetRev > 0 && !hasPendingLocalWork() && typeof window.clearStaleLocalDirtyFlag === 'function') {
        window.clearStaleLocalDirtyFlag(targetRev);
      }
      await applyRemoteToLocalApp({ showConflictToast: true });
    }

    return { changedCount, maxTs: maxSeenTs };
  } catch (err) {
    console.warn('Error en descarga incremental Firestore:', err);
    return { changedCount, maxTs: maxSeenTs, error: err };
  } finally {
    isDeltaPulling = false;
  }
}

async function onInitialDeltaSyncReady(user, metaData, remoteRev, localRev) {
  const uid = user.uid;
  ensurePersistentSyncQueuesLoaded(uid);
  const localDb = getLocalDbSnapshot();
  if (localDb) reconcileLocalDeletesAgainstSeed(localDb);

  localStorage.setItem(FIREBASE_UID_KEY, uid);
  localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');

  if (!metaData) {
    if (typeof window.autoEnqueueUnsyncedLocalMedia === 'function') {
      await window.autoEnqueueUnsyncedLocalMedia();
    }
    await pushLocalDbToFirestore(false);
    return;
  }

  const localHasUnsynced = localRev > remoteRev || hasPendingLocalWork(localDb);

  // Requisito 4: si hay cambios/borrados locales pendientes al abrir o reconectar,
  // primero traemos los deltas en memoria, resolvemos conflictos por updatedAt, SUBIMOS local y recién después reflejamos en UI.
  if (localHasUnsynced) {
    if (remoteRev > 0) {
      await pullIncrementalDeltas(uid, getLastDeltaSync(uid), {
        targetRev: remoteRev,
        applyUi: false
      });
      reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
    }
    if (typeof window.autoEnqueueUnsyncedLocalMedia === 'function') {
      await window.autoEnqueueUnsyncedLocalMedia();
    }
    const pushedOk = await pushLocalDbToFirestore(false);
    if (pushedOk && remoteRev > localRev) {
      await applyRemoteToLocalApp({ showConflictToast: false });
    }
    return;
  }

  if (remoteRev > localRev) {
    if (typeof window.clearStaleLocalDirtyFlag === 'function') {
      window.clearStaleLocalDirtyFlag(remoteRev);
    }
    await pullIncrementalDeltas(uid, getLastDeltaSync(uid), {
      targetRev: remoteRev,
      applyUi: true
    });
    return;
  }

  // remoteRev === localRev: sin lecturas de colecciones
  lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, remoteRev);
  const hasRealUnsyncedMedia = typeof window.hasRealUnsyncedMediaForFirebase === 'function'
    ? window.hasRealUnsyncedMediaForFirebase()
    : false;

  if (hasRealUnsyncedMedia) {
    await pushLocalDbToFirestore(false);
    return;
  }

  if (typeof window.clearStaleLocalDirtyFlag === 'function') {
    window.clearStaleLocalDirtyFlag(remoteRev);
  }
  if (typeof window.onFirebaseSyncComplete === 'function') {
    window.onFirebaseSyncComplete(remoteRev);
  }
  notifyAppUi();
}

async function onInitialSnapshotsComplete(options = {}) {
  if (hasReconciledSession || !currentUser || !currentUser.emailVerified) return;
  hasReconciledSession = true;

  const forceFull = Boolean(options && options.forceFull);
  const uid = currentUser.uid;
  ensurePersistentSyncQueuesLoaded(uid);
  const localDb = getLocalDbSnapshot();
  if (localDb) reconcileLocalDeletesAgainstSeed(localDb);

  const localHasData = hasAnyRecordsInDb(localDb);
  const remoteHasData = hasAnyRecordsInRemote();
  const prevFbUid = localStorage.getItem(FIREBASE_UID_KEY) || '';
  const alreadyBootstrapped = prevFbUid === uid && localStorage.getItem(FIREBASE_BOOTSTRAP_KEY) === '1';

  const remoteRev = Number(remoteDocs.meta && remoteDocs.meta.rev) || 0;
  const localRev = Number(localDb && localDb._sync && localDb._sync.rev) || 0;
  const localHasUnsynced = localRev > remoteRev || hasPendingLocalWork(localDb);

  lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, remoteRev);

  const finishFullSession = (ok = true) => {
    const maxTs = computeMaxSyncedTimestampFromRemoteOrDb(getLocalDbSnapshot());
    setLastDeltaSync(uid, maxTs > 0 ? maxTs : Date.now());
    detachCollectionListenersOnly();
    if (pendingFullCompleteCallback) {
      const cb = pendingFullCompleteCallback;
      pendingFullCompleteCallback = null;
      try { cb(ok); } catch (e) {}
    }
  };

  if (forceFull && remoteHasData) {
    if (localHasUnsynced) {
      reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
      const pushedOk = await pushLocalDbToFirestore(false);
      await applyRemoteToLocalApp({ showConflictToast: false });
      localStorage.setItem(FIREBASE_UID_KEY, uid);
      localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
      finishFullSession(pushedOk);
      return;
    }
    if (typeof window.clearStaleLocalDirtyFlag === 'function') {
      window.clearStaleLocalDirtyFlag(remoteRev);
    }
    await applyRemoteToLocalApp({ showConflictToast: true });
    localStorage.setItem(FIREBASE_UID_KEY, uid);
    localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
    finishFullSession(true);
    return;
  }

  // 1. Migración inicial si la nube está vacía y el cliente tiene datos locales
  if (!remoteHasData && localHasData) {
    if (typeof window.autoEnqueueUnsyncedLocalMedia === 'function') {
      await window.autoEnqueueUnsyncedLocalMedia();
    }
    const pushedOk = await pushLocalDbToFirestore(false);
    localStorage.setItem(FIREBASE_UID_KEY, uid);
    localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
    if (pushedOk && typeof window.showToast === 'function') {
      window.showToast('☁️ ¡Tus datos y fotos se migraron a Firebase en tiempo real!');
    }
    finishFullSession(pushedOk);
    return;
  }

  // 2. La nube tiene datos y el dispositivo local no tiene nada
  if (remoteHasData && !localHasData && !hasPendingDeletes()) {
    if (typeof window.clearStaleLocalDirtyFlag === 'function') {
      window.clearStaleLocalDirtyFlag(remoteRev);
    }
    await applyRemoteToLocalApp({ showConflictToast: false });
    localStorage.setItem(FIREBASE_UID_KEY, uid);
    localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
    finishFullSession(true);
    return;
  }

  // 3. Ambos tienen datos o hay borrados locales pendientes
  if (remoteHasData && (localHasData || hasPendingDeletes())) {
    if (localHasUnsynced) {
      // Subir cambios/borrados locales ANTES de pisar la pantalla con el snapshot remoto
      reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
      if (typeof window.autoEnqueueUnsyncedLocalMedia === 'function') {
        await window.autoEnqueueUnsyncedLocalMedia();
      }
      const pushedOk = await pushLocalDbToFirestore(false);
      await applyRemoteToLocalApp({ showConflictToast: false });
      localStorage.setItem(FIREBASE_UID_KEY, uid);
      localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
      if (pushedOk && !alreadyBootstrapped && typeof window.showToast === 'function') {
        window.showToast('☁️ Datos combinados y sincronizados con Firebase ✓');
      }
      finishFullSession(pushedOk);
      return;
    }

    if (remoteRev >= localRev) {
      const hasRealUnsyncedMedia = typeof window.hasRealUnsyncedMediaForFirebase === 'function'
        ? window.hasRealUnsyncedMediaForFirebase()
        : false;

      if (hasRealUnsyncedMedia) {
        const pushedOk = await pushLocalDbToFirestore(false);
        localStorage.setItem(FIREBASE_UID_KEY, uid);
        localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
        finishFullSession(pushedOk);
        return;
      }

      if (typeof window.clearStaleLocalDirtyFlag === 'function') {
        window.clearStaleLocalDirtyFlag(remoteRev);
      }
      await applyRemoteToLocalApp({ showConflictToast: true });
      localStorage.setItem(FIREBASE_UID_KEY, uid);
      localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
      finishFullSession(true);
      return;
    }
  }

  // 4. Ambos vacíos
  localStorage.setItem(FIREBASE_UID_KEY, uid);
  localStorage.setItem(FIREBASE_BOOTSTRAP_KEY, '1');
  if (typeof window.clearStaleLocalDirtyFlag === 'function') {
    window.clearStaleLocalDirtyFlag(0);
  }
  if (typeof window.onFirebaseSyncComplete === 'function') {
    window.onFirebaseSyncComplete(0);
  }
  notifyAppUi();
  finishFullSession(true);
}

function buildRemoteTrashedTargetSet() {
  const trashedTargets = new Map();
  const typeToCol = {
    CLIENT: 'clients',
    PRODUCT: 'inv',
    TASK: 'tasks',
    MOVEMENT: 'movs',
    ORDER: 'orders',
    INVOICE: 'invoices'
  };
  remoteDocs.trash.forEach((tr) => {
    const col = typeToCol[String(tr && tr.type || '').toUpperCase()];
    if (!col || !tr.data || typeof tr.data !== 'object') return;
    const id = getLocalItemDocId(col, tr.data);
    if (!id) return;
    const prevTs = trashedTargets.get(`${col}::${id}`) || 0;
    const delTs = Number(tr.deletedAt) || 0;
    if (delTs >= prevTs) trashedTargets.set(`${col}::${id}`, delTs);
  });
  return trashedTargets;
}

function reconcileLocalAndRemoteCollections(localDb, options = {}) {
  if (!localDb || typeof localDb !== 'object') return { remoteWonConflicts: [], localWonConflicts: [] };
  ensurePersistentSyncQueuesLoaded();

  const showConflictToast = Boolean(options && options.showConflictToast);
  const myDevice = getMyDeviceId();
  const remoteDevice = String(remoteDocs.meta && remoteDocs.meta.deviceId || '').trim();
  const fromAnotherDevice = Boolean(remoteDevice && remoteDevice !== myDevice);
  const trashedTargets = buildRemoteTrashedTargetSet();
  const remoteWonConflicts = [];
  const localWonConflicts = [];

  for (const col of COLLECTION_NAMES) {
    const localArr = Array.isArray(localDb[col]) ? localDb[col] : [];
    const byId = new Map();
    const localProcessedIds = new Set();

    for (const localItem of localArr) {
      const docId = getLocalItemDocId(col, localItem);
      if (!docId) continue;
      localProcessedIds.add(docId);

      // Si está en pendingDeletes, respetar el borrado local salvo edición remota posterior
      const pendingDelTs = pendingDeletes[col].get(docId) || 0;
      const remoteDoc = remoteDocs[col].get(docId);
      const localTs = getRecordTs(col, localItem);
      const remoteTs = getRecordTs(col, remoteDoc);
      const docKey = `${col}::${docId}`;
      const wasEditedLocally = pendingChangedDocs.has(docKey);

      if (pendingDelTs > 0) {
        if (remoteDoc && remoteTs > pendingDelTs) {
          pendingDeletes[col].delete(docId);
          byId.set(docId, stripTsFieldsForComparison(remoteDoc));
          remoteWonConflicts.push(getHumanRecordLabel(col, remoteDoc));
        }
        continue;
      }

      if (!remoteDoc) {
        const trashedAt = trashedTargets.get(docKey) || 0;
        if (trashedAt > 0 && trashedAt >= localTs) {
          continue;
        }
        byId.set(docId, localItem);
        continue;
      }

      // Ambos dispositivos tienen versión de este mismo docId -> gana el updatedAt más reciente
      if (remoteTs > localTs) {
        byId.set(docId, stripTsFieldsForComparison(remoteDoc));
        if (wasEditedLocally && localTs > 0) {
          remoteWonConflicts.push(getHumanRecordLabel(col, remoteDoc));
        } else if (fromAnotherDevice && !wasEditedLocally && localTs > 0) {
          remoteWonConflicts.push(getHumanRecordLabel(col, remoteDoc));
        }
        pendingChangedDocs.delete(docKey);
      } else if (localTs > remoteTs) {
        byId.set(docId, localItem);
        if (wasEditedLocally && remoteTs > 0 && fromAnotherDevice) {
          localWonConflicts.push(getHumanRecordLabel(col, localItem));
        }
      } else {
        // Mismo timestamp exacto: usar local si tenía cambio pendiente, si no remoto
        byId.set(docId, wasEditedLocally ? localItem : stripTsFieldsForComparison(remoteDoc));
      }
    }

    // Agregar documentos remotos que no estaban en local (salvo los que este dispositivo borró offline)
    remoteDocs[col].forEach((remoteDoc, docId) => {
      if (localProcessedIds.has(docId)) return;
      const pendingDelTs = pendingDeletes[col].get(docId) || 0;
      const remoteTs = getRecordTs(col, remoteDoc);
      if (pendingDelTs > 0) {
        if (remoteTs > pendingDelTs) {
          pendingDeletes[col].delete(docId);
          byId.set(docId, stripTsFieldsForComparison(remoteDoc));
          remoteWonConflicts.push(getHumanRecordLabel(col, remoteDoc));
        }
        return;
      }
      byId.set(docId, stripTsFieldsForComparison(remoteDoc));
    });

    localDb[col] = sortCollectionDocsForApp(col, Array.from(byId.values()));
  }

  savePendingDeletesToStorage();
  savePendingChangedDocsToStorage();

  if (showConflictToast && typeof window.showToast === 'function') {
    if (remoteWonConflicts.length === 1) {
      window.showToast(`📲 Actualizado desde otro dispositivo: ${remoteWonConflicts[0]}`);
    } else if (remoteWonConflicts.length > 1) {
      const sample = remoteWonConflicts.slice(0, 2).join(', ');
      window.showToast(`📲 ${remoteWonConflicts.length} registros actualizados desde otro dispositivo (${sample})`);
    } else if (localWonConflicts.length > 0) {
      window.showToast(`📲 Conflicto resuelto: se mantuvo tu edición más reciente (${localWonConflicts[0]})`);
    }
  }

  return { remoteWonConflicts, localWonConflicts };
}

function mergeLocalAndRemoteIntoLocalDb(localDb, options = {}) {
  return reconcileLocalAndRemoteCollections(localDb, {
    showConflictToast: options.showConflictToast !== false
  });
}

async function applyRemoteToLocalApp(options = {}) {
  const localDb = getLocalDbSnapshot();
  let mergedRemote;
  if (localDb && typeof localDb === 'object') {
    mergedRemote = {
      ...localDb,
      clients: Array.isArray(localDb.clients) ? [...localDb.clients] : [],
      movs: Array.isArray(localDb.movs) ? [...localDb.movs] : [],
      inv: Array.isArray(localDb.inv) ? [...localDb.inv] : [],
      orders: Array.isArray(localDb.orders) ? [...localDb.orders] : [],
      tasks: Array.isArray(localDb.tasks) ? [...localDb.tasks] : [],
      invoices: Array.isArray(localDb.invoices) ? [...localDb.invoices] : [],
      accounts: Array.isArray(localDb.accounts) ? [...localDb.accounts] : [],
      expenses: Array.isArray(localDb.expenses) ? [...localDb.expenses] : [],
      trash: Array.isArray(localDb.trash) ? [...localDb.trash] : []
    };
    reconcileLocalAndRemoteCollections(mergedRemote, {
      showConflictToast: options.showConflictToast !== false
    });
    const meta = remoteDocs.meta || {};
    mergedRemote._sync = {
      rev: Math.max(Number(localDb?._sync?.rev) || 0, Number(meta.rev) || 0),
      deviceId: meta.deviceId || localDb?._sync?.deviceId || '',
      updatedAt: meta.updatedAtIso || localDb?._sync?.updatedAt || ''
    };
    mergedRemote._media = {
      version: 1,
      shards: [],
      items: sanitizeMediaItemsMap({
        ...(localDb?._media?.items || {}),
        ...(meta.mediaItems || {})
      })
    };
  } else {
    mergedRemote = buildRemoteDbObject();
  }

  const remoteRev = Number(remoteDocs.meta?.rev) || Number(mergedRemote?._sync?.rev) || 0;
  if (remoteRev > 0) {
    lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, remoteRev);
  }
  if (typeof window.applyRemoteDbFromFirebase === 'function') {
    await window.applyRemoteDbFromFirebase(mergedRemote);
  }
  if (!hasPendingDeletes() && pendingChangedDocs.size === 0) {
    snapshotKnownIdsFromDb(mergedRemote);
  }
  notifyAppUi();
}

function attachRealtimeListeners(user, options = {}) {
  clearSubscriptions();
  if (isLocalOnlyMode() || !firestoreDb || !user || !user.uid || !user.emailVerified) {
    if (options && typeof options.onComplete === 'function') {
      try { options.onComplete(false); } catch (e) {}
    }
    notifyAppUi();
    return;
  }

  const forceFull = Boolean(options && options.forceFull);
  if (options && typeof options.onComplete === 'function') {
    pendingFullCompleteCallback = options.onComplete;
  }

  const uid = user.uid;
  ensurePersistentSyncQueuesLoaded(uid);
  const localDb = getLocalDbSnapshot();
  if (localDb) reconcileLocalDeletesAgainstSeed(localDb);

  const localHasData = hasAnyRecordsInDb(localDb);
  const lastDeltaSync = getLastDeltaSync(uid);
  const useDeltaMode = !forceFull && (localHasData || hasPendingDeletes()) && lastDeltaSync > 0;

  syncListenMode = useDeltaMode ? 'delta' : 'full';
  if (useDeltaMode && localDb) {
    seedRemoteMirrorFromLocalDb(localDb, uid);
  }

  // 1. Escuchar meta/syncState en tiempo real: coordina cambios entre dispositivos con mínimo consumo de lecturas
  const metaPath = `users/${uid}/meta/syncState`;
  const metaUnsub = onSnapshot(
    doc(firestoreDb, 'users', uid, 'meta', 'syncState'),
    (snap) => {
      const metaData = snap.exists() ? snap.data() : null;
      remoteDocs.meta = metaData;

      if (syncListenMode === 'delta' && !hasReconciledSession) {
        hasReconciledSession = true;
        initialLoaded.meta = true;
        for (const col of COLLECTION_NAMES) initialLoaded[col] = true;
        const remoteRev = Number(metaData && metaData.rev) || 0;
        const localRev = Number(getLocalDbSnapshot()?._sync?.rev) || 0;
        onInitialDeltaSyncReady(user, metaData, remoteRev, localRev);
        return;
      }

      const wasReady = allInitialSnapshotsReady();
      initialLoaded.meta = true;

      if (!wasReady && allInitialSnapshotsReady()) {
        onInitialSnapshotsComplete({ forceFull });
        return;
      }

      if (!hasReconciledSession || suppressSnapshotApply || isPushingBatch || snap.metadata.hasPendingWrites || !metaData) {
        return;
      }

      const remoteRev = Number(metaData.rev) || 0;
      const remoteDevice = String(metaData.deviceId || '').trim();
      const myDevice = getMyDeviceId();
      const localRev = Number(getLocalDbSnapshot()?._sync?.rev) || 0;
      const isFromAnotherDevice = (remoteDevice && remoteDevice !== myDevice) || (!remoteDevice && remoteRev > localRev);

      // Solo consultamos deltas / redibujamos la UI cuando cambie meta/syncState.rev originado por OTRO deviceId
      if (remoteRev > 0 && isFromAnotherDevice && remoteRev > lastAppliedRemoteRev) {
        scheduleDebouncedRemoteApply(remoteRev, 350);
      }
    },
    (error) => {
      const classified = classifyFirestoreError(error);
      handleFirestoreError(error, OperationType.GET, metaPath, { rethrow: classified.kind !== 'offline' });
    }
  );
  metaUnsubscriber = metaUnsub;
  unsubscribers.push(metaUnsub);

  if (useDeltaMode) {
    return;
  }

  // 2. Descarga completa inicial ÚNICAMENTE cuando localDb está vacío, falta lastDeltaSync o se pidió re-descarga manual
  for (const colName of COLLECTION_NAMES) {
    const colPath = `users/${uid}/${colName}`;
    const q = query(collection(firestoreDb, 'users', uid, colName), where('ownerId', '==', uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const map = remoteDocs[colName];
        map.clear();
        snapshot.forEach(d => {
          map.set(d.id, d.data());
        });
        const wasReady = allInitialSnapshotsReady();
        initialLoaded[colName] = true;
        if (!wasReady && allInitialSnapshotsReady()) {
          onInitialSnapshotsComplete({ forceFull });
        }
      },
      (error) => {
        const classified = classifyFirestoreError(error);
        handleFirestoreError(error, OperationType.LIST, colPath, { rethrow: classified.kind !== 'offline' });
      }
    );
    collectionUnsubscribers.push(unsub);
    unsubscribers.push(unsub);
  }
}

async function commitOperationsInBatches(ops) {
  const result = { succeededOps: [], skippedOps: [], metaFailed: false, globalError: null };
  if (!ops.length) return result;

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const slice = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(firestoreDb);
    for (const op of slice) {
      if (op.type === 'set') {
        if (op.merge) {
          batch.set(op.ref, op.data, { merge: true });
        } else {
          batch.set(op.ref, op.data);
        }
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }

    try {
      await batch.commit();
      result.succeededOps.push(...slice);
    } catch (batchErr) {
      const batchMsg = batchErr instanceof Error ? batchErr.message : String(batchErr || '');
      console.warn('Lote Firestore falló; aislando operaciones individualmente:', batchMsg);

      for (const op of slice) {
        try {
          if (op.type === 'set') {
            if (op.merge) {
              await setDoc(op.ref, op.data, { merge: true });
            } else {
              await setDoc(op.ref, op.data);
            }
          } else if (op.type === 'update') {
            await updateDoc(op.ref, op.data);
          } else if (op.type === 'delete') {
            await deleteDoc(op.ref);
          }
          result.succeededOps.push(op);
        } catch (singleErr) {
          const singleMsg = singleErr instanceof Error ? singleErr.message : String(singleErr || '');
          if (op.createFallbackData && /not-found/i.test(singleMsg)) {
            try {
              await setDoc(op.ref, op.createFallbackData);
              result.succeededOps.push(op);
              continue;
            } catch (createErr) {
              const createMsg = createErr instanceof Error ? createErr.message : String(createErr || '');
              console.warn('Documento omitido por validación:', op.path, createMsg);
              result.skippedOps.push({ op, error: createErr, classified: classifyFirestoreError(createErr) });
              continue;
            }
          }

          const classified = classifyFirestoreError(singleErr);
          if (op.isMeta) {
            result.metaFailed = true;
            result.globalError = singleErr;
            console.warn('Error al actualizar meta/syncState:', op.path, singleMsg);
          } else if (classified.kind === 'quota' || classified.kind === 'network' || classified.kind === 'auth') {
            result.globalError = singleErr;
            result.skippedOps.push({ op, error: singleErr, classified });
            console.warn('Operación detenida por estado de red/auth/cuota:', op.path, singleMsg);
          } else {
            result.skippedOps.push({ op, error: singleErr, classified });
            console.warn('Documento omitido por validación:', op.path, singleMsg);
          }
        }
      }
    }
  }

  return result;
}

export async function pushLocalDbToFirestore(isAuto = true) {
  if (isLocalOnlyMode()) return false;
  if (!firestoreDb || !currentUser || !currentUser.emailVerified) {
    if (currentUser && !currentUser.emailVerified && typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'auth',
        code: 'email_verified',
        message: 'email_verified: Tu cuenta Google no tiene el correo verificado para sincronizar.',
        upgradeLink: ''
      });
    }
    notifyAppUi();
    return false;
  }

  const realOnline = await checkRealInternetConnection();
  if (!realOnline) {
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'offline',
        code: 'offline',
        message: 'Sin internet real · Guardado local seguro',
        upgradeLink: ''
      });
    }
    notifyAppUi();
    return false;
  }

  if (isPushingBatch) {
    queuedPushAfterFinish = true;
    return false;
  }

  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = null;
  }

  if (!isAuto) {
    resetRetryBackoff();
  }

  const localDb = getLocalDbSnapshot();
  if (!localDb) return false;

  const uid = currentUser.uid;
  ensurePersistentSyncQueuesLoaded(uid);
  reconcileLocalDeletesAgainstSeed(localDb);

  isPushingBatch = true;
  suppressSnapshotApply = true;
  if (typeof window.onFirebasePushStart === 'function') {
    window.onFirebasePushStart();
  }

  let success = false;

  try {
    const revBeforeSend = numNonNeg(localDb._sync && localDb._sync.rev, Date.now()) || Date.now();
    const wsOk = await ensureWorkspaceDoc(currentUser, revBeforeSend);
    if (!wsOk) {
      if (!isAuto && typeof window.showToast === 'function') {
        window.showToast('☁️ Sin conexión con Firestore. Guardado localmente; se reintentará solo.');
      }
      scheduleRetryPush({ kind: 'offline', code: 'unavailable', userMessage: 'Sin conexión con Firestore · Guardado local seguro' });
      return false;
    }

    // 1. Flush any dirty media documents first and track updated mediaItems map
    const currentMediaItems = sanitizeMediaItemsMap({
      ...(remoteDocs.meta && remoteDocs.meta.mediaItems ? remoteDocs.meta.mediaItems : {}),
      ...(localDb._media && localDb._media.items ? localDb._media.items : {})
    });

    if (typeof window.getDirtyMediaEntriesForFirebase === 'function') {
      const mediaEntries = window.getDirtyMediaEntriesForFirebase();
      for (const [mediaKey, op] of mediaEntries) {
        const mediaId = mediaKeyToDocId(mediaKey);
        const mediaPath = `users/${uid}/media/${mediaId}`;
        const mediaRef = doc(firestoreDb, 'users', uid, 'media', mediaId);

        if (op === 'DELETE') {
          const delRev = Date.now();
          try {
            await deleteDoc(mediaRef);
          } catch (error) {
            if (!String(error && error.message || '').includes('not-found')) {
              const mediaErrCls = classifyFirestoreError(error);
              if (mediaErrCls.kind === 'quota' || mediaErrCls.kind === 'network' || mediaErrCls.kind === 'auth') {
                handleFirestoreError(error, OperationType.DELETE, mediaPath);
              }
              console.warn('Documento omitido por validación:', mediaPath, error.message || error);
            }
          }
          currentMediaItems[mediaKey] = { r: delRev, d: 1 };
          if (typeof window.markMediaKeySyncedInFirebase === 'function') {
            window.markMediaKeySyncedInFirebase(mediaKey, delRev, true);
          }
        } else if (typeof window.buildCloudMediaItemPayload === 'function') {
          const payload = await window.buildCloudMediaItemPayload(mediaKey);
          if (!payload) {
            if (typeof window.markMediaKeySyncedInFirebase === 'function') {
              window.markMediaKeySyncedInFirebase(mediaKey, 0, false, true);
            }
            continue;
          }
          const docData = serializeMediaDoc(mediaKey, payload, uid);
          const approxBytes = JSON.stringify(docData).length;
          if (approxBytes > 900000) {
            if (typeof window.showToast === 'function') {
              window.showToast('⚠️ Un archivo adjunto supera ~900 KB y queda guardado solo localmente');
            }
            if (typeof window.markMediaKeySyncedInFirebase === 'function') {
              window.markMediaKeySyncedInFirebase(mediaKey, 0, false, true);
            }
            continue;
          }
          let existingMediaSnap = null;
          try {
            existingMediaSnap = await getDoc(mediaRef);
          } catch (error) {
            handleFirestoreError(error, OperationType.GET, mediaPath);
          }
          try {
            if (existingMediaSnap && existingMediaSnap.exists()) {
              const updateFields = { ...docData };
              delete updateFields.id;
              delete updateFields.ownerId;
              delete updateFields.fsCreatedAt;
              updateFields.fsUpdatedAt = serverTimestamp();
              await updateDoc(mediaRef, updateFields);
            } else {
              await setDoc(mediaRef, {
                ...docData,
                fsCreatedAt: serverTimestamp(),
                fsUpdatedAt: serverTimestamp()
              });
            }
          } catch (error) {
            const mediaErrCls = classifyFirestoreError(error);
            if (mediaErrCls.kind === 'quota' || mediaErrCls.kind === 'network' || mediaErrCls.kind === 'auth') {
              handleFirestoreError(error, OperationType.WRITE, mediaPath);
            }
            console.warn('Documento omitido por validación:', mediaPath, error.message || error);
            if (typeof window.markMediaKeySyncedInFirebase === 'function') {
              window.markMediaKeySyncedInFirebase(mediaKey, 0, false, true);
            }
            continue;
          }
          const mediaRev = Number(docData.updatedAt) || Date.now();
          currentMediaItems[mediaKey] = { r: mediaRev };
          if (typeof window.markMediaKeySyncedInFirebase === 'function') {
            window.markMediaKeySyncedInFirebase(mediaKey, mediaRev, false);
          }
        }
      }
    }

    if (localDb._media) {
      localDb._media.items = sanitizeMediaItemsMap(currentMediaItems);
    }

    const pushNowTs = Date.now();
    const lastKnownDeltaTs = getLastDeltaSync(uid);

    // 2. Differential batch ops across all 7 collections
    const batchOps = [];
    for (const colName of COLLECTION_NAMES) {
      const localArr = Array.isArray(localDb[colName]) ? localDb[colName] : [];
      const localById = new Map();
      const rawItemById = new Map();
      for (const item of localArr) {
        const docId = getLocalItemDocId(colName, item);
        if (!docId) continue;
        const serialized = serializeEntity(colName, item, uid, docId);
        if (serialized) {
          localById.set(docId, serialized);
          rawItemById.set(docId, item);
        }
      }

      const remoteMap = remoteDocs[colName];

      // Creates & Updates (con comparación updatedAt para nunca pisar un remoto más reciente)
      for (const [docId, serialized] of localById.entries()) {
        const existingRemote = remoteMap.get(docId);
        const docPath = `users/${uid}/${colName}/${docId}`;
        const ref = doc(firestoreDb, 'users', uid, colName, docId);

        if (!existingRemote) {
          if (colName === 'trash') {
            if ((Number(serialized.deletedAt) || 0) <= lastKnownDeltaTs) {
              serialized.deletedAt = Math.max(Number(serialized.deletedAt) || 0, pushNowTs);
              const rawIt = rawItemById.get(docId);
              if (rawIt) rawIt.deletedAt = serialized.deletedAt;
            }
          } else if ((Number(serialized.updatedAt) || 0) <= lastKnownDeltaTs) {
            serialized.updatedAt = Math.max(Number(serialized.updatedAt) || 0, pushNowTs);
            const rawIt = rawItemById.get(docId);
            if (rawIt) rawIt.updatedAt = serialized.updatedAt;
          }
          batchOps.push({
            type: 'set',
            merge: false,
            path: docPath,
            ref,
            data: {
              ...serialized,
              fsCreatedAt: serverTimestamp(),
              fsUpdatedAt: serverTimestamp()
            },
            colName,
            docId,
            serialized
          });
        } else if (colName !== 'trash') {
          const remoteTs = Number(existingRemote.updatedAt) || Number(existingRemote.createdAt) || 0;
          const localTs = Number(serialized.updatedAt) || Number(serialized.createdAt) || 0;
          if (remoteTs > localTs && pendingChangedDocs.has(`${colName}::${docId}`)) {
            // El registro remoto es más reciente -> no lo pisamos
            continue;
          }

          // Preservar createdAt inmutable del documento remoto si existe para no violar affectedKeys()
          if (
            colName !== 'inv' &&
            existingRemote.createdAt !== undefined &&
            Number.isFinite(Number(existingRemote.createdAt)) &&
            Number(existingRemote.createdAt) >= 0
          ) {
            serialized.createdAt = Number(existingRemote.createdAt);
          }

          const cleanRemote = stripTsFieldsForComparison(existingRemote);
          if (!stableEqual(serialized, cleanRemote) || pendingChangedDocs.has(`${colName}::${docId}`)) {
            const minNextTs = Math.max(remoteTs, lastKnownDeltaTs);
            if ((Number(serialized.updatedAt) || 0) <= minNextTs) {
              serialized.updatedAt = Math.max(pushNowTs, minNextTs + 1);
              const rawIt = rawItemById.get(docId);
              if (rawIt) rawIt.updatedAt = serialized.updatedAt;
            }
            const hasRealFsCreatedAt = Boolean(
              existingRemote.fsCreatedAt &&
              typeof existingRemote.fsCreatedAt === 'object' &&
              (typeof existingRemote.fsCreatedAt.toMillis === 'function' || typeof existingRemote.fsCreatedAt.seconds === 'number')
            );
            const mergeData = {
              ...serialized,
              fsUpdatedAt: serverTimestamp()
            };
            if (hasRealFsCreatedAt) {
              mergeData.fsCreatedAt = existingRemote.fsCreatedAt;
            }
            if (colName === 'inv' && typeof existingRemote.photoUrl === 'string' && existingRemote.photoUrl !== '' && !('photoUrl' in mergeData)) {
              mergeData.photoUrl = '';
            }
            if (colName === 'inv' && Array.isArray(existingRemote.aliases) && !('aliases' in mergeData)) {
              mergeData.aliases = [];
            }
            batchOps.push({
              type: 'set',
              merge: true,
              path: docPath,
              ref,
              data: mergeData,
              createFallbackData: {
                ...serialized,
                fsCreatedAt: serverTimestamp(),
                fsUpdatedAt: serverTimestamp()
              },
              colName,
              docId,
              serialized
            });
          }
        }
      }

      // Deletes: unir los detectados en remoteMap + los persistidos en pendingDeletes (incluso si la app se cerró offline)
      const deleteCandidates = new Set([
        ...remoteMap.keys(),
        ...pendingDeletes[colName].keys()
      ]);
      for (const docId of deleteCandidates) {
        const isQueuedPendingDelete = pendingDeletes[colName].has(docId);
        if (!localById.has(docId) && (isQueuedPendingDelete || lastSyncedIds[colName].has(docId))) {
          const docPath = `users/${uid}/${colName}/${docId}`;
          batchOps.push({
            type: 'delete',
            path: docPath,
            ref: doc(firestoreDb, 'users', uid, colName, docId),
            colName,
            docId
          });
        }
      }
    }

    const hasRemoteAdditionsToPull = COLLECTION_NAMES.some(colName => {
      const localArr = Array.isArray(localDb[colName]) ? localDb[colName] : [];
      const localIds = new Set(localArr.map(it => getLocalItemDocId(colName, it)).filter(Boolean));
      for (const remoteId of remoteDocs[colName].keys()) {
        if (!localIds.has(remoteId) && !lastSyncedIds[colName].has(remoteId) && !pendingDeletes[colName].has(remoteId)) {
          return true;
        }
      }
      return false;
    });

    // 3. Update meta/syncState when changes occurred or meta doesn't exist yet
    if (batchOps.length > 0 || !remoteDocs.meta) {
      const deviceId = typeof window.getDeviceId === 'function' ? window.getDeviceId() : 'WEB';
      const metaPayload = {
        id: 'syncState',
        rev: revBeforeSend,
        deviceId: strClamp(deviceId, 128),
        updatedAtIso: strClamp(new Date().toISOString(), 64),
        mediaItems: sanitizeMediaItemsMap(currentMediaItems),
        ownerId: toSafeDocId(uid, 'USR')
      };
      const metaPath = `users/${uid}/meta/syncState`;
      const metaRef = doc(firestoreDb, 'users', uid, 'meta', 'syncState');
      if (remoteDocs.meta) {
        const metaUpdate = { ...metaPayload };
        delete metaUpdate.id;
        delete metaUpdate.ownerId;
        delete metaUpdate.fsCreatedAt;
        metaUpdate.fsUpdatedAt = serverTimestamp();
        batchOps.push({
          type: 'update',
          isMeta: true,
          path: metaPath,
          ref: metaRef,
          data: metaUpdate,
          createFallbackData: {
            ...metaPayload,
            fsCreatedAt: serverTimestamp(),
            fsUpdatedAt: serverTimestamp()
          }
        });
      } else {
        batchOps.push({
          type: 'set',
          merge: false,
          isMeta: true,
          path: metaPath,
          ref: metaRef,
          data: {
            ...metaPayload,
            fsCreatedAt: serverTimestamp(),
            fsUpdatedAt: serverTimestamp()
          }
        });
      }

      const batchResult = await commitOperationsInBatches(batchOps);

      // Solo limpiamos pendingDeletes y actualizamos lastSyncedIds para operaciones CONFIRMADAS por Firestore
      for (const op of batchResult.succeededOps) {
        if (op.colName && op.docId) {
          if (op.type === 'delete') {
            remoteDocs[op.colName].delete(op.docId);
            pendingDeletes[op.colName].delete(op.docId);
            lastSyncedIds[op.colName].delete(op.docId);
            pendingChangedDocs.delete(`${op.colName}::${op.docId}`);
          } else if (op.serialized) {
            const prevRemote = remoteDocs[op.colName].get(op.docId);
            remoteDocs[op.colName].set(op.docId, {
              ...op.serialized,
              fsCreatedAt: (prevRemote && prevRemote.fsCreatedAt) ? prevRemote.fsCreatedAt : new Date(),
              fsUpdatedAt: new Date()
            });
            pendingDeletes[op.colName].delete(op.docId);
            lastSyncedIds[op.colName].add(op.docId);
            pendingChangedDocs.delete(`${op.colName}::${op.docId}`);
          }
        }
      }
      savePendingDeletesToStorage(uid);
      saveLastSyncedIdsToStorage(uid);
      savePendingChangedDocsToStorage(uid);

      if (batchResult.globalError) {
        handleFirestoreError(batchResult.globalError, OperationType.WRITE, 'batch');
      }

      remoteDocs.meta = { ...metaPayload };

      if (batchResult.skippedOps.length > 0 && typeof window.showToast === 'function') {
        window.showToast(`⚠️ ${batchResult.skippedOps.length} registro(s) omitido(s) por validación; el resto sincronizó ✓`);
      }
    }

    if (!hasPendingDeletes()) {
      snapshotKnownIdsFromDb(localDb);
    }

    if (hasRemoteAdditionsToPull) {
      await applyRemoteToLocalApp({ showConflictToast: true });
    }

    resetRetryBackoff();
    lastAppliedRemoteRev = Math.max(lastAppliedRemoteRev, revBeforeSend);
    const maxSyncedTs = computeMaxSyncedTimestampFromRemoteOrDb(localDb);
    if (maxSyncedTs > 0) {
      setLastDeltaSync(uid, maxSyncedTs);
    }
    if (typeof window.onFirebaseSyncComplete === 'function') {
      window.onFirebaseSyncComplete(revBeforeSend);
    }
    success = true;
  } catch (err) {
    console.warn('Firebase push paused/failed:', err);
    const classified = classifyFirestoreError(err);
    const isImmediateStop = ['quota', 'permission', 'auth'].includes(classified.kind);
    const isSchemaPermanent = classified.kind === 'schema';

    if (isImmediateStop || (isSchemaPermanent && permanentErrorRetryCount >= MAX_PERMANENT_ERROR_RETRIES)) {
      if (retryPushTimer) {
        clearTimeout(retryPushTimer);
        retryPushTimer = null;
      }
      if (typeof window.onFirebasePushPaused === 'function') {
        window.onFirebasePushPaused({
          kind: classified.kind,
          code: classified.code,
          message: classified.userMessage,
          retriesExhausted: true
        });
      }
      if (!isAuto && typeof window.showToast === 'function') {
        window.showToast(`❌ Sincronización detenida (${classified.code}). Revisá Nube & IA.`);
      }
    } else {
      if (typeof window.onFirebasePushError === 'function') {
        window.onFirebasePushError(err);
      }
      if (!isAuto && typeof window.showToast === 'function') {
        window.showToast(
          classified.kind === 'offline'
            ? '☁️ Sin conexión con Firestore. Guardado localmente; se reintentará solo.'
            : '⚠️ Error al sincronizar con Firebase. Reintentando automáticamente...'
        );
      }
      scheduleRetryPush(classified);
    }
  } finally {
    isPushingBatch = false;
    suppressSnapshotApply = false;
    notifyAppUi();
    if (queuedPushAfterFinish) {
      queuedPushAfterFinish = false;
      setTimeout(() => { pushLocalDbToFirestore(true); }, 100);
    }
  }

  return success;
}

function scheduleRetryPush(classified = null) {
  if (isLocalOnlyMode()) return;
  if (!currentUser || !currentUser.emailVerified) return;

  // Detención inmediata sin reintentos en bucle ante resource-exhausted o permission-denied (o auth)
  const isImmediateStop = classified && (
    classified.kind === 'quota' ||
    classified.kind === 'permission' ||
    classified.kind === 'auth' ||
    classified.code === 'resource-exhausted' ||
    classified.code === 'permission-denied'
  );
  if (isImmediateStop) {
    if (retryPushTimer) {
      clearTimeout(retryPushTimer);
      retryPushTimer = null;
    }
    if (pushDebounceTimer) {
      clearTimeout(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    if (typeof window.onFirebasePushPaused === 'function') {
      window.onFirebasePushPaused({
        kind: classified.kind,
        code: classified.code,
        message: classified.userMessage,
        retriesExhausted: true
      });
    }
    return;
  }

  if (retryPushTimer) return;

  const isSchemaPermanent = classified && classified.kind === 'schema';
  if (isSchemaPermanent) {
    if (permanentErrorRetryCount >= MAX_PERMANENT_ERROR_RETRIES) {
      if (typeof window.onFirebasePushPaused === 'function') {
        window.onFirebasePushPaused({
          kind: classified.kind,
          code: classified.code,
          message: classified.userMessage,
          retriesExhausted: true
        });
      }
      return;
    }
    permanentErrorRetryCount += 1;
  }

  const delay = retryDelayMs;
  retryDelayMs = Math.min(60000, Math.round(retryDelayMs * 1.5));
  retryPushTimer = setTimeout(async () => {
    retryPushTimer = null;
    const realOnline = await checkRealInternetConnection();
    if (!realOnline) {
      notifyAppUi();
      return;
    }
    pushLocalDbToFirestore(true);
  }, delay);
}

export function schedulePush(delayMs = 350) {
  if (isLocalOnlyMode()) return false;
  if (!currentUser || !currentUser.emailVerified) {
    notifyAppUi();
    return false;
  }
  if (pushDebounceTimer) clearTimeout(pushDebounceTimer);
  pushDebounceTimer = setTimeout(() => {
    pushDebounceTimer = null;
    pushLocalDbToFirestore(true);
  }, delayMs);
  return true;
}

export async function fetchMediaDocFromFirestore(mediaKey) {
  if (isLocalOnlyMode()) return null;
  if (!firestoreDb || !currentUser || !currentUser.emailVerified) return null;
  const uid = currentUser.uid;
  const mediaId = mediaKeyToDocId(mediaKey);
  const mediaPath = `users/${uid}/media/${mediaId}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'users', uid, 'media', mediaId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      t: d.kindType,
      codigo: d.kindType === 'INV' ? d.targetId : undefined,
      taskId: d.kindType === 'TSK' ? d.targetId : undefined,
      invoiceId: d.kindType === 'FAC' ? d.targetId : undefined,
      fullDataUrl: d.fullDataUrl || '',
      thumbDataUrl: d.thumbDataUrl || '',
      images: Array.isArray(d.images) ? d.images : [],
      fileName: d.fileName || '',
      fileType: d.fileType || '',
      fileSize: Number(d.fileSize) || 0,
      kind: d.fileKind || 'OTHER',
      dataUrl: d.dataUrl || '',
      previewText: d.previewText || '',
      previewTableHtml: d.previewTableHtml || '',
      updatedAt: Number(d.updatedAt) || Date.now()
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, mediaPath);
    return null;
  }
}

export async function signInWithGoogle() {
  if (isLocalOnlyMode()) {
    if (typeof window.showToast === 'function') {
      window.showToast('💾 Modo Solo PC activo · Cambiá LOCAL_ONLY_MODE a false para conectar Google');
    }
    return null;
  }
  await init();
  if (!auth) throw new Error('Firebase Auth no disponible');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    if (cred && cred.user) {
      if (cred.user.emailVerified) {
        offlineCachedProfile = null;
        saveLastConnectedProfile(cred.user);
      } else if (typeof window.showToast === 'function') {
        window.showToast('⚠️ Tu cuenta Google requiere correo verificado para sincronizar.');
      }
    }
    return cred.user;
  } catch (err) {
    const code = err && err.code ? String(err.code) : '';
    if (code === 'auth/unauthorized-domain') {
      const host = window.location.hostname || 'este dominio';
      const detail = `auth/domain: Agregá "${host}" a Dominios Autorizados en Firebase Auth.`;
      if (typeof window.onFirebaseRuntimeError === 'function') {
        window.onFirebaseRuntimeError({
          kind: 'auth',
          code: 'auth/domain',
          message: detail,
          upgradeLink: ''
        });
      }
      if (typeof window.showToast === 'function') {
        window.showToast(`⚠️ ${detail}`);
      }
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      const classified = classifyFirestoreError(err);
      if (typeof window.onFirebaseRuntimeError === 'function') {
        window.onFirebaseRuntimeError({
          kind: classified.kind,
          code: classified.code,
          message: classified.userMessage,
          upgradeLink: ''
        });
      }
      if (typeof window.showToast === 'function') {
        window.showToast('⚠️ No se pudo iniciar sesión con Google: ' + (err.message || code));
      }
    }
    throw err;
  }
}

export async function signOutGoogle() {
  clearLastConnectedProfile(true);
  offlineCachedProfile = null;
  clearSubscriptions();
  if (auth) {
    try { await signOut(auth); } catch (e) {}
  }
  currentUser = null;
  notifyAppUi();
}

export async function resumeSyncOnConnectivity(source = 'online') {
  if (isLocalOnlyMode()) return false;
  if (inFlightResumePromise) return inFlightResumePromise;
  const now = Date.now();
  if ((now - lastResumeRunAt) < 900 && !isPushingBatch) {
    // Cooldown breve para evitar ráfagas online + focus + visibilitychange en el mismo segundo
  }
  inFlightResumePromise = (async () => {
    lastResumeRunAt = Date.now();
    const realOnline = await checkRealInternetConnection(REAL_NET_CHECK_TIMEOUT_MS, true);
    if (!realOnline) {
      if (typeof window.onFirebaseRuntimeError === 'function') {
        window.onFirebaseRuntimeError({
          kind: 'offline',
          code: 'offline',
          message: 'Sin internet real · Guardado local seguro',
          upgradeLink: ''
        });
      }
      notifyAppUi();
      return false;
    }

    resetRetryBackoff();
    await tryHydrateCurrentUserFromAuth();
    if (!currentUser || !currentUser.emailVerified) {
      notifyAppUi();
      return false;
    }

    offlineCachedProfile = null;
    saveLastConnectedProfile(currentUser);
    ensurePersistentSyncQueuesLoaded(currentUser.uid);

    if (!workspaceReady) {
      try {
        const wsOk = await ensureWorkspaceDoc(currentUser, 0);
        if (wsOk) {
          attachRealtimeListeners(currentUser);
        }
      } catch (e) {}
    }

    const localDb = getLocalDbSnapshot();
    if (localDb) reconcileLocalDeletesAgainstSeed(localDb);

    // 1. Subir primero cambios y borrados locales pendientes ANTES de aplicar remotos
    if (hasPendingLocalWork(localDb)) {
      const pushed = await pushLocalDbToFirestore(true);
      if (!pushed) return false;
    }

    // 2. Verificar si hay novedades remotas más nuevas
    if (syncListenMode === 'delta') {
      try {
        const metaSnap = await getDoc(doc(firestoreDb, 'users', currentUser.uid, 'meta', 'syncState'));
        const metaData = metaSnap.exists() ? metaSnap.data() : null;
        remoteDocs.meta = metaData;
        const remoteRev = Number(metaData && metaData.rev) || 0;
        const curLocalRev = Number(getLocalDbSnapshot()?._sync?.rev) || 0;
        if (metaData && remoteRev > curLocalRev && remoteRev > lastAppliedRemoteRev) {
          await pullIncrementalDeltas(currentUser.uid, getLastDeltaSync(currentUser.uid), {
            targetRev: remoteRev,
            applyUi: true
          });
        }
      } catch (e) {}
    }
    notifyAppUi();
    return true;
  })().finally(() => {
    inFlightResumePromise = null;
  });

  return inFlightResumePromise;
}

export async function forceSyncNow() {
  if (isLocalOnlyMode()) return false;
  await init();
  const realOnline = await checkRealInternetConnection(REAL_NET_CHECK_TIMEOUT_MS, true);
  if (!realOnline) {
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'offline',
        code: 'offline',
        message: 'Sin internet real · Guardado local seguro',
        upgradeLink: ''
      });
    }
    notifyAppUi();
    return false;
  }
  resetRetryBackoff();
  await tryHydrateCurrentUserFromAuth();
  if (!currentUser || !currentUser.emailVerified) {
    return false;
  }
  if (!workspaceReady) {
    try {
      const wsOk = await ensureWorkspaceDoc(currentUser, 0);
      if (wsOk) {
        attachRealtimeListeners(currentUser);
      }
    } catch (e) {}
  }
  const uid = currentUser.uid;
  ensurePersistentSyncQueuesLoaded(uid);
  const localDb = getLocalDbSnapshot();
  if (localDb) reconcileLocalDeletesAgainstSeed(localDb);
  const localRev = Number(localDb && localDb._sync && localDb._sync.rev) || 0;

  if (syncListenMode === 'delta') {
    try {
      const metaSnap = await getDoc(doc(firestoreDb, 'users', uid, 'meta', 'syncState'));
      const metaData = metaSnap.exists() ? metaSnap.data() : null;
      remoteDocs.meta = metaData;
      const remoteRev = Number(metaData && metaData.rev) || 0;

      if (hasPendingLocalWork(localDb) || localRev > remoteRev) {
        if (metaData && remoteRev > 0) {
          await pullIncrementalDeltas(uid, getLastDeltaSync(uid), { targetRev: remoteRev, applyUi: false });
          reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
        }
        const pushed = await pushLocalDbToFirestore(false);
        if (pushed && remoteRev > localRev) {
          await applyRemoteToLocalApp({ showConflictToast: false });
        }
        return pushed;
      }

      if (metaData && remoteRev > localRev) {
        await pullIncrementalDeltas(uid, getLastDeltaSync(uid), { targetRev: remoteRev, applyUi: true });
        return true;
      }
      if (metaData && remoteRev === localRev) {
        if (typeof window.clearStaleLocalDirtyFlag === 'function') {
          window.clearStaleLocalDirtyFlag(remoteRev);
        }
        if (typeof window.onFirebaseSyncComplete === 'function') {
          window.onFirebaseSyncComplete(remoteRev);
        }
        notifyAppUi();
        return true;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}/meta/syncState`);
      return false;
    }
  }

  const remoteHasData = hasAnyRecordsInRemote();
  const remoteRev = Number(remoteDocs.meta && remoteDocs.meta.rev) || 0;

  if (hasPendingLocalWork(localDb) || localRev > remoteRev) {
    if (remoteHasData) reconcileLocalAndRemoteCollections(localDb, { showConflictToast: true });
    const pushed = await pushLocalDbToFirestore(false);
    if (pushed && remoteHasData) await applyRemoteToLocalApp({ showConflictToast: false });
    return pushed;
  }

  if (remoteHasData && remoteRev >= localRev) {
    if (typeof window.clearStaleLocalDirtyFlag === 'function') {
      window.clearStaleLocalDirtyFlag(remoteRev);
    }
    await applyRemoteToLocalApp({ showConflictToast: true });
    return true;
  }

  return await pushLocalDbToFirestore(false);
}

export async function redownloadAllFromCloud() {
  if (isLocalOnlyMode()) return false;
  await init();
  if (!currentUser || !currentUser.emailVerified) {
    return false;
  }
  const realOnline = await checkRealInternetConnection(REAL_NET_CHECK_TIMEOUT_MS, true);
  if (!realOnline) return false;
  const uid = currentUser.uid;
  clearLastDeltaSync(uid);
  if (!hasPendingLocalWork() && typeof window.clearStaleLocalDirtyFlag === 'function') {
    window.clearStaleLocalDirtyFlag(0);
  }
  return await new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      resolve(Boolean(ok));
    };
    setTimeout(() => done(false), 30000);
    attachRealtimeListeners(currentUser, {
      forceFull: true,
      onComplete: done
    });
  });
}

export function getPublicStatus() {
  if (isLocalOnlyMode()) {
    return {
      initialized: false,
      signedIn: false,
      offlineSessionOnly: false,
      localOnly: true,
      uid: '',
      email: '',
      displayName: '',
      projectId: '',
      databaseId: '',
      isPushing: false,
      reconciled: false,
      realOnline: true,
      pendingDeletesCount: 0,
      pendingChangesCount: 0
    };
  }
  const savedProfile = offlineCachedProfile || getLastConnectedProfile();
  const activeIdentity = (currentUser && currentUser.emailVerified)
    ? currentUser
    : savedProfile;
  const scopeUid = activeIdentity ? activeIdentity.uid : '';
  ensurePersistentSyncQueuesLoaded(scopeUid);
  return {
    initialized: Boolean(firestoreDb),
    signedIn: Boolean(activeIdentity && (activeIdentity === currentUser ? currentUser.emailVerified : activeIdentity.emailVerified !== false)),
    offlineSessionOnly: Boolean(!(currentUser && currentUser.emailVerified) && savedProfile),
    localOnly: false,
    uid: activeIdentity ? activeIdentity.uid : '',
    email: activeIdentity ? (activeIdentity.email || '') : '',
    displayName: activeIdentity ? (activeIdentity.displayName || '') : '',
    projectId: firebaseConfig ? firebaseConfig.projectId : '',
    databaseId: firebaseConfig ? firebaseConfig.firestoreDatabaseId : '',
    isPushing: isPushingBatch,
    reconciled: hasReconciledSession,
    realOnline: isReallyOnline(),
    pendingDeletesCount: getPendingDeletesCount(),
    pendingChangesCount: getPendingChangesCount()
  };
}

export function init() {
  if (isLocalOnlyMode()) {
    clearSubscriptions();
    return Promise.resolve(false);
  }
  if (initPromise) return initPromise;
  initPromise = (async () => {
    offlineCachedProfile = getLastConnectedProfile();
    ensurePersistentSyncQueuesLoaded(offlineCachedProfile ? offlineCachedProfile.uid : '');
    const res = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo cargar firebase-applet-config.json');
    firebaseConfig = await res.json();

    app = initializeApp(firebaseConfig);
    try {
      firestoreDb = initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
          experimentalAutoDetectLongPolling: true
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch (e) {
      try {
        firestoreDb = initializeFirestore(
          app,
          {
            localCache: memoryLocalCache(),
            experimentalAutoDetectLongPolling: true
          },
          firebaseConfig.firestoreDatabaseId
        );
      } catch (e2) {
        firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
      }
    }

    auth = getAuth(app);
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch (e) {}

    onAuthStateChanged(auth, async (user) => {
      currentUser = user || null;
      if (currentUser && currentUser.emailVerified) {
        offlineCachedProfile = null;
        saveLastConnectedProfile(currentUser);
        ensurePersistentSyncQueuesLoaded(currentUser.uid);
        try {
          const onlineNow = await checkRealInternetConnection(2200, false);
          if (onlineNow) {
            const wsOk = await ensureWorkspaceDoc(currentUser, 0);
            if (wsOk) {
              testConnection();
              attachRealtimeListeners(currentUser);
            } else {
              scheduleRetryPush({ kind: 'offline', code: 'unavailable', userMessage: 'Sin conexión con Firestore · Guardado local seguro' });
            }
          } else {
            workspaceReady = false;
            if (typeof window.onFirebaseRuntimeError === 'function') {
              window.onFirebaseRuntimeError({
                kind: 'offline',
                code: 'offline',
                message: 'Sin internet real · Guardado local seguro',
                upgradeLink: ''
              });
            }
          }
        } catch (err) {
          console.warn('Workspace init deferred (offline/transient):', err);
          workspaceReady = false;
        }
      } else if (!currentUser) {
        clearSubscriptions();
        const savedProfile = getLastConnectedProfile();
        if (savedProfile && savedProfile.uid) {
          const onlineNow = await checkRealInternetConnection(2200, false);
          if (!onlineNow || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            // Blindaje offline: nunca desloguear ni borrar colas/datos por falta de señal al recargar
            offlineCachedProfile = savedProfile;
            ensurePersistentSyncQueuesLoaded(savedProfile.uid);
            if (typeof window.onFirebaseRuntimeError === 'function') {
              window.onFirebaseRuntimeError({
                kind: 'offline',
                code: 'offline',
                message: 'Sin internet real · Guardado local seguro',
                upgradeLink: ''
              });
            }
            notifyAppUi();
            return;
          }
          // Si hay señal real pero Auth todavía está rehidratando, esperamos un instante antes de darlo por cerrado
          await new Promise(resolve => setTimeout(resolve, 900));
          if (auth && auth.currentUser) {
            currentUser = auth.currentUser;
            if (currentUser.emailVerified) {
              offlineCachedProfile = null;
              saveLastConnectedProfile(currentUser);
              ensurePersistentSyncQueuesLoaded(currentUser.uid);
              try {
                const wsOk = await ensureWorkspaceDoc(currentUser, 0);
                if (wsOk) {
                  testConnection();
                  attachRealtimeListeners(currentUser);
                }
              } catch (err) {
                workspaceReady = false;
              }
              notifyAppUi();
              return;
            }
          }
        }
        offlineCachedProfile = null;
      } else {
        clearSubscriptions();
        if (currentUser && !currentUser.emailVerified && typeof window.onFirebaseRuntimeError === 'function') {
          window.onFirebaseRuntimeError({
            kind: 'auth',
            code: 'email_verified',
            message: 'email_verified: Tu cuenta Google no tiene correo verificado para sincronizar.',
            upgradeLink: ''
          });
        }
      }
      notifyAppUi();
    });

    return true;
  })();
  return initPromise;
}

export async function retryNow() {
  if (isLocalOnlyMode()) return false;
  await init();
  resetRetryBackoff();
  const realOnline = await checkRealInternetConnection(REAL_NET_CHECK_TIMEOUT_MS, true);
  if (!realOnline) {
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'offline',
        code: 'offline',
        message: 'Sin internet real · Guardado local seguro',
        upgradeLink: ''
      });
    }
    notifyAppUi();
    return false;
  }
  await tryHydrateCurrentUserFromAuth();
  if (!currentUser) return false;
  if (!currentUser.emailVerified) {
    try { await currentUser.reload(); } catch (e) {}
  }
  if (!currentUser.emailVerified) {
    if (typeof window.onFirebaseRuntimeError === 'function') {
      window.onFirebaseRuntimeError({
        kind: 'auth',
        code: 'email_verified',
        message: 'email_verified: Tu cuenta Google aún no tiene el correo verificado.',
        upgradeLink: ''
      });
    }
    return false;
  }
  if (!workspaceReady) {
    const wsOk = await ensureWorkspaceDoc(currentUser, 0);
    if (!wsOk) return false;
    attachRealtimeListeners(currentUser);
  }
  return await pushLocalDbToFirestore(false);
}

window.RapibarbeFirebase = {
  OperationType,
  init,
  signInWithGoogle,
  signOutGoogle,
  schedulePush,
  pushNow: pushLocalDbToFirestore,
  retryNow,
  forceSyncNow,
  redownloadAllFromCloud,
  fetchMediaDocFromFirestore,
  mediaKeyToDocId,
  getStatus: getPublicStatus,
  checkRealInternetConnection,
  isReallyOnline,
  resetRetryBackoff,
  resumeSyncOnConnectivity,
  queueDelete: queuePendingDelete,
  syncLocalDiff,
  getPendingDeletesCount,
  getPendingChangesCount,
  hasPendingDeletes
};

if (!isLocalOnlyMode()) {
  init().catch((err) => {
    console.error('Firebase init failed:', err);
  });
}
