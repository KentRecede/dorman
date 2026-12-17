import { HttpError } from '../utils/http.js';

/**
 * Every /api request (except /api/health) must carry a Firebase ID token:
 *   Authorization: Bearer <token>
 * We verify the token with Firebase, then check the email is on the
 * ADMIN_EMAILS list. The list matters: anyone on the internet can create a
 * Firebase account for your project, but only listed emails can use the API.
 */
export function requireAuth({ verifyToken, adminEmails }) {
  const allowed = new Set(adminEmails.map((e) => e.toLowerCase()));

  return async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Please sign in');

    let decoded;
    try {
      decoded = await verifyToken(token);
    } catch {
      throw new HttpError(401, 'Your session expired. Please sign in again');
    }

    const email = (decoded.email || '').toLowerCase();
    if (!allowed.has(email)) {
      throw new HttpError(403, 'This account is not allowed to use the dorm manager');
    }
    req.user = { uid: decoded.uid, email };
    next();
  };
}
