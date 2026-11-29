import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';

// Allow user to set/change project ID via localStorage or env var
export function getSavedFirebaseProjectId() {
  return localStorage.getItem('linkedai_firebase_project_id') || 
         import.meta.env.VITE_FIREBASE_PROJECT_ID || 
         'linkedai-ef075';
}

export function saveFirebaseProjectId(newId) {
  if (newId) {
    localStorage.setItem('linkedai_firebase_project_id', newId.trim());
  }
}

const projectId = getSavedFirebaseProjectId();
const usingDemoFirebase = !import.meta.env.VITE_FIREBASE_API_KEY;
if (import.meta.env.PROD && usingDemoFirebase) {
  console.warn('⚠️ Firebase production build is missing VITE_FIREBASE_API_KEY / VITE_FIREBASE_APP_ID in client/.env.');
}

const firebaseConfig = {
  projectId,
  authDomain: `${projectId}.firebaseapp.com`,
  storageBucket: `${projectId}.appspot.com`,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDemoKeyForLinkedInAutoAgent99',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1234567890:web:abcdef123456',
};

let app = null;
let db = null;
let auth = null;
let storage = null;

try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
  db = getFirestore(app);
  auth = getAuth(app);
  storage = getStorage(app);
  console.log('🔥 Firebase Client connected with project:', projectId);
} catch (err) {
  console.warn('⚠️ Firebase Client notice:', err.message);
}

export { app, db, auth, storage, projectId };
