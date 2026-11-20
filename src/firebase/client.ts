/**
 * NEFERTUM Firebase Client (Auth + Firestore)
 * Uses client-side Firebase SDK with Google Sign-In (signInWithPopup),
 * startup connection check (getDocFromServer), structured error reporting
 * (OperationType / FirestoreErrorInfo / handleFirestoreError), and strict
 * blueprint-aligned payload sanitization.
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
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  LIMITS,
  truncateText,
  sanitizeId,
  makeCartItemKey,
  normalizeBdPhone,
  sanitizeRange,
  sanitizeZone,
  sanitizePaymentMethod,
  sanitizeOrderItemsList,
  clampNumber,
  isQuotaExceededError
} from './validators.ts';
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

// ============================================================================
// INITIALIZATION
// ============================================================================
const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as Record<string, string>).firestoreDatabaseId ||
  'ai-studio-nerfertum-91db7763-faeb-4364-94f7-6580914789eb';
export const db = getFirestore(app, firestoreDatabaseId); /* CRITICAL: named database binding */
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
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// ============================================================================
// STARTUP CONNECTION VALIDATION (MANDATORY)
// ============================================================================
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// ============================================================================
// AUTH STATE & USER PROFILE SYNC
// ============================================================================
export interface PatronSummary {
  uid: string;
  name: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  photoURL: string;
  phone: string;
  preferredCity: string;
  preferredAddress: string;
  preferredZone: 'inside_dhaka' | 'outside_dhaka';
  theme: 'light' | 'dark';
  provider: 'firebase';
  role: 'customer' | 'admin';
}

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
    const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
    const path = `users/${uid}`;
    const ref = doc(db, 'users', uid);

    let existingData: Record<string, any> | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        existingData = snap.data();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    const displayName = truncateText(
      existingData?.displayName || user.displayName || user.email?.split('@')[0] || 'Nefertum Patron',
      LIMITS.DISPLAY_NAME_MAX
    );
    const email = truncateText(user.email || existingData?.email || 'patron@nefertum.com.bd', LIMITS.EMAIL_MAX);
    const photoURL = truncateText(user.photoURL || existingData?.photoURL || '', LIMITS.PHOTO_URL_MAX);
    const phone = normalizeBdPhone(existingData?.phone || '');
    const preferredCity = truncateText(existingData?.preferredCity || '', LIMITS.CITY_MAX);
    const preferredAddress = truncateText(existingData?.preferredAddress || '', LIMITS.PREF_ADDRESS_MAX);
    const preferredZone = sanitizeZone(existingData?.preferredZone);
    const theme: 'light' | 'dark' = existingData?.theme === 'dark' ? 'dark' : 'light';

    if (!existingData && user.emailVerified) {
      try {
        await setDoc(ref, {
          uid,
          displayName,
          email,
          photoURL,
          phone,
          preferredCity,
          preferredAddress,
          preferredZone,
          theme,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    const isAdminEmail =
      email.toLowerCase() === 'ahnaf.tahmid.pushon@gmail.com' && user.emailVerified === true;

    return {
      uid,
      name: displayName,
      displayName,
      email,
      emailVerified: Boolean(user.emailVerified),
      photoURL,
      phone,
      preferredCity,
      preferredAddress,
      preferredZone,
      theme,
      provider: 'firebase',
      role: isAdminEmail ? 'admin' : 'customer',
    };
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
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const path = `users/${uid}`;
  await ensureUserProfile(user);

  const updates: Record<string, any> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) {
    const clean = truncateText(patch.displayName, LIMITS.DISPLAY_NAME_MAX);
    if (clean) updates.displayName = clean;
  }
  if (patch.phone !== undefined) {
    const cleanPhone = normalizeBdPhone(patch.phone);
    if (cleanPhone || patch.phone === '') updates.phone = cleanPhone;
  }
  if (patch.preferredCity !== undefined) {
    updates.preferredCity = truncateText(patch.preferredCity, LIMITS.CITY_MAX);
  }
  if (patch.preferredAddress !== undefined) {
    updates.preferredAddress = truncateText(patch.preferredAddress, LIMITS.PREF_ADDRESS_MAX);
  }
  if (patch.preferredZone !== undefined) {
    updates.preferredZone = sanitizeZone(patch.preferredZone);
  }
  if (patch.theme !== undefined) {
    updates.theme = patch.theme === 'dark' ? 'dark' : 'light';
  }

  try {
    await updateDoc(doc(db, 'users', uid), updates);
    if (currentPatron && currentPatron.uid === uid) {
      currentPatron = {
        ...currentPatron,
        ...(updates.displayName ? { displayName: updates.displayName, name: updates.displayName } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.preferredCity !== undefined ? { preferredCity: updates.preferredCity } : {}),
        ...(updates.preferredAddress !== undefined ? { preferredAddress: updates.preferredAddress } : {}),
        ...(updates.preferredZone ? { preferredZone: updates.preferredZone } : {}),
        ...(updates.theme ? { theme: updates.theme } : {}),
      };
      emitAuthState();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
  const path = `users/${uid}/wishlist`;
  const q = query(collection(db, 'users', uid, 'wishlist'), where('uid', '==', uid));

  return onSnapshot(
    q,
    snapshot => {
      const items: Record<string, any>[] = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as Record<string, any>) }));
      onChange(
        items.map(i => String(i.productId || i.id)),
        items
      );
    },
    error => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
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
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const productId = sanitizeId(item.id, LIMITS.PRODUCT_ID_MAX);
  const path = `users/${uid}/wishlist/${productId}`;
  await ensureUserProfile(user);

  const ref = doc(db, 'users', uid, 'wishlist', productId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: truncateText(item.name || productId, LIMITS.PRODUCT_NAME_MAX),
        brand: truncateText(item.brand || 'Nefertum', LIMITS.BRAND_MAX),
        range: sanitizeRange(item.range),
        price: clampNumber(item.price, 0, 500000, 0),
        image: truncateText(item.image || '', LIMITS.PHOTO_URL_MAX),
      });
    } else {
      await setDoc(ref, {
        uid,
        productId,
        name: truncateText(item.name || productId, LIMITS.PRODUCT_NAME_MAX),
        brand: truncateText(item.brand || 'Nefertum', LIMITS.BRAND_MAX),
        range: sanitizeRange(item.range),
        price: clampNumber(item.price, 0, 500000, 0),
        image: truncateText(item.image || '', LIMITS.PHOTO_URL_MAX),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWishlistItem(productIdRaw: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const productId = sanitizeId(productIdRaw, LIMITS.PRODUCT_ID_MAX);
  const path = `users/${uid}/wishlist/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wishlist', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// CLOUD SCENT BAG SYNC (/users/{uid}/cart/{itemKey})
// ============================================================================
export function subscribeCart(onChange: (items: any[]) => void): Unsubscribe {
  const user = auth.currentUser;
  if (!user) return () => {};
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const path = `users/${uid}/cart`;
  const q = query(collection(db, 'users', uid, 'cart'), where('uid', '==', uid));

  return onSnapshot(
    q,
    snapshot => {
      const items = snapshot.docs.map(d => {
        const data = d.data();
        return {
          id: data.productId,
          itemKey: data.itemKey || d.id,
          name: data.name,
          range: data.range || 'curated',
          formatKey: data.formatKey || 'bottle',
          format: data.format || '50ml Flacon',
          sizeMl: Number(data.sizeMl) || 50,
          concentration: data.concentration || 'Extrait de Parfum',
          price: Number(data.price) || 0,
          qty: Number(data.qty) || 1,
          photo: data.photo || '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg',
        };
      });
      onChange(items);
    },
    error => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function syncCartToCloud(cartItems: any[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const colPath = `users/${uid}/cart`;
  await ensureUserProfile(user);

  const desiredKeys = new Set<string>();
  for (const item of (Array.isArray(cartItems) ? cartItems : []).slice(0, LIMITS.ORDER_ITEMS_MAX)) {
    const productId = sanitizeId(item.id, LIMITS.PRODUCT_ID_MAX);
    const formatKey = truncateText(item.formatKey || 'bottle', LIMITS.FORMAT_KEY_MAX) || 'bottle';
    const format = truncateText(item.format || `${item.sizeMl || 50}ml Flacon`, LIMITS.FORMAT_MAX) || '50ml Flacon';
    const itemKey = makeCartItemKey(productId, formatKey, format);
    desiredKeys.add(itemKey);

    const ref = doc(db, 'users', uid, 'cart', itemKey);
    const docPath = `${colPath}/${itemKey}`;
    try {
      const snap = await getDoc(ref);
      const price = clampNumber(item.price, 1, 500000, 100);
      const qty = Math.round(clampNumber(item.qty, 1, 25, 1));
      const photo = truncateText(item.photo || '', LIMITS.PHOTO_URL_MAX);

      if (snap.exists()) {
        await updateDoc(ref, {
          qty,
          price,
          format,
          photo,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid,
          itemKey,
          productId,
          name: truncateText(item.name || productId, LIMITS.PRODUCT_NAME_MAX),
          range: sanitizeRange(item.range),
          formatKey,
          format,
          sizeMl: clampNumber(item.sizeMl, 1, 1000, 50),
          concentration: truncateText(item.concentration || 'Extrait de Parfum', LIMITS.CONCENTRATION_MAX),
          price,
          qty,
          photo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  // Prune removed items
  try {
    const q = query(collection(db, 'users', uid, 'cart'), where('uid', '==', uid));
    const currentSnap = await getDocs(q);
    for (const d of currentSnap.docs) {
      if (!desiredKeys.has(d.id)) {
        await deleteDoc(d.ref);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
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

  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const orderId = sanitizeId(order.orderId || `NF-${Date.now()}`, LIMITS.ORDER_ID_MAX);
  const path = `orders/${orderId}`;
  const phone = normalizeBdPhone(order.phone);
  if (!phone) return;

  const subtotal = clampNumber(order.subtotal || order.finalTotal, 1, 5000000, 100);
  const discount = clampNumber(order.discount || 0, 0, subtotal, 0);
  const deliveryCost = clampNumber(order.deliveryCost || 0, 0, 2000, 0);
  const finalTotal = clampNumber(order.finalTotal || subtotal - discount + deliveryCost, 1, 5002000, subtotal);
  const itemNames = sanitizeOrderItemsList(order.items);
  const itemCount = Math.round(
    clampNumber(
      (order.items || []).reduce((acc, i) => acc + (Number(i.qty) || 1), 0),
      1,
      50,
      itemNames.length
    )
  );

  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderId,
      userId: uid,
      customerName: truncateText(order.customerName, LIMITS.CUSTOMER_NAME_MAX) || 'Patron',
      phone,
      address: truncateText(order.address, LIMITS.ADDRESS_MAX) || 'Dhaka',
      city: truncateText(order.city, LIMITS.CITY_MAX) || 'Dhaka',
      zone: sanitizeZone(order.zone),
      paymentMethod: sanitizePaymentMethod(order.paymentMethod),
      couponCode: truncateText(order.couponCode || '', LIMITS.COUPON_MAX),
      giftWrap: Boolean(order.giftWrap),
      giftNote: truncateText(order.giftNote || '', LIMITS.GIFT_NOTE_MAX),
      status: 'pending',
      subtotal,
      discount,
      deliveryCost,
      finalTotal,
      itemCount,
      itemNames,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyOrders(): Promise<any[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    const list = snap.docs.map(d => {
      const data = d.data();
      return {
        ...data,
        placedAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
    list.sort((a, b) => String(b.placedAt).localeCompare(String(a.placedAt)));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// PUBLIC PRODUCT REVIEWS (/reviews/{reviewId}) — ZERO PII
// ============================================================================
export function subscribeProductReviews(
  productIdRaw: string,
  onChange: (reviews: any[]) => void
): Unsubscribe {
  const productId = sanitizeId(productIdRaw, LIMITS.PRODUCT_ID_MAX);
  const path = 'reviews';
  const q = query(collection(db, 'reviews'), where('productId', '==', productId), limit(50));

  return onSnapshot(
    q,
    snapshot => {
      const list = snapshot.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          productId: data.productId,
          authorUid: data.authorUid,
          authorName: data.authorName,
          rating: Number(data.rating) || 5,
          title: data.title,
          comment: data.comment,
          format: data.format || '',
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
          source: 'firestore',
        };
      });
      list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      onChange(list);
    },
    error => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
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

  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const productId = sanitizeId(review.productId, LIMITS.PRODUCT_ID_MAX);
  const reviewId = sanitizeId(`rev_${productId}_${uid.slice(0, 12)}_${Date.now()}`, LIMITS.UID_MAX);
  const path = `reviews/${reviewId}`;

  const title = truncateText(review.title || 'Patron Impression', LIMITS.REVIEW_TITLE_MAX) || 'Patron Impression';
  const comment = truncateText(review.comment, LIMITS.REVIEW_COMMENT_MAX);
  if (comment.length < 3) return null;

  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      productId,
      authorUid: uid,
      authorName: truncateText(review.authorName || user.displayName || 'Verified Patron', LIMITS.DISPLAY_NAME_MAX) || 'Verified Patron',
      rating: Math.round(clampNumber(review.rating, 1, 5, 5)),
      title,
      comment,
      format: truncateText(review.format || '', LIMITS.FORMAT_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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

  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const phone = normalizeBdPhone(brief.phone);
  if (!phone) return null;

  const commissionId = sanitizeId(`com_${uid.slice(0, 12)}_${Date.now()}`, LIMITS.UID_MAX);
  const path = `commissions/${commissionId}`;

  try {
    await setDoc(doc(db, 'commissions', commissionId), {
      userId: uid,
      patronName: truncateText(brief.patronName || user.displayName || 'Patron', LIMITS.CUSTOMER_NAME_MAX),
      phone,
      email: truncateText(brief.email || user.email || '', LIMITS.EMAIL_MAX),
      accordFamily: truncateText(brief.accordFamily || 'Woody · Sylhet Wild Agarwood', LIMITS.ACCORD_FAMILY_MAX),
      occasion: truncateText(brief.occasion || 'Personal Signature', LIMITS.OCCASION_MAX),
      inscription: truncateText(brief.inscription || '', LIMITS.INSCRIPTION_MAX),
      notes: truncateText(brief.notes || '', LIMITS.NOTES_MAX),
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return commissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// REAL-TIME ATELIER CONCIERGE (/conciergeThreads/{uid}/messages/{msgId})
// ============================================================================
async function ensureConciergeThread(uid: string, patronName: string, preview = ''): Promise<void> {
  const path = `conciergeThreads/${uid}`;
  const ref = doc(db, 'conciergeThreads', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        patronName: truncateText(patronName, LIMITS.DISPLAY_NAME_MAX) || 'Patron',
        status: 'open',
        lastMessagePreview: truncateText(preview, LIMITS.PREVIEW_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (preview) {
      await updateDoc(ref, {
        patronName: truncateText(patronName, LIMITS.DISPLAY_NAME_MAX) || 'Patron',
        lastMessagePreview: truncateText(preview, LIMITS.PREVIEW_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeConciergeMessages(onChange: (messages: any[]) => void): Unsubscribe {
  const user = auth.currentUser;
  if (!user) return () => {};
  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const path = `conciergeThreads/${uid}/messages`;
  const q = query(
    collection(db, 'conciergeThreads', uid, 'messages'),
    where('threadId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    snapshot => {
      const msgs = snapshot.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          senderName: data.senderName,
          senderRole: data.senderRole,
          message: data.message,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        };
      });
      msgs.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      onChange(msgs);
    },
    error => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function sendConciergeMessage(text: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = sanitizeId(user.uid, LIMITS.UID_MAX);
  const cleanMsg = truncateText(text, LIMITS.MESSAGE_MAX);
  if (!cleanMsg) return;

  const senderName = truncateText(
    currentPatron?.displayName || user.displayName || 'Nefertum Patron',
    LIMITS.DISPLAY_NAME_MAX
  );

  await ensureConciergeThread(uid, senderName, cleanMsg);

  const msgId = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, LIMITS.UID_MAX);
  const path = `conciergeThreads/${uid}/messages/${msgId}`;

  try {
    await setDoc(doc(db, 'conciergeThreads', uid, 'messages', msgId), {
      threadId: uid,
      senderUid: uid,
      senderName,
      senderRole: 'customer',
      message: cleanMsg,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// GLOBAL BRIDGE FOR VANILLA STOREFRONT MODULES (editorial.js & explore.js)
// ============================================================================
export const NefertumFirebase = {
  db,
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
