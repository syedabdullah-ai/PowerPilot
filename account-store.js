import {initializeApp} from "firebase/app";
import {getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut, onIdTokenChanged, reload, getIdToken} from "firebase/auth";
import {getFirestore, doc, getDocFromServer, runTransaction} from "firebase/firestore";
import {bytesToBase64, base64ToBytes} from "./home-storage.js";
import {encodeCloudSnapshot, decodeCloudSnapshot} from "./cloud-codec.js";

// Firebase's public Web SDK configuration, not a server/API secret.
// Firestore rules require a verified account and matching UID.
const enabled = import.meta.env.VITE_BROWSER_RUNTIME === "1";
const app = enabled ? initializeApp({
  apiKey: "AIzaSyAYHIhHouLbJ0lWjCsUiSLrQvC0nrGnsG8",
  authDomain: "powerpilot-ai-karachi.firebaseapp.com",
  projectId: "powerpilot-ai-karachi",
  storageBucket: "powerpilot-ai-karachi.firebasestorage.app",
  messagingSenderId: "555591343128",
  appId: "1:555591343128:web:efbe0f16c1208d035af76d"
}) : null;
export const accountAuth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;

export const watchAccount = callback => onIdTokenChanged(accountAuth, callback);
export async function googleLogin() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  return signInWithPopup(accountAuth, provider);
}
export async function registerEmail(email, password) {
  const result = await createUserWithEmailAndPassword(accountAuth,email,password);
  await sendEmailVerification(result.user);
  return result;
}
export const loginEmail = (email,password) => signInWithEmailAndPassword(accountAuth,email,password);
export const resetPassword = email => sendPasswordResetEmail(accountAuth,email);
export const logout = () => signOut(accountAuth);
export const resendVerification = () => sendEmailVerification(accountAuth.currentUser);
export async function checkVerification() {
  const user = accountAuth.currentUser;
  await reload(user);
  await getIdToken(user,true);
  return user.emailVerified;
}
export function requireCurrentAccount(uid) {
  const current = accountAuth?.currentUser;
  if ((current?.uid ?? null) !== uid) throw Error("Account changed. Please retry.");
  if (uid && !current.emailVerified) throw Error("Verify your email from the account menu before using cloud My Home.");
}
const reference = uid => doc(db,"workspaces",uid);
export async function loadCloudSnapshot(uid) {
  requireCurrentAccount(uid);
  const record = await getDocFromServer(reference(uid));
  requireCurrentAccount(uid);
  if (!record.exists()) return {snapshot:null,version:0};
  const value = record.data();
  return {snapshot:bytesToBase64(await decodeCloudSnapshot(value)),version:value.version};
}
export async function saveCloudSnapshot(uid, previousVersion, bytes) {
  requireCurrentAccount(uid);
  const encoded = await encodeCloudSnapshot(bytes);
  await runTransaction(db, async tx => {
    requireCurrentAccount(uid);
    const ref=reference(uid), existing=await tx.get(ref);
    if ((existing.exists() ? existing.data().version : 0) !== previousVersion)
      throw Error("Your account changed on another device. Refresh and try again.");
    tx.set(ref,{...encoded,version:previousVersion+1});
  });
  requireCurrentAccount(uid);
}
export async function importLocalSnapshot(uid, snapshot) {
  if (!snapshot) throw Error("No local My Home data to import.");
  const state=await loadCloudSnapshot(uid);
  if (state.version) throw Error("This account already has data. Import will not overwrite it.");
  await saveCloudSnapshot(uid,0,base64ToBytes(snapshot));
}
