import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { Bytes, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { readOnlineRecord, type OnlineRecord } from './sync.ts';

// This is the only file that talks to Firebase. It is loaded separately, so the calculator never waits for it.

// These values identify the project and are meant to be public. What protects the data is firestore.rules and the sign-in.
const app = initializeApp({
  apiKey: 'AIzaSyA39WOwKsOT7Kku-_gQBiELLA4n3_30lY8',
  authDomain: 'ceramics-f68a6.firebaseapp.com',
  projectId: 'ceramics-f68a6',
  storageBucket: 'ceramics-f68a6.firebasestorage.app',
  messagingSenderId: '380277038727',
  appId: '1:380277038727:web:29a59b7125944fea91a222',
});
const auth = getAuth(app);
// Firestore's own offline copy stays off: this device's saved data is the offline copy, and it is compared again on reconnecting.
const db = getFirestore(app);

export interface CloudUser { uid: string; email: string }

export function watchUser(onUser: (user: CloudUser | null) => void): () => void {
  return onAuthStateChanged(auth, user => onUser(user && { uid: user.uid, email: user.email ?? '' }));
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password);
}

export const signOut = () => firebaseSignOut(auth);
export const sendPasswordReset = (email: string) => sendPasswordResetEmail(auth, email);

const recordsOf = (uid: string) => collection(db, 'users', uid, 'records');

export interface OnlineState {
  records: OnlineRecord[];
  /** False while the connection is down. */
  live: boolean;
  /** Uploads are still on their way. */
  uploading: boolean;
}

export function watchRecords(uid: string, onState: (state: OnlineState) => void, onError: (error: unknown) => void): () => void {
  let heardFromServer = false;
  return onSnapshot(recordsOf(uid), { includeMetadataChanges: true }, snapshot => {
    // Before the first answer the list is empty because nothing is known yet, not because nothing is online.
    heardFromServer ||= !snapshot.metadata.fromCache;
    if (!heardFromServer) return;
    onState({
      records: snapshot.docs.map(d => readOnlineRecord(d.data())).filter(r => r !== undefined),
      live: !snapshot.metadata.fromCache,
      uploading: snapshot.metadata.hasPendingWrites,
    });
  }, onError);
}

const BATCH_LIMIT = 500;

export async function upload(uid: string, records: OnlineRecord[]): Promise<void> {
  for (let i = 0; i < records.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const r of records.slice(i, i + BATCH_LIMIT)) batch.set(doc(recordsOf(uid), r.record.id), r);
    await batch.commit();
  }
}

// 3D models. A document can hold 1 MiB, so a model is split into parts. Its entry in `models` is written last, so once that
// is there the whole model is.
const PART_BYTES = 900_000;
const modelEntry = (uid: string, id: string) => doc(db, 'users', uid, 'models', id);
const modelPart = (uid: string, id: string, n: number) => doc(db, 'users', uid, 'modelParts', `${id}-${n}`);

export async function uploadModel(uid: string, id: string, packed: Uint8Array): Promise<void> {
  if ((await getDocFromServer(modelEntry(uid, id))).exists()) return;
  const parts = Math.ceil(packed.length / PART_BYTES);
  for (let n = 0; n < parts; n++) {
    await setDoc(modelPart(uid, id, n), { bytes: Bytes.fromUint8Array(packed.slice(n * PART_BYTES, (n + 1) * PART_BYTES)) });
  }
  await setDoc(modelEntry(uid, id), { parts, uploadedAt: Date.now() });
}

export async function downloadModel(uid: string, id: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const count: unknown = (await getDocFromServer(modelEntry(uid, id))).data()?.parts;
  if (typeof count !== 'number') return undefined;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let n = 0; n < count; n++) {
    const bytes: unknown = (await getDocFromServer(modelPart(uid, id, n))).data()?.bytes;
    if (!(bytes instanceof Bytes)) return undefined;
    parts.push(new Uint8Array(bytes.toUint8Array()));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Removes models no mould uses any more. New ones are left alone, as another device may be about to save the mould they belong to. */
export async function cleanUpModels(uid: string, used: Set<string>): Promise<void> {
  const entries = await getDocsFromServer(collection(db, 'users', uid, 'models'));
  for (const entry of entries.docs) {
    const { parts, uploadedAt } = entry.data();
    if (used.has(entry.id) || Date.now() - uploadedAt < DAY_MS) continue;
    await deleteDoc(entry.ref);
    for (let n = 0; n < parts; n++) await deleteDoc(modelPart(uid, entry.id, n));
  }
}

const codeOf = (error: unknown) => (typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '');

export const isConnectionError = (error: unknown) => codeOf(error) === 'unavailable';

export function explainError(error: unknown): string {
  const code = codeOf(error);
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return 'That email and password don\'t match.';
    case 'auth/invalid-email': return 'That email address isn\'t complete.';
    case 'auth/user-disabled': return 'That account has been turned off.';
    case 'auth/too-many-requests': return 'Too many tries. Wait a few minutes, then try again.';
    case 'auth/network-request-failed': return 'No connection. Try again when you\'re online.';
    case 'permission-denied': return 'The online database refused access. Sign out and in again.';
    case 'resource-exhausted': return 'Today\'s free online limit has been used up. Syncing will work again tomorrow.';
    default: return `Something went wrong${code && ` (${code})`}.`;
  }
}
