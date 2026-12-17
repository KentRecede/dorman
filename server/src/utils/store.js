// Small helpers around Firestore so the routes stay short.
import { HttpError } from './http.js';

export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const withId = (doc) => ({ id: doc.id, ...doc.data() });

export async function listAll(db, collectionName) {
  const snap = await db.collection(collectionName).get();
  return snap.docs.map(withId);
}

export async function getOrFail(db, collectionName, id, label) {
  if (!ID_RE.test(String(id))) throw new HttpError(404, `${label} not found`);
  const snap = await db.collection(collectionName).doc(id).get();
  if (!snap.exists) throw new HttpError(404, `${label} not found`);
  return withId(snap);
}

/** Delete many documents. Firestore batches are limited to 500 writes, so chunk them. */
export async function deleteRefs(db, refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}
