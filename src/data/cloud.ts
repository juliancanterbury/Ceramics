import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { collection, doc, getFirestore, onSnapshot, writeBatch } from 'firebase/firestore';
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

export function explainError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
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
