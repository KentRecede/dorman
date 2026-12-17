import 'dotenv/config';
import { initFirebase } from './firebase.js';
import { createApp } from './app.js';

const adminEmails = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

if (adminEmails.length === 0) {
  console.error('ADMIN_EMAILS is empty. Add your login email to server/.env (see .env.example).');
  process.exit(1);
}

let firebase;
try {
  firebase = initFirebase();
} catch (err) {
  console.error(`\nCould not start Firebase:\n${err.message}\n`);
  process.exit(1);
}

const app = createApp({
  db: firebase.db,
  verifyToken: (token) => firebase.auth.verifyIdToken(token),
  adminEmails,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  timeZone: process.env.APP_TIMEZONE || 'Asia/Manila',
});

const port = Number(process.env.PORT) || 5000;
app.listen(port, () => {
  console.log(`Dorm manager API running at http://localhost:${port}`);
  console.log(`Health check: http://localhost:${port}/api/health`);
});
