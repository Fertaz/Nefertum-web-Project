/**
 * NEFERTUM Firebase Client (Auth eagerly loaded + Firestore lazily loaded)
 * Uses client-side Firebase SDK with Google Sign-In (signInWithPopup),
 * structured error reporting (OperationType / FirestoreErrorInfo /
 * handleFirestoreError), and strict blueprint-aligned payload sanitization.
 */
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User
} from 'firebase/auth';
import type { Firestore, Unsubscribe } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  LIMITS,
  truncateText,
  sanitizeId,
  normalizeBdPhone,
  isQuotaExceededError
} from './validators.ts';
import { OperationType, type FirestoreErrorInfo, type PatronSummary } from './shared.ts';
import type { FirestoreOps } from './firestore-ops.ts';
import {
  SHEET_HEADERS,
  extractSpreadsheetId,
  quoteSheetTab,
  parsePriceValue,
  normalizeRangeValue,
  parseSheetRowsToCatalog,
  serializeCatalogToSheetRows,
  buildSinglePerfumeRow
} from '../sheets/parser.ts';
import {
  WorkspaceApiError,
  listDriveSpreadsheets,
  getSpreadsheetMetadata,
  readSheetTabValues,
  createPerfumeSpreadsheet,
  overwriteSheetTabValues,
  appendPerfumeRow
} from '../sheets/api.ts';

export { OperationType, type FirestoreErrorInfo, type PatronSummary };

// ============================================================================
// INITIALIZATION
// ============================================================================
const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as Record<string, string>).firestoreDatabaseId ||
  'ai-studio-nerfertum-91db7763-faeb-4364-94f7-6580914789eb';
export let db: Firestore | null = null;
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const googleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach(scope => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory Google OAuth access token cache — NEVER persisted to localStorage/sessionStorage
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function hasWorkspaceAccess(): boolean {
  return Boolean(cachedAccessToken);
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

// ============================================================================
// STRUCTURED FIRESTORE ERROR HANDLER (MANDATORY)
// ============================================================================
function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  console.error('Firestore Error: ', JSON.stringify(buildFirestoreErrorInfo(error, operationType, path)));
}

// ============================================================================
// LAZY FIRESTORE CHUNK LOADER
// ============================================================================
let firestoreOpsPromise: Promise<FirestoreOps> | null = null;

function loadFirestoreOps(): Promise<FirestoreOps> {
  if (!firestoreOpsPromise) {
    firestoreOpsPromise = import('./firestore-ops.ts')
      .then(mod => {
        const ops = mod.createFirestoreOps({
          app,
          auth,
          firestoreDatabaseId,
          handleFirestoreError,
          getCurrentPatron: () => currentPatron,
          onPatronUpdated: (patron: PatronSummary) => {
            currentPatron = patron;
            emitAuthState();
          },
        });
        db = ops.db;
        return ops;
      })
      .catch(err => {
        firestoreOpsPromise = null;
        throw err;
      });
  }
  return firestoreOpsPromise;
}

// ============================================================================
// AUTH STATE & USER PROFILE SYNC
// ============================================================================
let currentPatron: PatronSummary | null = null;
let authReady = false;
const authListeners = new Set<(patron: PatronSummary | null, ready: boolean) => void>();
const profileEnsurePromises = new Map<string, Promise<PatronSummary>>();

function emitAuthState(): void {
  authListeners.forEach(fn => {
    try {
      fn(currentPatron, authReady);
    } catch (_) {}
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('nefertum:firebase-auth', {
        detail: { user: currentPatron, ready: authReady, hasWorkspaceAccess: Boolean(cachedAccessToken) }
      })
    );
  }
}

export function onAuthChange(cb: (patron: PatronSummary | null, ready: boolean) => void): () => void {
  authListeners.add(cb);
  cb(currentPatron, authReady);
  return () => authListeners.delete(cb);
}

export function getCurrentPatron(): PatronSummary | null {
  return currentPatron;
}

export function isAuthReady(): boolean {
  return authReady;
}

export async function ensureUserProfile(user: User): Promise<PatronSummary> {
  const existingPromise = profileEnsurePromises.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<PatronSummary> => {
    const ops = await loadFirestoreOps();
    return ops.ensureUserProfile(user);
  })();

  profileEnsurePromises.set(user.uid, task);
  try {
    return await task;
  } finally {
    profileEnsurePromises.delete(user.uid);
  }
}

export async function updateUserProfilePreferences(patch: {
  displayName?: string;
  phone?: string;
  preferredCity?: string;
  preferredAddress?: string;
  preferredZone?: 'inside_dhaka' | 'outside_dhaka';
  theme?: 'light' | 'dark';
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ops = await loadFirestoreOps();
  return ops.updateUserProfilePreferences(patch);
}

export async function signInWithGoogle(): Promise<PatronSummary> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    const patron = await ensureUserProfile(result.user);
    currentPatron = patron;
    authReady = true;
    emitAuthState();
    return patron;
  } finally {
    isSigningIn = false;
  }
}

export async function signOutPatron(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
  currentPatron = null;
  authReady = true;
  emitAuthState();
}

onAuthStateChanged(auth, async user => {
  if (!isSigningIn) {
    cachedAccessToken = null;
  }
  if (!user) {
    cachedAccessToken = null;
    currentPatron = null;
    authReady = true;
    emitAuthState();
    return;
  }
  try {
    currentPatron = await ensureUserProfile(user);
  } catch (err) {
    console.error('Failed to sync Firebase patron profile:', err);
    currentPatron = {
      uid: sanitizeId(user.uid, LIMITS.UID_MAX),
      name: truncateText(user.displayName || user.email || 'Patron', LIMITS.DISPLAY_NAME_MAX),
      displayName: truncateText(user.displayName || user.email || 'Patron', LIMITS.DISPLAY_NAME_MAX),
      email: truncateText(user.email || '', LIMITS.EMAIL_MAX),
      emailVerified: Boolean(user.emailVerified),
      photoURL: truncateText(user.photoURL || '', LIMITS.PHOTO_URL_MAX),
      phone: '',
      preferredCity: '',
      preferredAddress: '',
      preferredZone: 'inside_dhaka',
      theme: 'light',
      provider: 'firebase',
      role: user.email?.toLowerCase() === 'ahnaf.tahmid.pushon@gmail.com' && user.emailVerified ? 'admin' : 'customer',
    };
  }
  authReady = true;
  emitAuthState();
});

// ============================================================================
// WISHLIST REAL-TIME CLOUD SYNC (/users/{uid}/wishlist/{productId})
// ============================================================================
export function subscribeWishlist(
  onChange: (productIds: string[], items: Record<string, any>[]) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user) return () => {};
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  let disposed = false;
  let unsub: Unsubscribe | null = null;

  loadFirestoreOps()
    .then(ops => {
      if (disposed || auth.currentUser?.uid !== user.uid) return;
      unsub = ops.subscribeWishlist(onChange);
    })
    .catch(err => {
      logFirestoreError(err, OperationType.LIST, `users/${uid}/wishlist`);
    });

  return () => {
    disposed = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  };
}

export async function saveWishlistItem(item: {
  id: string;
  name: string;
  brand?: string;
  range?: string;
  price?: number;
  image?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ops = await loadFirestoreOps();
  return ops.saveWishlistItem(item);
}

export async function deleteWishlistItem(productIdRaw: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ops = await loadFirestoreOps();
  return ops.deleteWishlistItem(productIdRaw);
}

// ============================================================================
// CLOUD SCENT BAG SYNC (/users/{uid}/cart/{itemKey})
// ============================================================================
export function subscribeCart(onChange: (items: any[]) => void): Unsubscribe {
  const user = auth.currentUser;
  if (!user) return () => {};
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  let disposed = false;
  let unsub: Unsubscribe | null = null;

  loadFirestoreOps()
    .then(ops => {
      if (disposed || auth.currentUser?.uid !== user.uid) return;
      unsub = ops.subscribeCart(onChange);
    })
    .catch(err => {
      logFirestoreError(err, OperationType.LIST, `users/${uid}/cart`);
    });

  return () => {
    disposed = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  };
}

export async function syncCartToCloud(cartItems: any[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ops = await loadFirestoreOps();
  return ops.syncCartToCloud(cartItems);
}

// ============================================================================
// PERSISTENT PATRON ORDERS (/orders/{orderId})
// ============================================================================
export async function createCloudOrder(order: {
  orderId: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  zone: string;
  paymentMethod: string;
  couponCode?: string;
  giftWrap?: boolean;
  giftNote?: string;
  subtotal: number;
  discount?: number;
  deliveryCost?: number;
  finalTotal: number;
  items: Array<{ name?: string; format?: string; qty?: number }>;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!normalizeBdPhone(order.phone)) return;
  const ops = await loadFirestoreOps();
  return ops.createCloudOrder(order);
}

export async function listMyOrders(): Promise<any[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const ops = await loadFirestoreOps();
  return ops.listMyOrders();
}

// ============================================================================
// PUBLIC PRODUCT REVIEWS (/reviews/{reviewId}) — ZERO PII
// ============================================================================
export function subscribeProductReviews(
  productIdRaw: string,
  onChange: (reviews: any[]) => void
): Unsubscribe {
  let disposed = false;
  let unsub: Unsubscribe | null = null;

  loadFirestoreOps()
    .then(ops => {
      if (disposed) return;
      unsub = ops.subscribeProductReviews(productIdRaw, onChange);
    })
    .catch(err => {
      logFirestoreError(err, OperationType.LIST, 'reviews');
    });

  return () => {
    disposed = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  };
}

export async function submitCloudReview(review: {
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  format?: string;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  if (truncateText(review.comment, LIMITS.REVIEW_COMMENT_MAX).length < 3) return null;
  const ops = await loadFirestoreOps();
  return ops.submitCloudReview(review);
}

// ============================================================================
// BESPOKE ATELIER COMMISSIONS (/commissions/{commissionId})
// ============================================================================
export async function submitCloudCommission(brief: {
  patronName: string;
  phone: string;
  email?: string;
  accordFamily: string;
  occasion: string;
  inscription?: string;
  notes?: string;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  if (!normalizeBdPhone(brief.phone)) return null;
  const ops = await loadFirestoreOps();
  return ops.submitCloudCommission(brief);
}

// ============================================================================
// REAL-TIME ATELIER CONCIERGE (/conciergeThreads/{uid}/messages/{msgId})
// ============================================================================
export function subscribeConciergeMessages(onChange: (messages: any[]) => void): Unsubscribe {
  const user = auth.currentUser;
  if (!user) return () => {};
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  let disposed = false;
  let unsub: Unsubscribe | null = null;

  loadFirestoreOps()
    .then(ops => {
      if (disposed || auth.currentUser?.uid !== user.uid) return;
      unsub = ops.subscribeConciergeMessages(onChange);
    })
    .catch(err => {
      logFirestoreError(err, OperationType.LIST, `conciergeThreads/${uid}/messages`);
    });

  return () => {
    disposed = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
  };
}

export async function sendConciergeMessage(text: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  if (!truncateText(text, LIMITS.MESSAGE_MAX)) return;
  const ops = await loadFirestoreOps();
  return ops.sendConciergeMessage(text);
}

// ============================================================================
// GLOBAL BRIDGE FOR VANILLA STOREFRONT MODULES (editorial.js & explore.js)
// ============================================================================
export const NefertumFirebase = {
  get db() {
    return db;
  },
  auth,
  WORKSPACE_SCOPES,
  OperationType,
  handleFirestoreError,
  isQuotaExceededError,
  onAuthChange,
  getCurrentPatron,
  isAuthReady,
  getAccessToken,
  hasWorkspaceAccess,
  clearAccessToken,
  signInWithGoogle,
  signOutPatron,
  updateUserProfilePreferences,
  subscribeWishlist,
  saveWishlistItem,
  deleteWishlistItem,
  subscribeCart,
  syncCartToCloud,
  createCloudOrder,
  listMyOrders,
  subscribeProductReviews,
  submitCloudReview,
  submitCloudCommission,
  subscribeConciergeMessages,
  sendConciergeMessage,
  sheets: {
    WORKSPACE_SCOPES,
    SHEET_HEADERS,
    WorkspaceApiError,
    getAccessToken,
    hasWorkspaceAccess,
    clearAccessToken,
    extractSpreadsheetId,
    quoteSheetTab,
    parsePriceValue,
    normalizeRangeValue,
    parseSheetRowsToCatalog,
    serializeCatalogToSheetRows,
    buildSinglePerfumeRow,
    listDriveSpreadsheets,
    getSpreadsheetMetadata,
    readSheetTabValues,
    createPerfumeSpreadsheet,
    overwriteSheetTabValues,
    appendPerfumeRow,
  },
};

if (typeof window !== 'undefined') {
  (window as any).NefertumFirebase = NefertumFirebase;
}
