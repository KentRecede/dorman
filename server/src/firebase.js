import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

function loadServiceAccount() {
  // On a hosting service you usually paste the key into an environment variable.
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  }
  // On your own computer you keep the downloaded key file next to .env.
  const file = path.resolve(process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './serviceAccountKey.json');
  if (!fs.existsSync(file)) {
    throw new Error(
      `Firebase service account key not found at ${file}.\n` +
        'Download it from Firebase console > Project settings > Service accounts, ' +
        'save it as server/serviceAccountKey.json (see README step 6).',
    );
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function initFirebase() {
  if (!getApps().length) {
    initializeApp({ credential: cert(loadServiceAccount()) });
  }
  const db = getFirestore();
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // settings() can only be called once; ignore if it was already applied.
  }
  return { db, auth: getAuth() };
}
